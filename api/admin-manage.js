import crypto from 'crypto';
import supabase from './db-client.js';
import { setCors, requireAdmin, logAdminAction, logSecurityEvent } from './_security.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const resource = req.query.resource || req.body?.resource;

    if (req.method === 'GET') {
      if (resource === 'overview') {
        const [
          studentsRes,
          coursesRes,
          lessonsRes,
          examsRes,
          attemptsRes,
          subsRes,
          annRes,
          supportRes,
          lockedRes,
          logsRes,
          unreadChatsRes,
        ] = await Promise.all([
          supabase.from('users').select('id, grade, is_active, created_at').eq('role', 'student'),
          supabase.from('courses').select('id, grade, is_published'),
          supabase.from('lessons').select('id, is_published'),
          supabase.from('exams').select('id, grade, is_published'),
          supabase.from('exam_attempts').select('id, percentage, passed, status, submitted_at').eq('status', 'submitted'),
          supabase.from('subscriptions').select('id, status'),
          supabase.from('announcements').select('id, is_active'),
          supabase.from('support_requests').select('id, status, request_type').eq('status', 'pending'),
          supabase.from('student_security_profiles').select('id').eq('security_locked', true),
          supabase.from('admin_activity_logs').select('*').order('created_at', { ascending: false }).limit(15),
          supabase.from('support_conversations').select('id, unread_by_admin').gt('unread_by_admin', 0),
        ]);

        const students = studentsRes.data || [];
        const courses = coursesRes.data || [];
        const lessons = lessonsRes.data || [];
        const exams = examsRes.data || [];
        const attempts = attemptsRes.data || [];
        const subs = subsRes.data || [];

        const studentsByGrade = { '1st': 0, '2nd': 0, '3rd': 0 };
        for (const s of students) {
          if (studentsByGrade[s.grade] !== undefined) studentsByGrade[s.grade]++;
        }

        const coursesByGrade = { '1st': 0, '2nd': 0, '3rd': 0 };
        for (const c of courses) {
          if (coursesByGrade[c.grade] !== undefined) coursesByGrade[c.grade]++;
        }

        const avgExamScore =
          attempts.length > 0
            ? Math.round(attempts.reduce((sum, a) => sum + Number(a.percentage || 0), 0) / attempts.length)
            : 0;
        const passRate =
          attempts.length > 0
            ? Math.round((attempts.filter((a) => a.passed).length / attempts.length) * 100)
            : 0;

        return res.status(200).json({
          stats: {
            total_students: students.length,
            active_students: students.filter((s) => s.is_active).length,
            total_courses: courses.length,
            published_courses: courses.filter((c) => c.is_published).length,
            total_lessons: lessons.length,
            total_exams: exams.length,
            published_exams: exams.filter((e) => e.is_published).length,
            total_attempts: attempts.length,
            avg_exam_score: avgExamScore,
            pass_rate: passRate,
            active_subscriptions: subs.filter((s) => s.status === 'active').length,
            active_announcements: (annRes.data || []).filter((a) => a.is_active).length,
            pending_support: (supportRes.data || []).length,
            locked_accounts: (lockedRes.data || []).length,
            unread_chats: (unreadChatsRes.data || []).length,
          },
          charts: {
            students_by_grade: [
              { label: 'الأول الثانوي', key: '1st', value: studentsByGrade['1st'] },
              { label: 'الثاني الثانوي', key: '2nd', value: studentsByGrade['2nd'] },
              { label: 'الثالث الثانوي', key: '3rd', value: studentsByGrade['3rd'] },
            ],
            courses_by_grade: [
              { label: 'الأول الثانوي', key: '1st', value: coursesByGrade['1st'] },
              { label: 'الثاني الثانوي', key: '2nd', value: coursesByGrade['2nd'] },
              { label: 'الثالث الثانوي', key: '3rd', value: coursesByGrade['3rd'] },
            ],
          },
          recent_logs: logsRes.data || [],
        });
      }

      if (resource === 'locked-accounts') {
        const [secRes, stuRes, secLogsRes] = await Promise.all([
          supabase
            .from('student_security_profiles')
            .select('*')
            .order('locked_at', { ascending: false }),
          supabase
            .from('users')
            .select('id, full_name, phone, parent_phone, grade, governorate, is_active')
            .eq('role', 'student'),
          supabase
            .from('security_attempt_logs')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(300),
        ]);

        const stuMap = Object.fromEntries((stuRes.data || []).map((u) => [u.id, u]));
        const logsByUser = {};
        for (const l of secLogsRes.data || []) {
          if (!l.user_id) continue;
          if (!logsByUser[l.user_id]) logsByUser[l.user_id] = [];
          logsByUser[l.user_id].push(l);
        }

        const accounts = (secRes.data || [])
          .filter((p) => p.security_locked || p.locked_at)
          .map((p) => {
            const stu = stuMap[p.user_id] || {};
            return {
              ...p,
              full_name: stu.full_name || 'طالب محذوف',
              phone: stu.phone || '',
              parent_phone: stu.parent_phone || '',
              grade: stu.grade || '',
              governorate: stu.governorate || '',
              is_active: Boolean(stu.is_active),
              logs: logsByUser[p.user_id] || [],
            };
          });

        return res.status(200).json({ accounts });
      }

      if (resource === 'announcements') {
        const { data, error } = await supabase.from('announcements').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return res.status(200).json({ announcements: data || [] });
      }

      if (resource === 'subscriptions') {
        const [subsRes, coursesRes, studentsRes] = await Promise.all([
          supabase.from('subscriptions').select('*').order('created_at', { ascending: false }),
          supabase.from('courses').select('id, title, grade'),
          supabase.from('users').select('id, full_name, phone, grade').eq('role', 'student'),
        ]);
        const cMap = Object.fromEntries((coursesRes.data || []).map((c) => [c.id, c]));
        const sMap = Object.fromEntries((studentsRes.data || []).map((s) => [s.id, s]));

        const subscriptions = (subsRes.data || []).map((sub) => ({
          ...sub,
          course_title: cMap[sub.course_id]?.title || 'كورس محذوف',
          student_name: sub.student_id ? sMap[sub.student_id]?.full_name || 'طالب محذوف' : null,
          student_phone: sub.student_id ? sMap[sub.student_id]?.phone || '' : null,
        }));
        return res.status(200).json({ subscriptions });
      }

      if (resource === 'codes') {
        const [codesRes, coursesRes] = await Promise.all([
          supabase.from('activation_codes').select('*').order('created_at', { ascending: false }),
          supabase.from('courses').select('id, title'),
        ]);
        const cMap = Object.fromEntries((coursesRes.data || []).map((c) => [c.id, c.title]));
        const codes = (codesRes.data || []).map((c) => ({ ...c, course_title: cMap[c.course_id] || '' }));
        return res.status(200).json({ codes });
      }

      if (resource === 'reviews') {
        const [revRes, stuRes] = await Promise.all([
          supabase.from('student_reviews').select('*').order('created_at', { ascending: false }),
          supabase.from('users').select('id, full_name, grade, phone').eq('role', 'student'),
        ]);
        const sMap = Object.fromEntries((stuRes.data || []).map((s) => [s.id, s]));
        const reviews = (revRes.data || []).map((r) => ({
          ...r,
          student_name: sMap[r.student_id]?.full_name || 'طالب',
          student_grade: sMap[r.student_id]?.grade || '',
          student_phone: sMap[r.student_id]?.phone || '',
        }));
        return res.status(200).json({ reviews });
      }

      if (resource === 'support') {
        const { data, error } = await supabase.from('support_requests').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return res.status(200).json({ requests: data || [] });
      }

      if (resource === 'settings') {
        const [{ data, error }, { data: policy }] = await Promise.all([
          supabase.from('platform_settings').select('*').limit(1).maybeSingle(),
          supabase.from('platform_policies').select('*').limit(1).maybeSingle(),
        ]);
        if (error) throw error;
        const bg = data?.grades_config?._background || {};
        return res.status(200).json({
          settings: {
            ...(data || {}),
            teacher_image_url: data?.grades_config?._teacher_image_url || '',
            bg_color_start: bg.bg_color_start || '#0f172a',
            bg_color_mid: bg.bg_color_mid || '#1e1b4b',
            bg_color_end: bg.bg_color_end || '#083344',
            bg_symbols_enabled: bg.bg_symbols_enabled !== false,
            bg_symbols_opacity: bg.bg_symbols_opacity ?? 16,
            max_student_devices: policy?.max_student_devices ?? 2,
            device_limit_mode: policy?.device_limit_mode || 'block',
            support_chat_enabled: policy ? Boolean(policy.support_chat_enabled) : true,
            support_chat_closed_message:
              policy?.support_chat_closed_message ||
              'شات الدعم الفني مغلق حالياً من قِبل إدارة منصة الدحيح. يرجى المحاولة لاحقاً.',
          },
        });
      }

      if (resource === 'logs') {
        const { data, error } = await supabase.from('admin_activity_logs').select('*').order('created_at', { ascending: false }).limit(200);
        if (error) throw error;
        return res.status(200).json({ logs: data || [] });
      }

      if (resource === 'backup') {
        const [settings, students, securityProfiles, courses, units, lessons, attachments, subscriptions, codes, exams, questions, attempts, announcements, reviews] = await Promise.all([
          supabase.from('platform_settings').select('*'),
          supabase.from('users').select('id, role, full_name, phone, parent_phone, governorate, grade, is_active, created_at').eq('role', 'student'),
          supabase.from('student_security_profiles').select('*'),
          supabase.from('courses').select('*'),
          supabase.from('units').select('*'),
          supabase.from('lessons').select('*'),
          supabase.from('lesson_attachments').select('*'),
          supabase.from('subscriptions').select('*'),
          supabase.from('activation_codes').select('*'),
          supabase.from('exams').select('*'),
          supabase.from('exam_questions').select('*'),
          supabase.from('exam_attempts').select('*'),
          supabase.from('announcements').select('*'),
          supabase.from('student_reviews').select('*'),
        ]);

        await logAdminAction(admin.id, 'تصدير نسخة احتياطية', 'backup', null, 'تم تحميل نسخة احتياطية كاملة لقاعدة بيانات منصة الدحيح');

        return res.status(200).json({
          exported_at: new Date().toISOString(),
          platform: 'الدحيح',
          data: {
            platform_settings: settings.data || [],
            students: students.data || [],
            student_security_profiles: securityProfiles.data || [],
            courses: courses.data || [],
            units: units.data || [],
            lessons: lessons.data || [],
            lesson_attachments: attachments.data || [],
            subscriptions: subscriptions.data || [],
            activation_codes: codes.data || [],
            exams: exams.data || [],
            exam_questions: questions.data || [],
            exam_attempts: attempts.data || [],
            announcements: announcements.data || [],
            student_reviews: reviews.data || [],
          },
        });
      }

      return res.status(400).json({ error: 'مورد غير معروف' });
    }

    if (req.method === 'POST') {
      if (resource === 'announcements') {
        const title = String(req.body.title || '').trim();
        const body = String(req.body.body || '').trim();
        if (!title || !body) return res.status(400).json({ error: 'عنوان ونص الإعلان مطلوبان' });

        const { data, error } = await supabase
          .from('announcements')
          .insert({
            title,
            body,
            target_type: ['all', 'grade', 'student'].includes(req.body.target_type) ? req.body.target_type : 'all',
            target_grade: req.body.target_grade || null,
            target_student_id: req.body.target_student_id ? Number(req.body.target_student_id) : null,
            priority: ['normal', 'important', 'urgent'].includes(req.body.priority) ? req.body.priority : 'normal',
            is_active: req.body.is_active !== false,
            publish_at: req.body.publish_at || null,
            expires_at: req.body.expires_at || null,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'نشر إعلان', 'announcement', data.id, `تم نشر الإعلان: ${title}`);
        return res.status(201).json(data);
      }

      if (resource === 'subscriptions') {
        const course_id = Number(req.body.course_id);
        const student_id = req.body.student_id ? Number(req.body.student_id) : null;
        const target_grade = req.body.target_grade || null;
        if (!course_id || (!student_id && !target_grade)) {
          return res.status(400).json({ error: 'يرجى تحديد الكورس والطالب أو الصف الدراسي' });
        }

        const { data, error } = await supabase
          .from('subscriptions')
          .insert({
            course_id,
            student_id,
            target_grade,
            status: 'active',
            starts_at: req.body.starts_at || new Date().toISOString(),
            ends_at: req.body.ends_at || null,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, 'إضافة اشتراك/إتاحة كورس', 'subscription', data.id, `تمت إتاحة الكورس ${course_id}`);
        return res.status(201).json(data);
      }

      if (resource === 'codes') {
        const course_id = Number(req.body.course_id);
        const quantity = Math.min(50, Math.max(1, Number(req.body.quantity || 1)));
        if (!course_id) return res.status(400).json({ error: 'يرجى تحديد الكورس للأكواد' });

        // Format: 3 English letters (1st UPPERCASE, 2nd & 3rd lowercase) + 7 digits, NO hyphens! (e.g. Dah4829103)
        const lettersOnly = String(req.body.prefix || '').replace(/[^A-Za-z]/g, '');
        const randChar = () => String.fromCharCode(97 + crypto.randomInt(0, 26));
        const raw3 = (lettersOnly || 'Dah').slice(0, 3);
        const c1 = (raw3[0] || randChar()).toUpperCase();
        const c2 = (raw3[1] || randChar()).toLowerCase();
        const c3 = (raw3[2] || randChar()).toLowerCase();
        const formattedPrefix = `${c1}${c2}${c3}`;

        const rows = [];
        for (let i = 0; i < quantity; i++) {
          const digits7 = String(crypto.randomInt(0, 10000000)).padStart(7, '0');
          rows.push({
            code: `${formattedPrefix}${digits7}`,
            course_id,
            grade: req.body.grade || null,
            max_uses: Math.max(1, Number(req.body.max_uses || 1)),
            used_count: 0,
            duration_days: req.body.duration_days ? Number(req.body.duration_days) : null,
            is_active: true,
            expires_at: req.body.expires_at || null,
            created_at: new Date().toISOString(),
          });
        }

        const { data, error } = await supabase.from('activation_codes').insert(rows).select('*');
        if (error) throw error;
        await logAdminAction(admin.id, 'إنشاء أكواد تفعيل', 'activation_code', course_id, `تم إنشاء ${quantity} كود تفعيل للكورس رقم ${course_id}`);
        return res.status(201).json({ codes: data });
      }

      return res.status(400).json({ error: 'مورد غير معروف' });
    }

    if (req.method === 'PUT') {
      // ADMIN-ONLY: Unlock a security-locked student account & reactivate login!
      if (resource === 'unlock-account') {
        const user_id = Number(req.body.user_id);
        const unlock_reason = String(req.body.unlock_reason || '').trim();
        if (!user_id) return res.status(400).json({ error: 'معرف الطالب مطلوب' });
        if (unlock_reason.length < 3) {
          return res.status(400).json({ error: 'يرجى كتابة سبب رفع الحظر بعد التحقق من هوية الطالب' });
        }

        const { data: stu } = await supabase
          .from('users')
          .select('id, full_name, phone, role')
          .eq('id', user_id)
          .eq('role', 'student')
          .maybeSingle();

        if (!stu) return res.status(404).json({ error: 'حساب الطالب غير موجود' });

        const { data: sec } = await supabase
          .from('student_security_profiles')
          .select('*')
          .eq('user_id', user_id)
          .maybeSingle();

        if (!sec) return res.status(404).json({ error: 'ملف الأمان لهذا الطالب غير موجود' });

        const nowIso = new Date().toISOString();
        await Promise.all([
          supabase
            .from('student_security_profiles')
            .update({
              security_locked: false,
              failed_otp_count: 0,
              unlocked_at: nowIso,
              unlock_reason,
              updated_at: nowIso,
            })
            .eq('user_id', user_id),
          supabase.from('users').update({ is_active: true }).eq('id', user_id),
          supabase
            .from('verification_codes')
            .update({ status: 'revoked', reset_grant_hash: null })
            .eq('user_id', user_id)
            .in('status', ['active', 'verified']),
        ]);

        await logSecurityEvent({
          userId: user_id,
          phone: stu.phone,
          email: sec.email,
          eventType: 'account_unlocked',
          details: `تم رفع الحظر وإعادة تفعيل الحساب بواسطة الإدارة — السبب: ${unlock_reason}`,
        });

        await logAdminAction(
          admin.id,
          'رفع الحظر الأمني عن طالب',
          'security_lock',
          user_id,
          `تم فك الحظر عن ${stu.full_name} (${stu.phone}) — السبب: ${unlock_reason}`
        );

        return res.status(200).json({
          ok: true,
          message: `تم رفع الحظر الأمني وإعادة تفعيل حساب الطالب ${stu.full_name} بنجاح.`,
        });
      }

      if (resource === 'settings') {
        const { data: existing } = await supabase.from('platform_settings').select('id, grades_config').limit(1).maybeSingle();
        const updates = { updated_at: new Date().toISOString() };
        const allowed = [
          'platform_name', 'platform_subtitle', 'teacher_name', 'teacher_bio',
          'logo_url', 'hero_image_url', 'primary_color', 'accent_color',
          'contact_phone', 'whatsapp_number', 'contact_email', 'address',
          'facebook_url', 'youtube_url', 'telegram_url', 'instagram_url',
          'registration_enabled', 'exam_show_answers_default', 'notifications_enabled', 'grades_config',
        ];
        for (const f of allowed) {
          if (req.body[f] !== undefined) updates[f] = req.body[f];
        }

        // Preserve & merge platform gradient background & teacher portrait inside grades_config
        const hasBgFields =
          req.body.bg_color_start !== undefined ||
          req.body.bg_color_mid !== undefined ||
          req.body.bg_color_end !== undefined ||
          req.body.bg_symbols_enabled !== undefined ||
          req.body.bg_symbols_opacity !== undefined;
        const hasTeacherImg = req.body.teacher_image_url !== undefined;

        const baseGradesCfg =
          updates.grades_config && typeof updates.grades_config === 'object'
            ? { ...updates.grades_config }
            : existing?.grades_config && typeof existing.grades_config === 'object'
            ? { ...existing.grades_config }
            : {};

        if (hasBgFields || hasTeacherImg) {
          if (hasBgFields) {
            const prevBg = baseGradesCfg._background || {};
            baseGradesCfg._background = {
              bg_color_start: req.body.bg_color_start ?? prevBg.bg_color_start ?? '#0f172a',
              bg_color_mid: req.body.bg_color_mid ?? prevBg.bg_color_mid ?? '#1e1b4b',
              bg_color_end: req.body.bg_color_end ?? prevBg.bg_color_end ?? '#083344',
              bg_symbols_enabled:
                req.body.bg_symbols_enabled !== undefined
                  ? Boolean(req.body.bg_symbols_enabled)
                  : prevBg.bg_symbols_enabled !== false,
              bg_symbols_opacity:
                req.body.bg_symbols_opacity !== undefined
                  ? Math.min(40, Math.max(4, Number(req.body.bg_symbols_opacity) || 16))
                  : prevBg.bg_symbols_opacity ?? 16,
            };
          }
          if (hasTeacherImg) {
            baseGradesCfg._teacher_image_url = String(req.body.teacher_image_url || '').trim();
          }
          updates.grades_config = baseGradesCfg;
        } else if (updates.grades_config) {
          if (existing?.grades_config?._background) updates.grades_config._background = existing.grades_config._background;
          if (existing?.grades_config?._teacher_image_url) updates.grades_config._teacher_image_url = existing.grades_config._teacher_image_url;
        }

        let result;
        if (existing) {
          const { data, error } = await supabase.from('platform_settings').update(updates).eq('id', existing.id).select('*').single();
          if (error) throw error;
          result = data;
        } else {
          const { data, error } = await supabase.from('platform_settings').insert({ platform_name: 'الدحيح', ...updates }).select('*').single();
          if (error) throw error;
          result = data;
        }

        // Update platform_policies (max_student_devices, device_limit_mode, support_chat_enabled)
        const polUpdates = {};
        if (req.body.max_student_devices !== undefined) {
          polUpdates.max_student_devices = Math.min(20, Math.max(1, Number(req.body.max_student_devices) || 2));
        }
        if (req.body.device_limit_mode !== undefined && ['block', 'evict_oldest'].includes(req.body.device_limit_mode)) {
          polUpdates.device_limit_mode = req.body.device_limit_mode;
        }
        if (req.body.support_chat_enabled !== undefined) {
          polUpdates.support_chat_enabled = Boolean(req.body.support_chat_enabled);
        }
        if (req.body.support_chat_closed_message !== undefined) {
          polUpdates.support_chat_closed_message = String(req.body.support_chat_closed_message || '').trim();
        }

        let policyRow = null;
        if (Object.keys(polUpdates).length > 0) {
          polUpdates.updated_at = new Date().toISOString();
          const { data: existingPol } = await supabase.from('platform_policies').select('id').limit(1).maybeSingle();
          if (existingPol) {
            const { data: pData } = await supabase.from('platform_policies').update(polUpdates).eq('id', existingPol.id).select('*').single();
            policyRow = pData;
          } else {
            const { data: pData } = await supabase.from('platform_policies').insert({ max_student_devices: 2, device_limit_mode: 'block', support_chat_enabled: true, ...polUpdates }).select('*').single();
            policyRow = pData;
          }
        }

        await logAdminAction(admin.id, 'تعديل إعدادات المنصة', 'settings', result.id, 'تم تحديث إعدادات وهوية وأجهزة وشات منصة الدحيح');
        return res.status(200).json({ settings: { ...result, ...(policyRow || {}) } });
      }

      const id = Number(req.body.id);
      if (!id) return res.status(400).json({ error: 'معرف السجل مطلوب' });

      if (resource === 'announcements') {
        const updates = {};
        for (const f of ['title', 'body', 'target_type', 'target_grade', 'target_student_id', 'priority', 'is_active', 'publish_at', 'expires_at']) {
          if (req.body[f] !== undefined) updates[f] = req.body[f] === '' ? null : req.body[f];
        }
        const { data, error } = await supabase.from('announcements').update(updates).eq('id', id).select('*').single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تعديل إعلان', 'announcement', id, `تم تحديث الإعلان: ${data.title}`);
        return res.status(200).json(data);
      }

      if (resource === 'subscriptions') {
        const updates = {};
        for (const f of ['status', 'starts_at', 'ends_at']) {
          if (req.body[f] !== undefined) updates[f] = req.body[f] === '' ? null : req.body[f];
        }
        const { data, error } = await supabase.from('subscriptions').update(updates).eq('id', id).select('*').single();
        if (error) throw error;
        await logAdminAction(admin.id, 'تعديل اشتراك', 'subscription', id, `تم تحديث حالة الاشتراك رقم ${id}`);
        return res.status(200).json(data);
      }

      if (resource === 'codes') {
        const { data, error } = await supabase
          .from('activation_codes')
          .update({ is_active: Boolean(req.body.is_active) })
          .eq('id', id)
          .select('*')
          .single();
        if (error) throw error;
        return res.status(200).json(data);
      }

      if (resource === 'reviews') {
        const { data, error } = await supabase
          .from('student_reviews')
          .update({ is_approved: Boolean(req.body.is_approved) })
          .eq('id', id)
          .select('*')
          .single();
        if (error) throw error;
        await logAdminAction(admin.id, req.body.is_approved ? 'اعتماد تقييم طالب' : 'إخفاء تقييم طالب', 'review', id, `تم تحديث حالة التقييم رقم ${id}`);
        return res.status(200).json(data);
      }

      if (resource === 'support') {
        const updates = {};
        if (req.body.status) updates.status = req.body.status;
        if (req.body.admin_reply !== undefined) updates.admin_reply = req.body.admin_reply;
        const { data, error } = await supabase.from('support_requests').update(updates).eq('id', id).select('*').single();
        if (error) throw error;
        await logAdminAction(admin.id, 'معالجة طلب دعم', 'support', id, `تم تحديث الطلب رقم ${id}`);
        return res.status(200).json(data);
      }

      return res.status(400).json({ error: 'مورد غير معروف' });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.body?.id || req.query.id);
      if (!id) return res.status(400).json({ error: 'معرف السجل مطلوب' });

      const tableMap = {
        announcements: 'announcements',
        subscriptions: 'subscriptions',
        codes: 'activation_codes',
        reviews: 'student_reviews',
        support: 'support_requests',
      };
      const table = tableMap[resource];
      if (!table) return res.status(400).json({ error: 'مورد غير معروف' });

      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
      await logAdminAction(admin.id, `حذف سجل (${resource})`, resource, id, `تم حذف السجل رقم ${id}`);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Admin Manage API error:', err);
    return res.status(500).json({ error: err.message || 'خطأ في الخادم' });
  }
}
