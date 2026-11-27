import supabase from './db-client.js';
import {
  setCors,
  requireAdmin,
  hashPassword,
  normalizePhone,
  isValidEgyptianPhone,
  normalizeEmail,
  isValidEmail,
  sanitizeUser,
  logAdminAction,
  VALID_GRADES,
} from './_security.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    if (req.method === 'GET') {
      const studentId = req.query.student_id ? Number(req.query.student_id) : null;

      if (studentId) {
        const { data: stu } = await supabase
          .from('users')
          .select('*')
          .eq('id', studentId)
          .eq('role', 'student')
          .maybeSingle();

        if (!stu) return res.status(404).json({ error: 'الطالب غير موجود' });

        const [secRes, subsRes, attemptsRes, progRes, coursesRes, examsRes] = await Promise.all([
          supabase.from('student_security_profiles').select('*').eq('user_id', studentId).maybeSingle(),
          supabase.from('subscriptions').select('*').eq('student_id', studentId).order('created_at', { ascending: false }),
          supabase.from('exam_attempts').select('*').eq('student_id', studentId).order('started_at', { ascending: false }),
          supabase.from('lesson_progress').select('*').eq('student_id', studentId),
          supabase.from('courses').select('id, title, grade'),
          supabase.from('exams').select('id, title, exam_type'),
        ]);

        const courseMap = Object.fromEntries((coursesRes.data || []).map((c) => [c.id, c]));
        const examMap = Object.fromEntries((examsRes.data || []).map((e) => [e.id, e]));
        const sec = secRes.data || null;

        return res.status(200).json({
          student: {
            ...sanitizeUser(stu),
            email: sec?.email || '',
            email_verified: Boolean(sec?.email_verified),
            security_locked: Boolean(sec?.security_locked),
            lock_reason: sec?.lock_reason || null,
            locked_at: sec?.locked_at || null,
          },
          subscriptions: (subsRes.data || []).map((s) => ({ ...s, course_title: courseMap[s.course_id]?.title || '' })),
          attempts: (attemptsRes.data || []).map((a) => ({ ...a, exam_title: examMap[a.exam_id]?.title || '' })),
          completed_lessons_count: (progRes.data || []).filter((p) => p.completed).length,
        });
      }

      // List all students ONLY (NEVER includes admin account!)
      const nowIso = new Date().toISOString();
      const [studentsRes, secRes, subsRes, attemptsRes, progRes, sessRes] = await Promise.all([
        supabase.from('users').select('*').eq('role', 'student').order('created_at', { ascending: false }),
        supabase.from('student_security_profiles').select('*'),
        supabase.from('subscriptions').select('student_id, course_id, status'),
        supabase.from('exam_attempts').select('student_id, percentage, status').eq('status', 'submitted'),
        supabase.from('lesson_progress').select('student_id, completed').eq('completed', true),
        supabase.from('sessions').select('user_id').eq('role', 'student').gt('expires_at', nowIso),
      ]);

      const activeDevices = {};
      for (const ses of sessRes.data || []) {
        activeDevices[ses.user_id] = (activeDevices[ses.user_id] || 0) + 1;
      }

      const secMap = Object.fromEntries((secRes.data || []).map((p) => [p.user_id, p]));
      const subCount = {};
      for (const s of subsRes.data || []) {
        if (s.student_id && s.status === 'active') subCount[s.student_id] = (subCount[s.student_id] || 0) + 1;
      }
      const examScores = {};
      for (const a of attemptsRes.data || []) {
        if (!examScores[a.student_id]) examScores[a.student_id] = [];
        examScores[a.student_id].push(Number(a.percentage || 0));
      }
      const doneLessons = {};
      for (const p of progRes.data || []) {
        doneLessons[p.student_id] = (doneLessons[p.student_id] || 0) + 1;
      }

      let students = (studentsRes.data || []).map((u) => {
        const scores = examScores[u.id] || [];
        const sec = secMap[u.id] || null;
        return {
          ...sanitizeUser(u),
          email: sec?.email || '',
          email_verified: Boolean(sec?.email_verified),
          security_locked: Boolean(sec?.security_locked),
          lock_reason: sec?.lock_reason || null,
          active_subscriptions: subCount[u.id] || 0,
          active_devices: activeDevices[u.id] || 0,
          exams_taken: scores.length,
          avg_exam_score: scores.length > 0 ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : 0,
          completed_lessons: doneLessons[u.id] || 0,
        };
      });

      const search = String(req.query.search || '').trim().toLowerCase();
      const grade = String(req.query.grade || '').trim();
      const status = String(req.query.status || '').trim();

      if (search) {
        students = students.filter(
          (s) =>
            s.full_name.toLowerCase().includes(search) ||
            s.phone.includes(search) ||
            (s.email && s.email.toLowerCase().includes(search)) ||
            (s.parent_phone && s.parent_phone.includes(search)) ||
            (s.governorate && s.governorate.toLowerCase().includes(search))
        );
      }
      if (grade && VALID_GRADES.includes(grade)) {
        students = students.filter((s) => s.grade === grade);
      }
      if (status === 'active') students = students.filter((s) => s.is_active && !s.security_locked);
      if (status === 'suspended') students = students.filter((s) => !s.is_active || s.security_locked);

      return res.status(200).json({ students });
    }

    if (req.method === 'PUT') {
      const id = Number(req.body.id);
      if (!id) return res.status(400).json({ error: 'معرف الطالب مطلوب' });

      const { data: target } = await supabase.from('users').select('id, role, full_name').eq('id', id).maybeSingle();
      if (!target || target.role !== 'student') {
        return res.status(404).json({ error: 'حساب الطالب غير موجود' });
      }

      if (req.body.clear_sessions === true) {
        await supabase.from('sessions').delete().eq('user_id', id);
        await logAdminAction(admin.id, 'فصل أجهزة طالب', 'student', id, `تم تسجيل خروج جميع الأجهزة النشطة للطالب: ${target.full_name}`);
        return res.status(200).json({ ok: true, message: 'تم فصل جميع الأجهزة النشطة للطالب بنجاح' });
      }

      const updates = {};
      if (req.body.full_name !== undefined) updates.full_name = String(req.body.full_name).trim();
      if (req.body.phone !== undefined) {
        const ph = normalizePhone(req.body.phone);
        if (!isValidEgyptianPhone(ph)) return res.status(400).json({ error: 'رقم هاتف الطالب غير صحيح' });
        const { data: dup } = await supabase.from('users').select('id').eq('phone', ph).neq('id', id).maybeSingle();
        if (dup) return res.status(409).json({ error: 'رقم الهاتف مستخدم بالفعل' });
        updates.phone = ph;
      }
      if (req.body.parent_phone !== undefined) {
        const pp = normalizePhone(req.body.parent_phone);
        if (pp && !isValidEgyptianPhone(pp)) return res.status(400).json({ error: 'رقم ولي الأمر غير صحيح' });
        updates.parent_phone = pp;
      }
      if (req.body.governorate !== undefined) updates.governorate = String(req.body.governorate).trim();
      if (req.body.grade !== undefined) {
        if (!VALID_GRADES.includes(req.body.grade)) return res.status(400).json({ error: 'الصف الدراسي غير صحيح' });
        updates.grade = req.body.grade;
      }
      if (req.body.is_active !== undefined) updates.is_active = Boolean(req.body.is_active);
      if (req.body.notes !== undefined) updates.notes = String(req.body.notes);
      if (req.body.new_password && String(req.body.new_password).length >= 6) {
        updates.password_hash = hashPassword(req.body.new_password);
      }

      // Admin can also update student's registered email securely
      if (req.body.email !== undefined && String(req.body.email).trim() !== '') {
        const em = normalizeEmail(req.body.email);
        if (!isValidEmail(em)) return res.status(400).json({ error: 'صيغة البريد الإلكتروني غير صحيحة' });
        const { data: dupEm } = await supabase
          .from('student_security_profiles')
          .select('id, user_id')
          .eq('email', em)
          .neq('user_id', id)
          .maybeSingle();
        if (dupEm) return res.status(409).json({ error: 'البريد الإلكتروني مسجل لحساب طالب آخر' });

        const { data: existingSec } = await supabase
          .from('student_security_profiles')
          .select('id')
          .eq('user_id', id)
          .maybeSingle();

        const nowIso = new Date().toISOString();
        if (existingSec) {
          await supabase
            .from('student_security_profiles')
            .update({ email: em, email_verified: true, updated_at: nowIso })
            .eq('id', existingSec.id);
        } else {
          await supabase.from('student_security_profiles').insert({
            user_id: id,
            email: em,
            email_verified: true,
            security_locked: false,
            failed_otp_count: 0,
            updated_at: nowIso,
          });
        }
      }

      const { data: updated, error } = await supabase
        .from('users')
        .update(updates)
        .eq('id', id)
        .eq('role', 'student')
        .select('*')
        .single();

      if (error) throw error;

      if (updates.is_active === false || updates.password_hash) {
        await supabase.from('sessions').delete().eq('user_id', id);
      }

      await logAdminAction(admin.id, 'تعديل بيانات طالب', 'student', id, `تم تحديث بيانات الطالب: ${updated.full_name}`);
      return res.status(200).json({ student: sanitizeUser(updated) });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.body?.id || req.query.id);
      if (!id) return res.status(400).json({ error: 'معرف الطالب مطلوب' });

      const { data: target } = await supabase.from('users').select('id, role, full_name').eq('id', id).maybeSingle();
      if (!target || target.role !== 'student') {
        return res.status(403).json({ error: 'لا يمكن حذف هذا الحساب' });
      }

      const { error } = await supabase.from('users').delete().eq('id', id).eq('role', 'student');
      if (error) throw error;

      await logAdminAction(admin.id, 'حذف طالب', 'student', id, `تم حذف حساب الطالب: ${target.full_name}`);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Admin Users API error:', err);
    return res.status(500).json({ error: err.message || 'خطأ في الخادم' });
  }
}
