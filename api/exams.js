import supabase from './db-client.js';
import {
  setCors,
  requireAuth,
  requireAdmin,
  getAccessibleCourseIds,
  hasActivePlatformSubscription,
  logAdminAction,
  VALID_GRADES,
} from './_security.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const user = await requireAuth(req, res);
    if (!user) return;

    // =================== ADMIN SCOPE ===================
    const isAdminReq = req.query.scope === 'admin' || req.body?.scope === 'admin' || req.method === 'PUT' || req.method === 'DELETE';

    if (isAdminReq) {
      if (user.role !== 'admin') {
        return res.status(403).json({ error: 'غير مصرح للطلاب بإدارة الامتحانات أو الأسئلة أو النتائج.' });
      }

      const resource = req.query.resource || req.body?.resource || 'exams';

      if (req.method === 'GET') {
        if (resource === 'exams') {
          const [examsRes, qRes, attRes] = await Promise.all([
            supabase.from('exams').select('*').order('created_at', { ascending: false }),
            supabase.from('exam_questions').select('id, exam_id, marks'),
            supabase.from('exam_attempts').select('id, exam_id, status, percentage').eq('status', 'submitted'),
          ]);
          const qByExam = {};
          const marksByExam = {};
          for (const q of qRes.data || []) {
            qByExam[q.exam_id] = (qByExam[q.exam_id] || 0) + 1;
            marksByExam[q.exam_id] = (marksByExam[q.exam_id] || 0) + Number(q.marks || 1);
          }
          const attByExam = {};
          for (const a of attRes.data || []) {
            if (!attByExam[a.exam_id]) attByExam[a.exam_id] = [];
            attByExam[a.exam_id].push(Number(a.percentage || 0));
          }
          const exams = (examsRes.data || []).map((e) => {
            const list = attByExam[e.id] || [];
            return {
              ...e,
              questions_count: qByExam[e.id] || 0,
              total_marks: marksByExam[e.id] || 0,
              attempts_count: list.length,
              avg_percentage: list.length > 0 ? Math.round(list.reduce((s, v) => s + v, 0) / list.length) : 0,
            };
          });
          return res.status(200).json({ exams });
        }

        if (resource === 'questions') {
          let query = supabase.from('exam_questions').select('*').order('exam_id', { ascending: false }).order('sort_order', { ascending: true }).order('id', { ascending: true });
          if (req.query.exam_id) query = query.eq('exam_id', Number(req.query.exam_id));
          const { data, error } = await query;
          if (error) throw error;
          return res.status(200).json({ questions: data || [] });
        }

        if (resource === 'results') {
          let query = supabase.from('exam_attempts').select('*').order('started_at', { ascending: false });
          if (req.query.exam_id) query = query.eq('exam_id', Number(req.query.exam_id));
          if (req.query.student_id) query = query.eq('student_id', Number(req.query.student_id));
          const [attRes, examsRes, studentsRes] = await Promise.all([
            query,
            supabase.from('exams').select('id, title, grade, exam_type'),
            supabase.from('users').select('id, full_name, phone, grade').eq('role', 'student'),
          ]);
          const examMap = Object.fromEntries((examsRes.data || []).map((e) => [e.id, e]));
          const stuMap = Object.fromEntries((studentsRes.data || []).map((s) => [s.id, s]));

          const results = (attRes.data || []).map((a) => ({
            ...a,
            exam_title: examMap[a.exam_id]?.title || 'امتحان محذوف',
            exam_grade: examMap[a.exam_id]?.grade || '',
            exam_type: examMap[a.exam_id]?.exam_type || '',
            student_name: stuMap[a.student_id]?.full_name || 'طالب محذوف',
            student_phone: stuMap[a.student_id]?.phone || '',
            student_grade: stuMap[a.student_id]?.grade || '',
          }));
          return res.status(200).json({ results });
        }

        return res.status(400).json({ error: 'مورد غير معروف' });
      }

      if (req.method === 'POST') {
        if (resource === 'exam') {
          const title = String(req.body.title || '').trim();
          const grade = String(req.body.grade || '').trim();
          if (!title || !VALID_GRADES.includes(grade)) {
            return res.status(400).json({ error: 'عنوان الامتحان والصف الدراسي مطلوبان' });
          }

          const payload = {
            title,
            description: String(req.body.description || '').trim(),
            grade,
            course_id: req.body.course_id ? Number(req.body.course_id) : null,
            unit_id: req.body.unit_id ? Number(req.body.unit_id) : null,
            lesson_id: req.body.lesson_id ? Number(req.body.lesson_id) : null,
            exam_type: ['lesson', 'unit', 'comprehensive'].includes(req.body.exam_type) ? req.body.exam_type : 'comprehensive',
            duration_minutes: Math.max(1, Number(req.body.duration_minutes || 30)),
            pass_percentage: Math.min(100, Math.max(0, Number(req.body.pass_percentage ?? 50))),
            max_attempts: Math.max(1, Number(req.body.max_attempts || 1)),
            starts_at: req.body.starts_at || null,
            ends_at: req.body.ends_at || null,
            show_answers_after_submit: Boolean(req.body.show_answers_after_submit),
            is_published: Boolean(req.body.is_published),
            created_at: new Date().toISOString(),
          };

          const { data, error } = await supabase.from('exams').insert(payload).select('*').single();
          if (error) throw error;
          await logAdminAction(user.id, 'إنشاء امتحان', 'exam', data.id, `تم إنشاء الامتحان: ${title}`);
          return res.status(201).json(data);
        }

        if (resource === 'question') {
          const exam_id = Number(req.body.exam_id);
          const question_text = String(req.body.question_text || '').trim();
          const option_a = String(req.body.option_a || '').trim();
          const option_b = String(req.body.option_b || '').trim();
          const option_c = String(req.body.option_c || '').trim();
          const option_d = String(req.body.option_d || '').trim();
          const correct_option = String(req.body.correct_option || '').toLowerCase();

          if (!exam_id || !question_text || !option_a || !option_b || !option_c || !option_d) {
            return res.status(400).json({ error: 'يرجى إدخال نص السؤال والاختيارات الأربعة كاملة' });
          }
          if (!['a', 'b', 'c', 'd'].includes(correct_option)) {
            return res.status(400).json({ error: 'يجب تحديد الإجابة الصحيحة (a أو b أو c أو d)' });
          }

          const { data, error } = await supabase
            .from('exam_questions')
            .insert({
              exam_id,
              question_text,
              question_image_url: req.body.question_image_url || null,
              option_a,
              option_b,
              option_c,
              option_d,
              correct_option,
              explanation: String(req.body.explanation || '').trim(),
              marks: Math.max(0.5, Number(req.body.marks || 1)),
              sort_order: Number(req.body.sort_order || 0),
              created_at: new Date().toISOString(),
            })
            .select('*')
            .single();
          if (error) throw error;
          await logAdminAction(user.id, 'إضافة سؤال', 'exam_question', data.id, `تمت إضافة سؤال للامتحان رقم ${exam_id}`);
          return res.status(201).json(data);
        }

        return res.status(400).json({ error: 'مورد غير معروف' });
      }

      if (req.method === 'PUT') {
        const id = Number(req.body.id);
        if (!id) return res.status(400).json({ error: 'معرف السجل مطلوب' });

        if (resource === 'exam') {
          const updates = {};
          const fields = [
            'title', 'description', 'grade', 'course_id', 'unit_id', 'lesson_id',
            'exam_type', 'duration_minutes', 'pass_percentage', 'max_attempts',
            'starts_at', 'ends_at', 'show_answers_after_submit', 'is_published',
          ];
          for (const f of fields) {
            if (req.body[f] !== undefined) updates[f] = req.body[f] === '' ? null : req.body[f];
          }
          const { data, error } = await supabase.from('exams').update(updates).eq('id', id).select('*').single();
          if (error) throw error;
          await logAdminAction(user.id, 'تعديل امتحان', 'exam', id, `تم تحديث بيانات الامتحان: ${data.title}`);
          return res.status(200).json(data);
        }

        if (resource === 'question') {
          const updates = {};
          const fields = ['exam_id', 'question_text', 'question_image_url', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_option', 'explanation', 'marks', 'sort_order'];
          for (const f of fields) {
            if (req.body[f] !== undefined) updates[f] = req.body[f];
          }
          const { data, error } = await supabase.from('exam_questions').update(updates).eq('id', id).select('*').single();
          if (error) throw error;
          await logAdminAction(user.id, 'تعديل سؤال', 'exam_question', id, `تم تحديث السؤال رقم ${id}`);
          return res.status(200).json(data);
        }

        return res.status(400).json({ error: 'مورد غير معروف' });
      }

      if (req.method === 'DELETE') {
        const id = Number(req.body?.id || req.query.id);
        if (!id) return res.status(400).json({ error: 'معرف السجل مطلوب' });

        if (resource === 'exam') {
          const { error } = await supabase.from('exams').delete().eq('id', id);
          if (error) throw error;
          await logAdminAction(user.id, 'حذف امتحان', 'exam', id, `تم حذف الامتحان رقم ${id}`);
          return res.status(200).json({ ok: true });
        }
        if (resource === 'question') {
          const { error } = await supabase.from('exam_questions').delete().eq('id', id);
          if (error) throw error;
          await logAdminAction(user.id, 'حذف سؤال', 'exam_question', id, `تم حذف السؤال رقم ${id}`);
          return res.status(200).json({ ok: true });
        }
        if (resource === 'attempt') {
          const { error } = await supabase.from('exam_attempts').delete().eq('id', id);
          if (error) throw error;
          await logAdminAction(user.id, 'إعادة ضبط محاولة امتحان', 'exam_attempt', id, `تم حذف/إعادة ضبط محاولة الامتحان رقم ${id}`);
          return res.status(200).json({ ok: true });
        }
        return res.status(400).json({ error: 'مورد غير معروف' });
      }
    }

    // =================== STUDENT SCOPE ===================
    if (user.role !== 'student') {
      return res.status(403).json({ error: 'هذا الإجراء مخصص للطلاب فقط' });
    }

    const isSubscribed = await hasActivePlatformSubscription(user);
    const allowedCourseIds = isSubscribed ? await getAccessibleCourseIds(user) : [];

    if (req.method === 'GET') {
      const action = req.query.action || 'list';

      if (!isSubscribed) {
        if (action === 'list') {
          return res.status(200).json({ exams: [], attempts: [], is_subscribed: false });
        }
        return res.status(403).json({ error: 'الامتحانات ونتائجها متاحة للطلاب المشتركين في المنصة فقط.' });
      }

      if (action === 'list') {
        const [examsRes, qRes, attRes] = await Promise.all([
          supabase.from('exams').select('id, title, description, grade, course_id, unit_id, lesson_id, exam_type, duration_minutes, pass_percentage, max_attempts, starts_at, ends_at, show_answers_after_submit, created_at').eq('is_published', true).eq('grade', user.grade).order('created_at', { ascending: false }),
          supabase.from('exam_questions').select('id, exam_id, marks'),
          supabase.from('exam_attempts').select('*').eq('student_id', user.id).order('started_at', { ascending: false }),
        ]);

        const qCount = {};
        const totalMarks = {};
        for (const q of qRes.data || []) {
          qCount[q.exam_id] = (qCount[q.exam_id] || 0) + 1;
          totalMarks[q.exam_id] = (totalMarks[q.exam_id] || 0) + Number(q.marks || 1);
        }

        const attemptsByExam = {};
        for (const a of attRes.data || []) {
          if (!attemptsByExam[a.exam_id]) attemptsByExam[a.exam_id] = [];
          attemptsByExam[a.exam_id].push(a);
        }

        const accessibleExams = (examsRes.data || [])
          .filter((e) => !e.course_id || allowedCourseIds.includes(e.course_id))
          .map((e) => {
            const myAtts = attemptsByExam[e.id] || [];
            const submitted = myAtts.filter((a) => a.status === 'submitted');
            const bestScore = submitted.length > 0 ? Math.max(...submitted.map((a) => Number(a.percentage || 0))) : null;
            return {
              ...e,
              questions_count: qCount[e.id] || 0,
              total_marks: totalMarks[e.id] || 0,
              attempts_used: myAtts.length,
              best_percentage: bestScore,
              in_progress_attempt: myAtts.find((a) => a.status === 'in_progress') || null,
            };
          });

        return res.status(200).json({ exams: accessibleExams, attempts: attRes.data || [] });
      }

      if (action === 'attempt-review') {
        const attemptId = Number(req.query.attempt_id);
        const { data: attempt } = await supabase
          .from('exam_attempts')
          .select('*')
          .eq('id', attemptId)
          .eq('student_id', user.id)
          .eq('status', 'submitted')
          .maybeSingle();

        if (!attempt) return res.status(404).json({ error: 'المحاولة غير موجودة' });

        const { data: exam } = await supabase.from('exams').select('*').eq('id', attempt.exam_id).single();
        if (!exam) return res.status(404).json({ error: 'الامتحان غير موجود' });

        // Security: Only return correct answers if teacher enabled show_answers_after_submit!
        if (!exam.show_answers_after_submit) {
          return res.status(200).json({ attempt, exam, show_answers: false, breakdown: [] });
        }

        const { data: questions } = await supabase
          .from('exam_questions')
          .select('id, question_text, question_image_url, option_a, option_b, option_c, option_d, correct_option, explanation, marks, sort_order')
          .eq('exam_id', exam.id)
          .order('sort_order', { ascending: true })
          .order('id', { ascending: true });

        const ansMap = attempt.answers || {};
        const breakdown = (questions || []).map((q) => ({
          ...q,
          student_answer: ansMap[q.id] || null,
          is_correct: ansMap[q.id] === q.correct_option,
        }));

        return res.status(200).json({ attempt, exam, show_answers: true, breakdown });
      }

      return res.status(400).json({ error: 'إجراء غير معروف' });
    }

    if (req.method === 'POST') {
      if (!isSubscribed) {
        return res.status(403).json({ error: 'يجب الاشتراك في المنصة أولاً لتتمكن من دخول الامتحانات.' });
      }
      const { action } = req.body || {};

      if (action === 'start') {
        const exam_id = Number(req.body.exam_id);
        const { data: exam } = await supabase
          .from('exams')
          .select('*')
          .eq('id', exam_id)
          .eq('is_published', true)
          .maybeSingle();

        if (!exam || exam.grade !== user.grade || (exam.course_id && !allowedCourseIds.includes(exam.course_id))) {
          return res.status(403).json({ error: 'هذا الامتحان غير متاح لك حالياً' });
        }

        const now = Date.now();
        if (exam.starts_at && new Date(exam.starts_at).getTime() > now) {
          return res.status(400).json({ error: 'لم يبدأ موعد هذا الامتحان بعد' });
        }
        if (exam.ends_at && new Date(exam.ends_at).getTime() < now) {
          return res.status(400).json({ error: 'انتهى موعد هذا الامتحان' });
        }

        // Security: NEVER select correct_option or explanation!
        const { data: questions } = await supabase
          .from('exam_questions')
          .select('id, exam_id, question_text, question_image_url, option_a, option_b, option_c, option_d, marks, sort_order')
          .eq('exam_id', exam.id)
          .order('sort_order', { ascending: true })
          .order('id', { ascending: true });

        if (!questions || questions.length === 0) {
          return res.status(400).json({ error: 'لا توجد أسئلة مضافة في هذا الامتحان بعد' });
        }

        const { data: existingAttempts } = await supabase
          .from('exam_attempts')
          .select('*')
          .eq('exam_id', exam.id)
          .eq('student_id', user.id)
          .order('started_at', { ascending: false });

        const inProgress = (existingAttempts || []).find((a) => a.status === 'in_progress');
        if (inProgress) {
          return res.status(200).json({ attempt: inProgress, exam, questions });
        }

        if ((existingAttempts || []).length >= Number(exam.max_attempts || 1)) {
          return res.status(400).json({ error: 'لقد استنفدت الحد الأقصى لعدد محاولات هذا الامتحان' });
        }

        const totalMarks = questions.reduce((sum, q) => sum + Number(q.marks || 1), 0);
        const { data: attempt, error } = await supabase
          .from('exam_attempts')
          .insert({
            exam_id: exam.id,
            student_id: user.id,
            status: 'in_progress',
            answers: {},
            score: 0,
            total_marks: totalMarks,
            percentage: 0,
            passed: false,
            started_at: new Date().toISOString(),
          })
          .select('*')
          .single();

        if (error) throw error;
        return res.status(201).json({ attempt, exam, questions });
      }

      if (action === 'submit') {
        const attempt_id = Number(req.body.attempt_id);
        const answers = req.body.answers && typeof req.body.answers === 'object' ? req.body.answers : {};

        const { data: attempt } = await supabase
          .from('exam_attempts')
          .select('*')
          .eq('id', attempt_id)
          .eq('student_id', user.id)
          .maybeSingle();

        if (!attempt) return res.status(404).json({ error: 'المحاولة غير موجودة' });
        if (attempt.status === 'submitted') {
          return res.status(400).json({ error: 'تم تسليم هذا الامتحان وتصحيحه مسبقاً' });
        }

        const { data: exam } = await supabase.from('exams').select('*').eq('id', attempt.exam_id).single();
        const { data: questions } = await supabase
          .from('exam_questions')
          .select('*')
          .eq('exam_id', attempt.exam_id)
          .order('sort_order', { ascending: true })
          .order('id', { ascending: true });

        let score = 0;
        let totalMarks = 0;
        const sanitizedAnswers = {};
        const breakdown = [];

        for (const q of questions || []) {
          const marks = Number(q.marks || 1);
          totalMarks += marks;
          const picked = ['a', 'b', 'c', 'd'].includes(String(answers[q.id] || '').toLowerCase())
            ? String(answers[q.id]).toLowerCase()
            : null;
          if (picked) sanitizedAnswers[q.id] = picked;
          const isCorrect = picked === q.correct_option;
          if (isCorrect) score += marks;

          if (exam?.show_answers_after_submit) {
            breakdown.push({
              id: q.id,
              question_text: q.question_text,
              option_a: q.option_a,
              option_b: q.option_b,
              option_c: q.option_c,
              option_d: q.option_d,
              correct_option: q.correct_option,
              explanation: q.explanation,
              marks,
              student_answer: picked,
              is_correct: isCorrect,
            });
          }
        }

        const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 100) : 0;
        const passed = percentage >= Number(exam?.pass_percentage ?? 50);

        const { data: savedAttempt, error } = await supabase
          .from('exam_attempts')
          .update({
            status: 'submitted',
            answers: sanitizedAnswers,
            score,
            total_marks: totalMarks,
            percentage,
            passed,
            submitted_at: new Date().toISOString(),
          })
          .eq('id', attempt.id)
          .select('*')
          .single();

        if (error) throw error;

        return res.status(200).json({
          attempt: savedAttempt,
          show_answers: Boolean(exam?.show_answers_after_submit),
          breakdown: exam?.show_answers_after_submit ? breakdown : [],
        });
      }

      return res.status(400).json({ error: 'إجراء غير معروف' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Exams API error:', err);
    return res.status(500).json({ error: err.message || 'خطأ في الخادم' });
  }
}
