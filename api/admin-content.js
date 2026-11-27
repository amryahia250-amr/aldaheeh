import supabase from './db-client.js';
import { setCors, requireAdmin, logAdminAction, VALID_GRADES } from './_security.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const resource = req.query.resource || req.body?.resource;

    if (req.method === 'GET') {
      if (resource === 'courses') {
        const [coursesRes, unitsRes, lessonsRes, subsRes] = await Promise.all([
          supabase.from('courses').select('*').order('sort_order', { ascending: true }).order('id', { ascending: false }),
          supabase.from('units').select('id, course_id'),
          supabase.from('lessons').select('id, course_id'),
          supabase.from('subscriptions').select('id, course_id, status').eq('status', 'active'),
        ]);
        const uCount = {};
        const lCount = {};
        const sCount = {};
        for (const u of unitsRes.data || []) uCount[u.course_id] = (uCount[u.course_id] || 0) + 1;
        for (const l of lessonsRes.data || []) lCount[l.course_id] = (lCount[l.course_id] || 0) + 1;
        for (const s of subsRes.data || []) sCount[s.course_id] = (sCount[s.course_id] || 0) + 1;

        const courses = (coursesRes.data || []).map((c) => ({
          ...c,
          units_count: uCount[c.id] || 0,
          lessons_count: lCount[c.id] || 0,
          subscriptions_count: sCount[c.id] || 0,
        }));
        return res.status(200).json({ courses });
      }

      if (resource === 'units') {
        let q = supabase.from('units').select('*').order('course_id', { ascending: true }).order('sort_order', { ascending: true }).order('id', { ascending: true });
        if (req.query.course_id) q = q.eq('course_id', Number(req.query.course_id));
        const { data, error } = await q;
        if (error) throw error;
        return res.status(200).json({ units: data || [] });
      }

      if (resource === 'lessons') {
        let q = supabase.from('lessons').select('*').order('course_id', { ascending: true }).order('unit_id', { ascending: true }).order('sort_order', { ascending: true }).order('id', { ascending: true });
        if (req.query.course_id) q = q.eq('course_id', Number(req.query.course_id));
        if (req.query.unit_id) q = q.eq('unit_id', Number(req.query.unit_id));
        const { data, error } = await q;
        if (error) throw error;
        return res.status(200).json({ lessons: data || [] });
      }

      if (resource === 'attachments') {
        let q = supabase.from('lesson_attachments').select('*').order('created_at', { ascending: false });
        if (req.query.lesson_id) q = q.eq('lesson_id', Number(req.query.lesson_id));
        if (req.query.course_id) q = q.eq('course_id', Number(req.query.course_id));
        const { data, error } = await q;
        if (error) throw error;
        return res.status(200).json({ attachments: data || [] });
      }

      if (resource === 'lectures') {
        const lectureId = req.query.lecture_id ? Number(req.query.lecture_id) : null;

        if (lectureId) {
          const [lecRes, enrRes, reqRes, stuRes, coursesRes, unitsRes] = await Promise.all([
            supabase.from('lectures').select('*').eq('id', lectureId).is('deleted_at', null).maybeSingle(),
            supabase.from('lecture_enrollments').select('*').eq('lecture_id', lectureId).order('created_at', { ascending: false }),
            supabase.from('lecture_requests').select('*').eq('lecture_id', lectureId).order('created_at', { ascending: false }),
            supabase.from('users').select('id, full_name, phone, grade').eq('role', 'student'),
            supabase.from('courses').select('id, title'),
            supabase.from('units').select('id, title'),
          ]);
          if (!lecRes.data) return res.status(404).json({ error: 'المحاضرة غير موجودة' });
          const stuMap = Object.fromEntries((stuRes.data || []).map((s) => [s.id, s]));
          const cMap = Object.fromEntries((coursesRes.data || []).map((c) => [c.id, c.title]));
          const uMap = Object.fromEntries((unitsRes.data || []).map((u) => [u.id, u.title]));

          return res.status(200).json({
            lecture: {
              ...lecRes.data,
              course_title: lecRes.data.course_id ? cMap[lecRes.data.course_id] || '' : '',
              unit_title: lecRes.data.unit_id ? uMap[lecRes.data.unit_id] || '' : '',
            },
            enrollments: (enrRes.data || []).map((e) => ({
              ...e,
              student_name: e.student_id ? stuMap[e.student_id]?.full_name || 'طالب محذوف' : null,
              student_phone: e.student_id ? stuMap[e.student_id]?.phone || '' : null,
              student_grade: e.student_id ? stuMap[e.student_id]?.grade || '' : null,
            })),
            requests: (reqRes.data || []).map((r) => ({
              ...r,
              student_name: r.student_id ? stuMap[r.student_id]?.full_name || '' : null,
              student_phone: r.student_id ? stuMap[r.student_id]?.phone || '' : null,
            })),
          });
        }

        const [lecRes, enrRes, reqRes, coursesRes, unitsRes, stuRes] = await Promise.all([
          supabase.from('lectures').select('*').is('deleted_at', null).order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
          supabase.from('lecture_enrollments').select('id, lecture_id, student_id, target_grade, status').eq('status', 'active'),
          supabase.from('lecture_requests').select('id, lecture_id, status'),
          supabase.from('courses').select('id, title'),
          supabase.from('units').select('id, title'),
          supabase.from('users').select('id, grade').eq('role', 'student').eq('is_active', true),
        ]);
        if (lecRes.error) throw lecRes.error;

        const cMap = Object.fromEntries((coursesRes.data || []).map((c) => [c.id, c.title]));
        const uMap = Object.fromEntries((unitsRes.data || []).map((u) => [u.id, u.title]));
        const studentsByGrade = { '1st': 0, '2nd': 0, '3rd': 0 };
        for (const s of stuRes.data || []) {
          if (studentsByGrade[s.grade] !== undefined) studentsByGrade[s.grade]++;
        }

        const enrStudentsByLec = {};
        const enrGradeSetByLec = {};
        for (const e of enrRes.data || []) {
          if (!e.lecture_id) continue;
          if (e.student_id) {
            if (!enrStudentsByLec[e.lecture_id]) enrStudentsByLec[e.lecture_id] = new Set();
            enrStudentsByLec[e.lecture_id].add(e.student_id);
          }
          if (e.target_grade) {
            if (!enrGradeSetByLec[e.lecture_id]) enrGradeSetByLec[e.lecture_id] = new Set();
            enrGradeSetByLec[e.lecture_id].add(e.target_grade);
          }
        }

        const reqCountByLec = {};
        for (const r of reqRes.data || []) {
          if (!r.lecture_id) continue;
          reqCountByLec[r.lecture_id] = (reqCountByLec[r.lecture_id] || 0) + 1;
        }

        const lectures = (lecRes.data || []).map((l) => {
          const directCount = enrStudentsByLec[l.id]?.size || 0;
          const gradeGrants = [...(enrGradeSetByLec[l.id] || [])];
          let enrolledCount = directCount;
          if (l.access_scope === 'grade_all') {
            enrolledCount = Math.max(enrolledCount, studentsByGrade[l.grade] || 0);
          } else if (gradeGrants.length > 0) {
            const gSum = gradeGrants.reduce((acc, g) => acc + (studentsByGrade[g] || 0), 0);
            enrolledCount = Math.max(enrolledCount, gSum);
          }
          return {
            ...l,
            course_title: l.course_id ? cMap[l.course_id] || '' : '',
            unit_title: l.unit_id ? uMap[l.unit_id] || '' : '',
            enrolled_count: enrolledCount,
            direct_enrollments_count: directCount,
            requests_count: reqCountByLec[l.id] || 0,
          };
        });

        return res.status(200).json({ lectures });
      }

      if (resource === 'lecture_requests') {
        let q = supabase.from('lecture_requests').select('*').order('created_at', { ascending: false });
        if (req.query.lecture_id) q = q.eq('lecture_id', Number(req.query.lecture_id));
        const { data, error } = await q;
        if (error) throw error;
        return res.status(200).json({ requests: data || [] });
      }

      if (resource === 'managed_lessons') {
        const [mlRes, cRes, uRes, lRes, progRes] = await Promise.all([
          supabase.from('managed_lessons').select('*').is('deleted_at', null).order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
          supabase.from('courses').select('id, title, grade'),
          supabase.from('units').select('id, title, course_id'),
          supabase.from('lectures').select('id, title, grade, course_id').is('deleted_at', null),
          supabase.from('managed_lesson_progress').select('lesson_id, completed'),
        ]);
        if (mlRes.error) throw mlRes.error;

        const cMap = Object.fromEntries((cRes.data || []).map((c) => [c.id, c]));
        const uMap = Object.fromEntries((uRes.data || []).map((u) => [u.id, u]));
        const lMap = Object.fromEntries((lRes.data || []).map((l) => [l.id, l]));
        const completedCount = {};
        for (const p of progRes.data || []) {
          if (p.completed) completedCount[p.lesson_id] = (completedCount[p.lesson_id] || 0) + 1;
        }

        const managed_lessons = (mlRes.data || []).map((item) => {
          const course = item.course_id ? cMap[item.course_id] : null;
          const lecture = item.lecture_id ? lMap[item.lecture_id] : null;
          const unit = item.unit_id ? uMap[item.unit_id] : null;
          return {
            ...item,
            course_title: course?.title || '',
            unit_title: unit?.title || '',
            lecture_title: lecture?.title || '',
            parent_title: item.parent_type === 'lecture' ? lecture?.title || 'محاضرة' : course?.title || 'كورس',
            grade: item.parent_type === 'lecture' ? lecture?.grade || '' : course?.grade || '',
            completed_students_count: completedCount[item.id] || 0,
          };
        });

        return res.status(200).json({ lessons: managed_lessons });
      }

      if (resource === 'assignments') {
        const [aRes, subRes, cRes, lecRes, mlRes] = await Promise.all([
          supabase.from('assignments').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
          supabase.from('assignment_submissions').select('id, assignment_id, status'),
          supabase.from('courses').select('id, title'),
          supabase.from('lectures').select('id, title').is('deleted_at', null),
          supabase.from('managed_lessons').select('id, title').is('deleted_at', null),
        ]);
        if (aRes.error) throw aRes.error;
        const cMap = Object.fromEntries((cRes.data || []).map((c) => [c.id, c.title]));
        const lMap = Object.fromEntries((lecRes.data || []).map((l) => [l.id, l.title]));
        const mMap = Object.fromEntries((mlRes.data || []).map((m) => [m.id, m.title]));
        const totalSubs = {};
        const pendingSubs = {};
        for (const s of subRes.data || []) {
          totalSubs[s.assignment_id] = (totalSubs[s.assignment_id] || 0) + 1;
          if (s.status === 'pending') pendingSubs[s.assignment_id] = (pendingSubs[s.assignment_id] || 0) + 1;
        }
        const assignments = (aRes.data || []).map((a) => ({
          ...a,
          parent_title:
            a.parent_type === 'lecture'
              ? lMap[a.lecture_id] || 'محاضرة'
              : a.parent_type === 'lesson'
              ? mMap[a.lesson_id] || 'درس'
              : cMap[a.course_id] || 'كورس',
          submissions_count: totalSubs[a.id] || 0,
          pending_count: pendingSubs[a.id] || 0,
        }));
        return res.status(200).json({ assignments });
      }

      if (resource === 'assignment_submissions') {
        let q = supabase.from('assignment_submissions').select('*').order('submitted_at', { ascending: false });
        if (req.query.assignment_id) q = q.eq('assignment_id', Number(req.query.assignment_id));
        const [subRes, aRes, stuRes] = await Promise.all([
          q,
          supabase.from('assignments').select('id, title, max_score, grade'),
          supabase.from('users').select('id, full_name, phone, grade').eq('role', 'student'),
        ]);
        const aMap = Object.fromEntries((aRes.data || []).map((a) => [a.id, a]));
        const sMap = Object.fromEntries((stuRes.data || []).map((s) => [s.id, s]));
        const submissions = (subRes.data || []).map((s) => ({
          ...s,
          assignment_title: aMap[s.assignment_id]?.title || 'واجب محذوف',
          max_score: aMap[s.assignment_id]?.max_score ?? 10,
          student_name: sMap[s.student_id]?.full_name || 'طالب',
          student_phone: sMap[s.student_id]?.phone || '',
          student_grade: sMap[s.student_id]?.grade || '',
        }));
        return res.status(200).json({ submissions });
      }

      return res.status(400).json({ error: 'مورد غير معروف' });
    }

    if (req.method === 'POST') {
      if (resource === 'courses') {
        const title = String(req.body.title || '').trim();
        const grade = String(req.body.grade || '').trim();
        if (!title || !VALID_GRADES.includes(grade)) {
          return res.status(400).json({ error: 'اسم الكورس والصف الدراسي مطلوبان' });
        }
        const now = new Date().toISOString();
        const { data, error } = await supabase
          .from('courses')
          .insert({
            title,
            description: String(req.body.description || '').trim(),
            grade,
            cover_url: req.body.cover_url || null,
            price: Number(req.body.price || 0),
            is_free: Boolean(req.body.is_free),
            is_published: Boolean(req.body.is_published),
            sort_order: Number(req.body.sort_order || 0),
            created_at: now,
            updated_at: now,
          })
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'إضافة كورس', 'course', data.id, `تم إنشاء كورس: ${title}`);
        return res.status(201).json(data);
      }

      if (resource === 'units') {
        const course_id = Number(req.body.course_id);
        const title = String(req.body.title || '').trim();
        if (!course_id || !title) return res.status(400).json({ error: 'الكورس وعنوان الوحدة مطلوبان' });
        const { data, error } = await supabase
          .from('units')
          .insert({
            course_id,
            title,
            description: String(req.body.description || '').trim(),
            sort_order: Number(req.body.sort_order || 0),
            is_published: req.body.is_published !== false,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'إضافة وحدة', 'unit', data.id, `تم إنشاء الوحدة: ${title}`);
        return res.status(201).json(data);
      }

      if (resource === 'lessons') {
        const course_id = Number(req.body.course_id);
        const unit_id = Number(req.body.unit_id);
        const title = String(req.body.title || '').trim();
        if (!course_id || !unit_id || !title) {
          return res.status(400).json({ error: 'الكورس والوحدة وعنوان الدرس مطلوبة' });
        }
        const { data, error } = await supabase
          .from('lessons')
          .insert({
            course_id,
            unit_id,
            title,
            description: String(req.body.description || '').trim(),
            video_url: req.body.video_url || null,
            video_type: req.body.video_type || 'external',
            duration_minutes: Number(req.body.duration_minutes || 0),
            is_published: req.body.is_published !== false,
            is_free_preview: Boolean(req.body.is_free_preview),
            sort_order: Number(req.body.sort_order || 0),
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'إضافة درس', 'lesson', data.id, `تم إنشاء الدرس: ${title}`);
        return res.status(201).json(data);
      }

      if (resource === 'attachments') {
        const lesson_id = Number(req.body.lesson_id);
        const title = String(req.body.title || '').trim();
        const file_url = String(req.body.file_url || '').trim();
        const file_type = String(req.body.file_type || 'pdf').trim();

        if (!lesson_id || !title || !file_url) {
          return res.status(400).json({ error: 'الدرس وعنوان الملف ورابطه مطلوبة' });
        }

        let course_id = req.body.course_id ? Number(req.body.course_id) : null;
        if (!course_id) {
          const { data: l } = await supabase.from('lessons').select('course_id').eq('id', lesson_id).maybeSingle();
          course_id = l?.course_id || null;
        }

        const { data, error } = await supabase
          .from('lesson_attachments')
          .insert({
            lesson_id,
            course_id,
            title,
            file_type,
            file_url,
            file_size: req.body.file_size || null,
            is_published: req.body.is_published !== false,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'إضافة مرفق/ملف', 'attachment', data.id, `تمت إضافة ملف: ${title}`);
        return res.status(201).json(data);
      }

      if (resource === 'lectures') {
        const title = String(req.body.title || '').trim();
        const grade = String(req.body.grade || '').trim();
        if (!title || !VALID_GRADES.includes(grade)) {
          return res.status(400).json({ error: 'اسم المحاضرة والصف الدراسي مطلوبان' });
        }
        const price = Math.max(0, Number(req.body.price || 0));
        const hasDiscount = req.body.discount_price !== '' && req.body.discount_price !== null && req.body.discount_price !== undefined;
        const discount_price = hasDiscount ? Math.max(0, Number(req.body.discount_price)) : null;
        if (!req.body.is_free && discount_price !== null && discount_price >= price && price > 0) {
          return res.status(400).json({ error: 'السعر بعد الخصم يجب أن يكون أقل من السعر الأساسي' });
        }
        const validStatuses = ['published', 'hidden', 'draft', 'suspended'];
        const status = validStatuses.includes(req.body.status) ? req.body.status : 'published';
        const now = new Date().toISOString();

        const { data, error } = await supabase
          .from('lectures')
          .insert({
            title,
            short_description: String(req.body.short_description || '').trim(),
            description_html: String(req.body.description_html || ''),
            cover_url: req.body.cover_url || null,
            video_url: req.body.video_url || null,
            grade,
            course_id: req.body.course_id ? Number(req.body.course_id) : null,
            unit_id: req.body.unit_id ? Number(req.body.unit_id) : null,
            price: req.body.is_free ? 0 : price,
            discount_price: req.body.is_free ? null : discount_price,
            is_free: Boolean(req.body.is_free),
            availability_status: ['available', 'coming_soon', 'closed'].includes(req.body.availability_status) ? req.body.availability_status : 'available',
            access_scope: ['enrolled_only', 'grade_all', 'specific_students'].includes(req.body.access_scope) ? req.body.access_scope : 'enrolled_only',
            sale_mode: ['single_only', 'subscription_only', 'single_or_sub', 'code_only'].includes(req.body.sale_mode) ? req.body.sale_mode : 'single_or_sub',
            status,
            watch_duration_days: req.body.watch_duration_days ? Math.max(1, Number(req.body.watch_duration_days)) : null,
            available_from: req.body.available_from || null,
            available_until: req.body.available_until || null,
            show_to_students: req.body.show_to_students !== false,
            allow_after_subscription_end: Boolean(req.body.allow_after_subscription_end),
            show_price: req.body.show_price !== false,
            show_students_count: req.body.show_students_count !== false,
            show_description: req.body.show_description !== false,
            sort_order: Number(req.body.sort_order || 0),
            created_at: now,
            updated_at: now,
          })
          .select('*')
          .single();

        if (error) throw error;
        await logAdminAction(admin.id, 'إضافة محاضرة', 'lecture', data.id, `تمت إضافة المحاضرة: ${title}`);
        return res.status(201).json(data);
      }

      if (resource === 'lecture_enrollments') {
        const lecture_id = Number(req.body.lecture_id);
        const student_id = req.body.student_id ? Number(req.body.student_id) : null;
        const target_grade = req.body.target_grade && VALID_GRADES.includes(req.body.target_grade) ? req.body.target_grade : null;
        if (!lecture_id || (!student_id && !target_grade)) {
          return res.status(400).json({ error: 'يرجى تحديد المحاضرة والطالب أو الصف الدراسي' });
        }

        const { data: lec } = await supabase.from('lectures').select('id, title, watch_duration_days').eq('id', lecture_id).is('deleted_at', null).maybeSingle();
        if (!lec) return res.status(404).json({ error: 'المحاضرة غير موجودة' });

        if (student_id) {
          const { data: dup } = await supabase
            .from('lecture_enrollments')
            .select('id')
            .eq('lecture_id', lecture_id)
            .eq('student_id', student_id)
            .eq('status', 'active')
            .maybeSingle();
          if (dup) return res.status(409).json({ error: 'الطالب مضاف بالفعل إلى هذه المحاضرة' });
        }

        const now = new Date();
        let expiresAt = req.body.expires_at || null;
        if (!expiresAt && lec.watch_duration_days) {
          expiresAt = new Date(now.getTime() + Number(lec.watch_duration_days) * 24 * 60 * 60 * 1000).toISOString();
        }

        const { data, error } = await supabase
          .from('lecture_enrollments')
          .insert({
            lecture_id,
            student_id,
            target_grade,
            access_type: ['full', 'timed', 'preview'].includes(req.body.access_type) ? req.body.access_type : 'full',
            status: 'active',
            starts_at: req.body.starts_at || now.toISOString(),
            expires_at: expiresAt,
            notes: String(req.body.notes || '').trim(),
            granted_by: admin.id,
            created_at: now.toISOString(),
          })
          .select('*')
          .single();

        if (error) throw error;
        await logAdminAction(
          admin.id,
          'إتاحة محاضرة لطلاب',
          'lecture_enrollment',
          data.id,
          student_id ? `إضافة الطالب #${student_id} إلى محاضرة: ${lec.title}` : `إتاحة محاضرة "${lec.title}" لصف: ${target_grade}`
        );
        return res.status(201).json(data);
      }

      if (resource === 'lecture_requests') {
        const lecture_id = Number(req.body.lecture_id);
        const request_title = String(req.body.request_title || '').trim();
        if (!lecture_id || request_title.length < 3) {
          return res.status(400).json({ error: 'يرجى تحديد المحاضرة وعنوان الطلب الإداري' });
        }

        const { data, error } = await supabase
          .from('lecture_requests')
          .insert({
            lecture_id,
            student_id: req.body.student_id ? Number(req.body.student_id) : null,
            request_title,
            notes: String(req.body.notes || '').trim(),
            status: 'pending',
            created_by: admin.id,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تسجيل طلب محاضرة', 'lecture_request', data.id, `طلب إداري على المحاضرة #${lecture_id}: ${request_title}`);
        return res.status(201).json(data);
      }

      if (resource === 'managed_lessons') {
        const title = String(req.body.title || '').trim();
        const parent_type = req.body.parent_type === 'lecture' ? 'lecture' : 'course';
        const lesson_type = String(req.body.lesson_type || '').trim();
        const validTypes = ['text', 'image', 'video', 'audio', 'pdf'];

        if (!title) return res.status(400).json({ error: 'عنوان الدرس مطلوب' });
        if (!validTypes.includes(lesson_type)) {
          return res.status(400).json({ error: 'نوع الدرس غير صحيح (نص، صورة، فيديو، صوت، PDF)' });
        }

        const course_id = parent_type === 'course' && req.body.course_id ? Number(req.body.course_id) : null;
        const unit_id = parent_type === 'course' && req.body.unit_id ? Number(req.body.unit_id) : null;
        const lecture_id = parent_type === 'lecture' && req.body.lecture_id ? Number(req.body.lecture_id) : null;

        if (parent_type === 'course' && !course_id) {
          return res.status(400).json({ error: 'يرجى اختيار الكورس المرتبط بالدرس' });
        }
        if (parent_type === 'lecture' && !lecture_id) {
          return res.status(400).json({ error: 'يرجى اختيار المحاضرة المرتبطة بالدرس' });
        }

        const content_html = String(req.body.content_html || '').trim();
        const media_url = String(req.body.media_url || '').trim();
        if (lesson_type === 'text' && !content_html) {
          return res.status(400).json({ error: 'يرجى كتابة المحتوى النصي للدرس' });
        }
        if (lesson_type !== 'text' && !media_url) {
          return res.status(400).json({ error: 'يرجى رفع الملف أو إدخال رابط المحتوى لهذا الدرس' });
        }

        const status = ['published', 'hidden', 'draft'].includes(req.body.status) ? req.body.status : 'published';
        const nowIso = new Date().toISOString();

        const { data, error } = await supabase
          .from('managed_lessons')
          .insert({
            parent_type,
            course_id,
            unit_id,
            lecture_id,
            lesson_type,
            title,
            description: String(req.body.description || '').trim(),
            content_html: content_html || null,
            media_url: media_url || null,
            media_size: req.body.media_size || null,
            duration_minutes: Math.max(0, Number(req.body.duration_minutes || 0)),
            status,
            is_free_preview: Boolean(req.body.is_free_preview),
            sort_order: Number(req.body.sort_order || 0),
            created_at: nowIso,
            updated_at: nowIso,
          })
          .select('*')
          .single();

        if (error) throw error;
        await logAdminAction(admin.id, 'إضافة درس جديد', 'managed_lesson', data.id, `تمت إضافة درس (${lesson_type}): ${title}`);
        return res.status(201).json(data);
      }

      if (resource === 'assignments') {
        const title = String(req.body.title || '').trim();
        const grade = String(req.body.grade || '').trim();
        if (!title || !VALID_GRADES.includes(grade)) {
          return res.status(400).json({ error: 'عنوان الواجب والصف الدراسي مطلوبان' });
        }
        const parent_type = ['course', 'lecture', 'lesson'].includes(req.body.parent_type) ? req.body.parent_type : 'course';
        const nowIso = new Date().toISOString();
        const { data, error } = await supabase
          .from('assignments')
          .insert({
            parent_type,
            course_id: parent_type === 'course' && req.body.course_id ? Number(req.body.course_id) : null,
            lecture_id: parent_type === 'lecture' && req.body.lecture_id ? Number(req.body.lecture_id) : null,
            lesson_id: parent_type === 'lesson' && req.body.lesson_id ? Number(req.body.lesson_id) : null,
            grade,
            title,
            instructions_html: String(req.body.instructions_html || ''),
            attachment_url: req.body.attachment_url || null,
            attachment_size: req.body.attachment_size || null,
            max_score: Math.max(1, Number(req.body.max_score || 10)),
            due_at: req.body.due_at || null,
            status: ['published', 'hidden', 'draft'].includes(req.body.status) ? req.body.status : 'published',
            created_at: nowIso,
            updated_at: nowIso,
          })
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'إضافة واجب وتدريب', 'assignment', data.id, `تم إنشاء الواجب: ${title}`);
        return res.status(201).json(data);
      }

      return res.status(400).json({ error: 'مورد غير معروف' });
    }

    if (req.method === 'PUT') {
      const id = Number(req.body.id);
      if (!id) return res.status(400).json({ error: 'معرف السجل مطلوب' });

      if (resource === 'courses') {
        const updates = { updated_at: new Date().toISOString() };
        for (const f of ['title', 'description', 'grade', 'cover_url', 'price', 'is_free', 'is_published', 'sort_order']) {
          if (req.body[f] !== undefined) updates[f] = req.body[f];
        }
        const { data, error } = await supabase.from('courses').update(updates).eq('id', id).select('*').single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تعديل كورس', 'course', id, `تم تحديث الكورس: ${data.title}`);
        return res.status(200).json(data);
      }

      if (resource === 'units') {
        const updates = {};
        for (const f of ['course_id', 'title', 'description', 'sort_order', 'is_published']) {
          if (req.body[f] !== undefined) updates[f] = req.body[f];
        }
        const { data, error } = await supabase.from('units').update(updates).eq('id', id).select('*').single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تعديل وحدة', 'unit', id, `تم تحديث الوحدة: ${data.title}`);
        return res.status(200).json(data);
      }

      if (resource === 'lessons') {
        const updates = {};
        for (const f of ['course_id', 'unit_id', 'title', 'description', 'video_url', 'video_type', 'duration_minutes', 'is_published', 'is_free_preview', 'sort_order']) {
          if (req.body[f] !== undefined) updates[f] = req.body[f];
        }
        const { data, error } = await supabase.from('lessons').update(updates).eq('id', id).select('*').single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تعديل درس', 'lesson', id, `تم تحديث الدرس: ${data.title}`);
        return res.status(200).json(data);
      }

      if (resource === 'attachments') {
        const updates = {};
        for (const f of ['lesson_id', 'course_id', 'title', 'file_type', 'file_url', 'file_size', 'is_published']) {
          if (req.body[f] !== undefined) updates[f] = req.body[f];
        }
        const { data, error } = await supabase.from('lesson_attachments').update(updates).eq('id', id).select('*').single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تعديل مرفق', 'attachment', id, `تم تحديث المرفق: ${data.title}`);
        return res.status(200).json(data);
      }

      if (resource === 'lectures') {
        const updates = { updated_at: new Date().toISOString() };
        const fields = [
          'title', 'short_description', 'description_html', 'cover_url', 'video_url',
          'grade', 'course_id', 'unit_id', 'price', 'discount_price', 'is_free',
          'availability_status', 'access_scope', 'sale_mode', 'status',
          'watch_duration_days', 'available_from', 'available_until',
          'show_to_students', 'allow_after_subscription_end',
          'show_price', 'show_students_count', 'show_description', 'sort_order',
        ];
        for (const f of fields) {
          if (req.body[f] !== undefined) {
            updates[f] = req.body[f] === '' ? null : req.body[f];
          }
        }
        if (updates.is_free === true) {
          updates.price = 0;
          updates.discount_price = null;
        }
        if (updates.status && !['published', 'hidden', 'draft', 'suspended'].includes(updates.status)) {
          return res.status(400).json({ error: 'حالة المحاضرة غير صالحة' });
        }
        const { data, error } = await supabase
          .from('lectures')
          .update(updates)
          .eq('id', id)
          .is('deleted_at', null)
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تعديل محاضرة', 'lecture', id, `تم تحديث المحاضرة: ${data.title}`);
        return res.status(200).json(data);
      }

      if (resource === 'lecture_enrollments') {
        const updates = {};
        for (const f of ['status', 'access_type', 'expires_at', 'notes']) {
          if (req.body[f] !== undefined) updates[f] = req.body[f] === '' ? null : req.body[f];
        }
        const { data, error } = await supabase
          .from('lecture_enrollments')
          .update(updates)
          .eq('id', id)
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تحديث صلاحية طالب لمحاضرة', 'lecture_enrollment', id, `تحديث حالة صلاحية الوصول رقم ${id} إلى ${data.status}`);
        return res.status(200).json(data);
      }

      if (resource === 'lecture_requests') {
        const updates = {};
        if (req.body.status && ['pending', 'in_progress', 'completed'].includes(req.body.status)) {
          updates.status = req.body.status;
        }
        if (req.body.notes !== undefined) updates.notes = String(req.body.notes);
        const { data, error } = await supabase
          .from('lecture_requests')
          .update(updates)
          .eq('id', id)
          .select('*')
          .single();
        if (error) throw error;
        return res.status(200).json(data);
      }

      if (resource === 'managed_lessons') {
        const updates = { updated_at: new Date().toISOString() };
        const fields = [
          'parent_type', 'course_id', 'unit_id', 'lecture_id', 'lesson_type',
          'title', 'description', 'content_html', 'media_url', 'media_size',
          'duration_minutes', 'status', 'is_free_preview', 'sort_order',
        ];
        for (const f of fields) {
          if (req.body[f] !== undefined) updates[f] = req.body[f] === '' ? null : req.body[f];
        }
        if (updates.parent_type === 'course') {
          updates.lecture_id = null;
        } else if (updates.parent_type === 'lecture') {
          updates.course_id = null;
          updates.unit_id = null;
        }
        const { data, error } = await supabase
          .from('managed_lessons')
          .update(updates)
          .eq('id', id)
          .is('deleted_at', null)
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تعديل درس', 'managed_lesson', id, `تم تحديث الدرس: ${data.title}`);
        return res.status(200).json(data);
      }

      if (resource === 'assignments') {
        const updates = { updated_at: new Date().toISOString() };
        for (const f of ['parent_type', 'course_id', 'lecture_id', 'lesson_id', 'grade', 'title', 'instructions_html', 'attachment_url', 'attachment_size', 'max_score', 'due_at', 'status']) {
          if (req.body[f] !== undefined) updates[f] = req.body[f] === '' ? null : req.body[f];
        }
        const { data, error } = await supabase.from('assignments').update(updates).eq('id', id).is('deleted_at', null).select('*').single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تعديل واجب', 'assignment', id, `تم تحديث الواجب: ${data.title}`);
        return res.status(200).json(data);
      }

      if (resource === 'assignment_submissions') {
        const score = Number(req.body.score ?? 0);
        const teacher_feedback = String(req.body.teacher_feedback || '').trim();
        const { data, error } = await supabase
          .from('assignment_submissions')
          .update({
            score,
            teacher_feedback,
            status: 'graded',
            graded_at: new Date().toISOString(),
          })
          .eq('id', id)
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تصحيح واجب طالب', 'assignment_submission', id, `تم رصد درجة ${score} للتسليم رقم ${id}`);
        return res.status(200).json(data);
      }

      return res.status(400).json({ error: 'مورد غير معروف' });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.body?.id || req.query.id);
      if (!id) return res.status(400).json({ error: 'معرف السجل مطلوب' });

      if (resource === 'assignments') {
        const nowIso = new Date().toISOString();
        const { data: a } = await supabase.from('assignments').select('id, title').eq('id', id).maybeSingle();
        if (!a) return res.status(404).json({ error: 'الواجب غير موجود' });
        const { error } = await supabase.from('assignments').update({ deleted_at: nowIso, status: 'hidden', updated_at: nowIso }).eq('id', id);
        if (error) throw error;
        await logAdminAction(admin.id, 'حذف واجب', 'assignment', id, `تم حذف الواجب: ${a.title}`);
        return res.status(200).json({ ok: true });
      }

      if (resource === 'managed_lessons') {
        const nowIso = new Date().toISOString();
        const { data: ml } = await supabase.from('managed_lessons').select('id, title').eq('id', id).maybeSingle();
        if (!ml) return res.status(404).json({ error: 'الدرس غير موجود' });
        const { error } = await supabase
          .from('managed_lessons')
          .update({ deleted_at: nowIso, status: 'hidden', updated_at: nowIso })
          .eq('id', id);
        if (error) throw error;
        await logAdminAction(admin.id, 'حذف درس', 'managed_lesson', id, `تم حذف الدرس: ${ml.title}`);
        return res.status(200).json({ ok: true });
      }

      if (resource === 'lectures') {
        // Safe soft-delete: preserves all linked student records, enrollments, and history!
        const nowIso = new Date().toISOString();
        const { data: lec } = await supabase.from('lectures').select('id, title').eq('id', id).maybeSingle();
        if (!lec) return res.status(404).json({ error: 'المحاضرة غير موجودة' });
        const { error } = await supabase
          .from('lectures')
          .update({ deleted_at: nowIso, status: 'hidden', show_to_students: false, updated_at: nowIso })
          .eq('id', id);
        if (error) throw error;
        await logAdminAction(admin.id, 'حذف محاضرة (آمن)', 'lecture', id, `تم حذف المحاضرة "${lec.title}" مع الحفاظ على السجلات المرتبطة`);
        return res.status(200).json({ ok: true });
      }

      const tableMap = {
        courses: { table: 'courses', label: 'كورس' },
        units: { table: 'units', label: 'وحدة' },
        lessons: { table: 'lessons', label: 'درس' },
        attachments: { table: 'lesson_attachments', label: 'مرفق' },
        lecture_enrollments: { table: 'lecture_enrollments', label: 'صلاحية محاضرة' },
        lecture_requests: { table: 'lecture_requests', label: 'طلب محاضرة' },
      };

      const target = tableMap[resource];
      if (!target) return res.status(400).json({ error: 'مورد غير معروف' });

      const { error } = await supabase.from(target.table).delete().eq('id', id);
      if (error) throw error;
      await logAdminAction(admin.id, `حذف ${target.label}`, resource, id, `تم حذف ${target.label} رقم ${id}`);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Admin Content API error:', err);
    return res.status(500).json({ error: err.message || 'خطأ في الخادم' });
  }
}
