import supabase from './db-client.js';
import { setCors, requireStudent, getAccessibleCourseIds, hasActivePlatformSubscription } from './_security.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const student = await requireStudent(req, res);
    if (!student) return;

    const isSubscribed = await hasActivePlatformSubscription(student);

    if (req.method === 'GET') {
      const section = req.query.section || 'overview';
      const allowedCourseIds = isSubscribed ? await getAccessibleCourseIds(student) : [];

      // Helper to fetch targeted active announcements
      const fetchTargetedAnnouncements = async () => {
        const now = Date.now();
        const { data: allAnn } = await supabase
          .from('announcements')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false });

        return (allAnn || []).filter((a) => {
          if (a.publish_at && new Date(a.publish_at).getTime() > now) return false;
          if (a.expires_at && new Date(a.expires_at).getTime() < now) return false;
          if (a.target_type === 'all') return true;
          if (a.target_type === 'grade' && a.target_grade === student.grade) return true;
          if (a.target_type === 'student' && a.target_student_id === student.id) return true;
          return false;
        });
      };

      if (section === 'course') {
        if (!isSubscribed) {
          return res.status(403).json({ error: 'يجب أن تكون مشتركاً في المنصة أولاً لمشاهدة الفيديوهات والدروس والملفات.' });
        }
        const courseId = Number(req.query.course_id);
        if (!courseId || !allowedCourseIds.includes(courseId)) {
          return res.status(403).json({ error: 'ليس لديك صلاحية للوصول إلى هذا الكورس حالياً' });
        }

        const [courseRes, unitsRes, lessonsRes, attachRes, progRes, examsRes] = await Promise.all([
          supabase.from('courses').select('*').eq('id', courseId).eq('is_published', true).single(),
          supabase.from('units').select('*').eq('course_id', courseId).eq('is_published', true).order('sort_order', { ascending: true }).order('id', { ascending: true }),
          supabase.from('lessons').select('*').eq('course_id', courseId).eq('is_published', true).order('sort_order', { ascending: true }).order('id', { ascending: true }),
          supabase.from('lesson_attachments').select('*').eq('course_id', courseId).eq('is_published', true).order('id', { ascending: true }),
          supabase.from('lesson_progress').select('*').eq('student_id', student.id).eq('course_id', courseId),
          supabase.from('exams').select('id, title, exam_type, duration_minutes, unit_id, lesson_id, pass_percentage, starts_at, ends_at').eq('course_id', courseId).eq('is_published', true),
        ]);

        if (courseRes.error || !courseRes.data) {
          return res.status(404).json({ error: 'الكورس غير موجود' });
        }

        const progressMap = Object.fromEntries((progRes.data || []).map((p) => [p.lesson_id, p]));
        const attachByLesson = {};
        for (const att of attachRes.data || []) {
          if (!attachByLesson[att.lesson_id]) attachByLesson[att.lesson_id] = [];
          attachByLesson[att.lesson_id].push(att);
        }

        const lessons = (lessonsRes.data || []).map((l) => ({
          ...l,
          attachments: attachByLesson[l.id] || [],
          completed: Boolean(progressMap[l.id]?.completed),
          progress_percent: progressMap[l.id]?.progress_percent || 0,
          last_watched_at: progressMap[l.id]?.last_watched_at || null,
        }));

        const units = (unitsRes.data || []).map((u) => ({
          ...u,
          lessons: lessons.filter((l) => l.unit_id === u.id),
        }));

        const totalLessons = lessons.length;
        const completedLessons = lessons.filter((l) => l.completed).length;

        return res.status(200).json({
          course: courseRes.data,
          units,
          exams: examsRes.data || [],
          stats: {
            total_lessons: totalLessons,
            completed_lessons: completedLessons,
            progress_percent: totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0,
          },
        });
      }

      if (section === 'attachments') {
        if (!isSubscribed || allowedCourseIds.length === 0) {
          return res.status(200).json({ attachments: [], is_subscribed: isSubscribed });
        }
        const [attRes, coursesRes, lessonsRes] = await Promise.all([
          supabase.from('lesson_attachments').select('*').in('course_id', allowedCourseIds).eq('is_published', true).order('created_at', { ascending: false }),
          supabase.from('courses').select('id, title').in('id', allowedCourseIds),
          supabase.from('lessons').select('id, title, unit_id').in('course_id', allowedCourseIds).eq('is_published', true),
        ]);

        const courseMap = Object.fromEntries((coursesRes.data || []).map((c) => [c.id, c.title]));
        const lessonMap = Object.fromEntries((lessonsRes.data || []).map((l) => [l.id, l.title]));

        const attachments = (attRes.data || [])
          .filter((a) => lessonMap[a.lesson_id])
          .map((a) => ({
            ...a,
            course_title: courseMap[a.course_id] || '',
            lesson_title: lessonMap[a.lesson_id] || '',
          }));

        return res.status(200).json({ attachments });
      }

      if (section === 'announcements') {
        const announcements = await fetchTargetedAnnouncements();
        return res.status(200).json({ announcements });
      }

      if (section === 'lectures') {
        if (!isSubscribed) {
          return res.status(200).json({ lectures: [], is_subscribed: false });
        }
        const now = Date.now();
        const [lecRes, enrRes, allSubsRes, coursesRes, unitsRes] = await Promise.all([
          supabase
            .from('lectures')
            .select('*')
            .is('deleted_at', null)
            .eq('status', 'published')
            .eq('show_to_students', true)
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: false }),
          supabase
            .from('lecture_enrollments')
            .select('*')
            .eq('status', 'active'),
          supabase
            .from('subscriptions')
            .select('course_id, student_id, target_grade, status')
            .or(`student_id.eq.${student.id},target_grade.eq.${student.grade}`),
          supabase.from('courses').select('id, title'),
          supabase.from('units').select('id, title'),
        ]);

        const enrolledLecIds = new Set();
        for (const e of enrRes.data || []) {
          if (e.starts_at && new Date(e.starts_at).getTime() > now) continue;
          if (e.expires_at && new Date(e.expires_at).getTime() < now) continue;
          if (e.student_id === student.id || (e.target_grade && e.target_grade === student.grade)) {
            if (e.lecture_id) enrolledLecIds.add(e.lecture_id);
          }
        }

        const everSubscribedCourseIds = new Set((allSubsRes.data || []).map((s) => s.course_id));
        const cMap = Object.fromEntries((coursesRes.data || []).map((c) => [c.id, c.title]));
        const uMap = Object.fromEntries((unitsRes.data || []).map((u) => [u.id, u.title]));

        const authorizedLectures = (lecRes.data || [])
          .filter((l) => {
            if (l.available_from && new Date(l.available_from).getTime() > now) return false;
            if (l.available_until && new Date(l.available_until).getTime() < now) return false;
            if (enrolledLecIds.has(l.id)) return true;
            if (l.is_free && l.grade === student.grade) return true;
            if (l.access_scope === 'grade_all' && l.grade === student.grade) return true;
            if (l.course_id && allowedCourseIds.includes(l.course_id)) return true;
            if (l.course_id && l.allow_after_subscription_end && everSubscribedCourseIds.has(l.course_id)) return true;
            return false;
          })
          .map((l) => ({
            ...l,
            course_title: l.course_id ? cMap[l.course_id] || '' : '',
            unit_title: l.unit_id ? uMap[l.unit_id] || '' : '',
          }));

        return res.status(200).json({ lectures: authorizedLectures });
      }

      if (section === 'managed_lessons') {
        if (!isSubscribed) {
          return res.status(200).json({ lessons: [], is_subscribed: false });
        }
        const now = Date.now();
        const [mlRes, lecRes, enrRes, allSubsRes, cRes, uRes, progRes] = await Promise.all([
          supabase
            .from('managed_lessons')
            .select('*')
            .is('deleted_at', null)
            .eq('status', 'published')
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: false }),
          supabase
            .from('lectures')
            .select('id, title, grade, course_id, is_free, access_scope, status, show_to_students, allow_after_subscription_end, available_from, available_until')
            .is('deleted_at', null)
            .eq('status', 'published')
            .eq('show_to_students', true),
          supabase.from('lecture_enrollments').select('*').eq('status', 'active'),
          supabase
            .from('subscriptions')
            .select('course_id, student_id, target_grade, status')
            .or(`student_id.eq.${student.id},target_grade.eq.${student.grade}`),
          supabase.from('courses').select('id, title, grade'),
          supabase.from('units').select('id, title'),
          supabase.from('managed_lesson_progress').select('*').eq('student_id', student.id),
        ]);

        const enrolledLecIds = new Set();
        for (const e of enrRes.data || []) {
          if (e.starts_at && new Date(e.starts_at).getTime() > now) continue;
          if (e.expires_at && new Date(e.expires_at).getTime() < now) continue;
          if (e.student_id === student.id || (e.target_grade && e.target_grade === student.grade)) {
            if (e.lecture_id) enrolledLecIds.add(e.lecture_id);
          }
        }
        const everSubscribedCourseIds = new Set((allSubsRes.data || []).map((s) => s.course_id));
        const authorizedLecIds = new Set();
        const lecMap = {};
        for (const l of lecRes.data || []) {
          lecMap[l.id] = l;
          if (l.available_from && new Date(l.available_from).getTime() > now) continue;
          if (l.available_until && new Date(l.available_until).getTime() < now) continue;
          if (
            enrolledLecIds.has(l.id) ||
            (l.is_free && l.grade === student.grade) ||
            (l.access_scope === 'grade_all' && l.grade === student.grade) ||
            (l.course_id && allowedCourseIds.includes(l.course_id)) ||
            (l.course_id && l.allow_after_subscription_end && everSubscribedCourseIds.has(l.course_id))
          ) {
            authorizedLecIds.add(l.id);
          }
        }

        const cMap = Object.fromEntries((cRes.data || []).map((c) => [c.id, c]));
        const uMap = Object.fromEntries((uRes.data || []).map((u) => [u.id, u.title]));
        const progMap = Object.fromEntries((progRes.data || []).map((p) => [p.lesson_id, p]));

        const lessons = (mlRes.data || [])
          .filter((item) => {
            if (item.parent_type === 'lecture') {
              return item.lecture_id && authorizedLecIds.has(item.lecture_id);
            }
            if (item.parent_type === 'course') {
              if (item.course_id && allowedCourseIds.includes(item.course_id)) return true;
              const c = item.course_id ? cMap[item.course_id] : null;
              if (item.is_free_preview && c && c.grade === student.grade) return true;
            }
            return false;
          })
          .map((item) => ({
            ...item,
            course_title: item.course_id ? cMap[item.course_id]?.title || '' : '',
            unit_title: item.unit_id ? uMap[item.unit_id] || '' : '',
            lecture_title: item.lecture_id ? lecMap[item.lecture_id]?.title || '' : '',
            completed: Boolean(progMap[item.id]?.completed),
          }));

        return res.status(200).json({ lessons });
      }

      if (section === 'assignments') {
        if (!isSubscribed) {
          return res.status(200).json({ assignments: [], is_subscribed: false });
        }
        const [aRes, subRes, cRes, lecRes] = await Promise.all([
          supabase.from('assignments').select('*').is('deleted_at', null).eq('status', 'published').eq('grade', student.grade).order('created_at', { ascending: false }),
          supabase.from('assignment_submissions').select('*').eq('student_id', student.id),
          supabase.from('courses').select('id, title'),
          supabase.from('lectures').select('id, title').is('deleted_at', null),
        ]);
        const cMap = Object.fromEntries((cRes.data || []).map((c) => [c.id, c.title]));
        const lMap = Object.fromEntries((lecRes.data || []).map((l) => [l.id, l.title]));
        const subMap = Object.fromEntries((subRes.data || []).map((s) => [s.assignment_id, s]));

        const assignments = (aRes.data || [])
          .filter((a) => !a.course_id || allowedCourseIds.includes(a.course_id))
          .map((a) => ({
            ...a,
            parent_title: a.parent_type === 'lecture' ? lMap[a.lecture_id] || '' : cMap[a.course_id] || '',
            submission: subMap[a.id] || null,
          }));
        return res.status(200).json({ assignments });
      }

      // Default: comprehensive student overview + ALL published courses for student's grade + active subscriptions
      const nowMs = Date.now();
      const [gradeCoursesRes, subCoursesRes, lessonsRes, progRes, attemptsRes, examsRes, announcements, activeSubsRes] = await Promise.all([
        supabase
          .from('courses')
          .select('*')
          .eq('is_published', true)
          .eq('grade', student.grade)
          .order('sort_order', { ascending: true })
          .order('id', { ascending: false }),
        allowedCourseIds.length > 0
          ? supabase.from('courses').select('*').in('id', allowedCourseIds).eq('is_published', true).order('sort_order', { ascending: true })
          : Promise.resolve({ data: [] }),
        allowedCourseIds.length > 0
          ? supabase.from('lessons').select('id, course_id, unit_id, title, duration_minutes, video_type').in('course_id', allowedCourseIds).eq('is_published', true)
          : Promise.resolve({ data: [] }),
        supabase.from('lesson_progress').select('*').eq('student_id', student.id).order('last_watched_at', { ascending: false }),
        supabase.from('exam_attempts').select('*').eq('student_id', student.id).order('started_at', { ascending: false }),
        supabase.from('exams').select('id, title, grade, course_id, exam_type, duration_minutes, pass_percentage, max_attempts, starts_at, ends_at, is_published').eq('is_published', true).eq('grade', student.grade),
        fetchTargetedAnnouncements(),
        supabase
          .from('subscriptions')
          .select('*')
          .eq('status', 'active')
          .or(`student_id.eq.${student.id},target_grade.eq.${student.grade}`),
      ]);

      const subByCourse = {};
      for (const s of activeSubsRes.data || []) {
        if (s.starts_at && new Date(s.starts_at).getTime() > nowMs) continue;
        if (s.ends_at && new Date(s.ends_at).getTime() < nowMs) continue;
        subByCourse[s.course_id] = s;
      }

      // Merge all published courses for the student's grade + any extra subscribed courses (deduplicated)
      const mergedMap = new Map();
      for (const c of gradeCoursesRes.data || []) mergedMap.set(c.id, c);
      for (const c of subCoursesRes.data || []) mergedMap.set(c.id, c);
      const courses = Array.from(mergedMap.values());
      const lessons = lessonsRes.data || [];
      const progressRows = progRes.data || [];
      const attempts = attemptsRes.data || [];

      const completedSet = new Set(progressRows.filter((p) => p.completed).map((p) => p.lesson_id));
      const lessonMap = Object.fromEntries(lessons.map((l) => [l.id, l]));
      const courseMap = Object.fromEntries(courses.map((c) => [c.id, c]));

      const coursesWithProgress = courses.map((c) => {
        const sub = subByCourse[c.id] || null;
        const canAccess = isSubscribed && (Boolean(sub) || allowedCourseIds.includes(c.id));
        const cLessons = canAccess ? lessons.filter((l) => l.course_id === c.id) : [];
        const cDone = cLessons.filter((l) => completedSet.has(l.id)).length;
        return {
          ...c,
          is_subscribed: Boolean(sub),
          can_access: canAccess,
          subscription_ends_at: sub?.ends_at || null,
          subscription_starts_at: sub?.starts_at || sub?.created_at || null,
          subscription_code: sub?.activation_code || null,
          total_lessons: cLessons.length,
          completed_lessons: cDone,
          progress_percent: cLessons.length > 0 ? Math.round((cDone / cLessons.length) * 100) : 0,
        };
      });
      const subscribedCourses = coursesWithProgress.filter((c) => c.is_subscribed);

      const recentLessons = progressRows
        .filter((p) => lessonMap[p.lesson_id] && courseMap[p.course_id])
        .slice(0, 6)
        .map((p) => ({
          lesson_id: p.lesson_id,
          course_id: p.course_id,
          lesson_title: lessonMap[p.lesson_id].title,
          course_title: courseMap[p.course_id].title,
          completed: p.completed,
          last_watched_at: p.last_watched_at,
        }));

      const availableExams = isSubscribed
        ? (examsRes.data || []).filter((e) => !e.course_id || allowedCourseIds.includes(e.course_id))
        : [];
      const submittedAttempts = attempts.filter((a) => a.status === 'submitted');
      const avgExamScore =
        submittedAttempts.length > 0
          ? Math.round(submittedAttempts.reduce((acc, a) => acc + Number(a.percentage || 0), 0) / submittedAttempts.length)
          : 0;

      const totalLessonsCount = lessons.length;
      const totalCompletedCount = lessons.filter((l) => completedSet.has(l.id)).length;
      const overallProgress = totalLessonsCount > 0 ? Math.round((totalCompletedCount / totalLessonsCount) * 100) : 0;

      return res.status(200).json({
        student,
        is_subscribed: isSubscribed,
        courses: coursesWithProgress,
        subscribed_courses: isSubscribed ? subscribedCourses : [],
        recent_lessons: isSubscribed ? recentLessons : [],
        available_exams: availableExams,
        attempts: isSubscribed ? submittedAttempts : [],
        announcements,
        stats: {
          courses_count: coursesWithProgress.length,
          subscribed_courses_count: subscribedCourses.length,
          total_lessons: isSubscribed ? totalLessonsCount : 0,
          completed_lessons: isSubscribed ? totalCompletedCount : 0,
          overall_progress: isSubscribed ? overallProgress : 0,
          exams_taken: isSubscribed ? submittedAttempts.length : 0,
          available_exams_count: availableExams.length,
          avg_exam_score: isSubscribed ? avgExamScore : 0,
        },
      });
    }

    if (req.method === 'POST') {
      const { action } = req.body || {};

      if (['submit-assignment', 'managed-lesson-progress', 'progress'].includes(action) && !isSubscribed) {
        return res.status(403).json({ error: 'هذا المحتوى متاح للطلاب المشتركين في المنصة فقط.' });
      }

      if (action === 'submit-assignment') {
        const assignment_id = Number(req.body.assignment_id);
        const answer_text = String(req.body.answer_text || '').trim();
        const solution_file_url = String(req.body.solution_file_url || '').trim();
        if (!assignment_id || (!answer_text && !solution_file_url)) {
          return res.status(400).json({ error: 'يرجى كتابة الإجابة أو إرفاق ملف الحل قبل التسليم' });
        }

        const { data: assign } = await supabase
          .from('assignments')
          .select('*')
          .eq('id', assignment_id)
          .is('deleted_at', null)
          .eq('status', 'published')
          .maybeSingle();

        if (!assign || assign.grade !== student.grade) {
          return res.status(403).json({ error: 'هذا الواجب غير متاح لحسابك' });
        }

        const nowIso = new Date().toISOString();
        const { data: existing } = await supabase
          .from('assignment_submissions')
          .select('id, status')
          .eq('assignment_id', assignment_id)
          .eq('student_id', student.id)
          .maybeSingle();

        if (existing) {
          if (existing.status === 'graded') {
            return res.status(400).json({ error: 'تم تصحيح هذا الواجب بالفعل ولا يمكن إعادة تسليمه' });
          }
          const { data, error } = await supabase
            .from('assignment_submissions')
            .update({ answer_text, solution_file_url: solution_file_url || null, submitted_at: nowIso })
            .eq('id', existing.id)
            .select('*')
            .single();
          if (error) throw error;
          return res.status(200).json({ submission: data, message: 'تم تحديث تسليم الواجب بنجاح' });
        } else {
          const { data, error } = await supabase
            .from('assignment_submissions')
            .insert({
              assignment_id,
              student_id: student.id,
              answer_text,
              solution_file_url: solution_file_url || null,
              status: 'pending',
              submitted_at: nowIso,
            })
            .select('*')
            .single();
          if (error) throw error;
          return res.status(201).json({ submission: data, message: 'تم تسليم الواجب بنجاح وبانتظار التصحيح' });
        }
      }

      if (action === 'managed-lesson-progress') {
        const lesson_id = Number(req.body.lesson_id);
        const completed = Boolean(req.body.completed);
        const { data: ml } = await supabase
          .from('managed_lessons')
          .select('*')
          .eq('id', lesson_id)
          .is('deleted_at', null)
          .eq('status', 'published')
          .maybeSingle();

        if (!ml) return res.status(404).json({ error: 'الدرس غير موجود' });

        // Verify authorization server-side before saving progress
        if (ml.parent_type === 'course') {
          const allowedIds = await getAccessibleCourseIds(student);
          if (!ml.is_free_preview && !allowedIds.includes(ml.course_id)) {
            return res.status(403).json({ error: 'غير مصرح لك بالوصول إلى هذا الدرس' });
          }
        }

        const nowIso = new Date().toISOString();
        const { data: existing } = await supabase
          .from('managed_lesson_progress')
          .select('id')
          .eq('student_id', student.id)
          .eq('lesson_id', lesson_id)
          .maybeSingle();

        if (existing) {
          const { data, error } = await supabase
            .from('managed_lesson_progress')
            .update({ completed, last_viewed_at: nowIso })
            .eq('id', existing.id)
            .select('*')
            .single();
          if (error) throw error;
          return res.status(200).json(data);
        } else {
          const { data, error } = await supabase
            .from('managed_lesson_progress')
            .insert({ student_id: student.id, lesson_id, completed, last_viewed_at: nowIso })
            .select('*')
            .single();
          if (error) throw error;
          return res.status(201).json(data);
        }
      }

      if (action === 'progress') {
        const lesson_id = Number(req.body.lesson_id);
        const completed = Boolean(req.body.completed);
        const progress_percent = Math.min(100, Math.max(0, Number(req.body.progress_percent ?? (completed ? 100 : 10))));

        const { data: lesson } = await supabase
          .from('lessons')
          .select('id, course_id, is_published')
          .eq('id', lesson_id)
          .eq('is_published', true)
          .maybeSingle();

        if (!lesson) return res.status(404).json({ error: 'الدرس غير موجود' });

        const allowedIds = await getAccessibleCourseIds(student);
        if (!allowedIds.includes(lesson.course_id)) {
          return res.status(403).json({ error: 'غير مصرح لك بالوصول إلى هذا الدرس' });
        }

        const { data: existing } = await supabase
          .from('lesson_progress')
          .select('id')
          .eq('student_id', student.id)
          .eq('lesson_id', lesson.id)
          .maybeSingle();

        const now = new Date().toISOString();
        if (existing) {
          const { data, error } = await supabase
            .from('lesson_progress')
            .update({ completed, progress_percent, last_watched_at: now })
            .eq('id', existing.id)
            .select('*')
            .single();
          if (error) throw error;
          return res.status(200).json(data);
        } else {
          const { data, error } = await supabase
            .from('lesson_progress')
            .insert({
              student_id: student.id,
              course_id: lesson.course_id,
              lesson_id: lesson.id,
              completed,
              progress_percent,
              last_watched_at: now,
            })
            .select('*')
            .single();
          if (error) throw error;
          return res.status(201).json(data);
        }
      }

      if (action === 'redeem-code') {
        const codeStr = String(req.body.code || '').trim();
        if (!codeStr) return res.status(400).json({ error: 'يرجى إدخال كود التفعيل' });

        let { data: codeRow } = await supabase
          .from('activation_codes')
          .select('*')
          .eq('code', codeStr)
          .eq('is_active', true)
          .maybeSingle();

        if (!codeRow) {
          const fallback = await supabase
            .from('activation_codes')
            .select('*')
            .ilike('code', codeStr)
            .eq('is_active', true)
            .maybeSingle();
          codeRow = fallback.data || null;
        }

        if (!codeRow) {
          return res.status(404).json({ error: 'كود التفعيل غير صحيح أو غير مفعل' });
        }
        if (codeRow.expires_at && new Date(codeRow.expires_at).getTime() < Date.now()) {
          return res.status(400).json({ error: 'انتهت صلاحية هذا الكود' });
        }
        if (codeRow.max_uses && Number(codeRow.used_count || 0) >= Number(codeRow.max_uses)) {
          return res.status(400).json({ error: 'تم استهلاك الحد الأقصى لاستخدام هذا الكود' });
        }
        if (codeRow.grade && codeRow.grade !== student.grade) {
          return res.status(403).json({ error: 'هذا الكود مخصص لصف دراسي آخر غير صفك' });
        }

        const { data: existingSub } = await supabase
          .from('subscriptions')
          .select('id')
          .eq('student_id', student.id)
          .eq('course_id', codeRow.course_id)
          .eq('status', 'active')
          .maybeSingle();

        if (existingSub) {
          return res.status(409).json({ error: 'أنت مشترك بالفعل في هذا الكورس' });
        }

        const startsAt = new Date();
        const endsAt = codeRow.duration_days
          ? new Date(startsAt.getTime() + Number(codeRow.duration_days) * 24 * 60 * 60 * 1000).toISOString()
          : null;

        const { error: subErr } = await supabase.from('subscriptions').insert({
          course_id: codeRow.course_id,
          student_id: student.id,
          target_grade: null,
          status: 'active',
          starts_at: startsAt.toISOString(),
          ends_at: endsAt,
          activation_code: codeStr,
          created_at: startsAt.toISOString(),
        });
        if (subErr) throw subErr;

        await supabase
          .from('activation_codes')
          .update({ used_count: Number(codeRow.used_count || 0) + 1 })
          .eq('id', codeRow.id);

        return res.status(201).json({ ok: true, message: 'تم تفعيل الكورس بنجاح وإضافته إلى كورساتك!' });
      }

      if (action === 'review') {
        const rating = Number(req.body.rating);
        const comment = String(req.body.comment || '').trim();

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
          return res.status(400).json({ error: 'يرجى اختيار تقييم من 1 إلى 5 نجوم' });
        }
        if (comment.length < 6) {
          return res.status(400).json({ error: 'يرجى كتابة رأيك بشكل واضح (6 أحرف على الأقل)' });
        }

        const { data, error } = await supabase
          .from('student_reviews')
          .insert({
            student_id: student.id,
            rating,
            comment,
            is_approved: false,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();
        if (error) throw error;

        return res.status(201).json({
          review: data,
          message: 'تم إرسال تقييمك بنجاح وسيظهر في الصفحة الرئيسية بعد مراجعة واعتماد الإدارة.',
        });
      }

      return res.status(400).json({ error: 'إجراء غير معروف' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Student API error:', err);
    return res.status(500).json({ error: err.message || 'خطأ في الخادم' });
  }
}
