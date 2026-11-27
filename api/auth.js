import supabase from './db-client.js';
import {
  setCors,
  hashPassword,
  verifyPassword,
  generateToken,
  hashToken,
  verifyTokenHash,
  generateSixDigitOtp,
  hashOtpCode,
  verifyOtpCode,
  normalizePhone,
  isValidEgyptianPhone,
  normalizeEmail,
  isValidEmail,
  maskEmail,
  checkPasswordStrength,
  sanitizeUser,
  getUserSecurityProfile,
  logSecurityEvent,
  sendEmailOtp,
  createSession,
  getAuthUser,
  requireAuth,
  logAdminAction,
  VALID_GRADES,
} from './_security.js';

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OTP_COOLDOWN_SEC = 60; // 60 seconds between OTP sends
const MAX_OTP_ATTEMPTS = 3;

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    // GET /api/auth?action=me
    if (req.method === 'GET') {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'غير مصرح' });
      const { _sessionId, ...safeUser } = user;
      return res.status(200).json({ user: safeUser });
    }

    // POST /api/auth
    if (req.method === 'POST') {
      const { action } = req.body || {};

      // =================== 1. UNIFIED LOGIN ===================
      if (action === 'login') {
        const phone = normalizePhone(req.body.phone);
        const password = String(req.body.password || '');

        if (!phone || !password) {
          return res.status(400).json({ error: 'يرجى إدخال رقم الهاتف وكلمة المرور' });
        }
        if (!isValidEgyptianPhone(phone)) {
          return res.status(400).json({ error: 'صيغة رقم الهاتف المصري غير صحيحة (مثال: 010xxxxxxxx)' });
        }

        const { data: user, error } = await supabase
          .from('users')
          .select('*')
          .eq('phone', phone)
          .maybeSingle();

        if (error) throw error;
        if (!user || !verifyPassword(password, user.password_hash)) {
          return res.status(401).json({ error: 'رقم الهاتف أو كلمة المرور غير صحيحة' });
        }

        // Check security lock BEFORE allowing login!
        let email = null;
        let email_verified = false;
        if (user.role === 'student') {
          const sec = await getUserSecurityProfile(user.id);
          if (sec?.security_locked) {
            return res.status(423).json({
              locked: true,
              error:
                'حسابك في حالة حظر أمني مؤقت بسبب إدخال كود التحقق بشكل خاطئ 3 مرات متتالية. تم تعليق تسجيل الدخول لحين مراجعة إدارة منصة الدحيح ورفع الحظر.',
            });
          }
          email = sec?.email || null;
          email_verified = Boolean(sec?.email_verified);
        }

        if (!user.is_active) {
          return res.status(403).json({ error: 'تم إيقاف هذا الحساب مؤقتاً. يرجى التواصل مع إدارة منصة الدحيح.' });
        }

        // Enforce max concurrent student devices policy from platform_policies
        if (user.role === 'student') {
          const { data: policy } = await supabase
            .from('platform_policies')
            .select('max_student_devices, device_limit_mode')
            .limit(1)
            .maybeSingle();

          const maxDevices = Math.max(1, Number(policy?.max_student_devices || 2));
          const mode = policy?.device_limit_mode || 'block';
          const nowIso = new Date().toISOString();

          // Purge expired sessions first
          await supabase.from('sessions').delete().eq('user_id', user.id).lte('expires_at', nowIso);

          const { data: activeSessions } = await supabase
            .from('sessions')
            .select('id, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: true });

          if ((activeSessions || []).length >= maxDevices) {
            if (mode === 'evict_oldest') {
              const toRemoveCount = activeSessions.length - maxDevices + 1;
              const idsToDelete = activeSessions.slice(0, toRemoveCount).map((s) => s.id);
              await supabase.from('sessions').delete().in('id', idsToDelete);
            } else {
              return res.status(403).json({
                error: `تم الوصول للحد الأقصى المسموح به لعدد الأجهزة (${maxDevices} ${maxDevices === 1 ? 'جهاز واحد' : 'أجهزة'}). يرجى تسجيل الخروج من جهاز آخر أولاً أو التواصل مع إدارة منصة الدحيح.`,
              });
            }
          }
        }

        await supabase
          .from('users')
          .update({ last_login_at: new Date().toISOString() })
          .eq('id', user.id);

        const session = await createSession(user, req.headers['user-agent']);
        const safeUser = { ...sanitizeUser(user), email, email_verified };
        const redirectTo = safeUser.role === 'admin' ? '/admin' : '/student';

        return res.status(200).json({
          token: session.token,
          expires_at: session.expires_at,
          user: safeUser,
          redirectTo,
        });
      }

      // =================== 2A. REGISTRATION STEP 1: SEND EMAIL VERIFICATION OTP ===================
      if (action === 'send-register-otp') {
        const { data: settings } = await supabase
          .from('platform_settings')
          .select('registration_enabled')
          .limit(1)
          .maybeSingle();

        if (settings && settings.registration_enabled === false) {
          return res.status(403).json({ error: 'التسجيل الجديد مغلق حالياً من قِبل الإدارة.' });
        }

        const full_name = String(req.body.full_name || '').trim();
        const phone = normalizePhone(req.body.phone);
        const parent_phone = normalizePhone(req.body.parent_phone);
        const email = normalizeEmail(req.body.email);
        const governorate = String(req.body.governorate || '').trim();
        const grade = String(req.body.grade || '').trim();
        const password = String(req.body.password || '');
        const confirm_password = String(req.body.confirm_password || '');

        if (full_name.length < 4) {
          return res.status(400).json({ error: 'يرجى إدخال الاسم الكامل بشكل صحيح (4 أحرف على الأقل)' });
        }
        if (!isValidEgyptianPhone(phone)) {
          return res.status(400).json({ error: 'رقم هاتف الطالب غير صحيح (11 رقماً مصرياً)' });
        }
        if (!isValidEgyptianPhone(parent_phone)) {
          return res.status(400).json({ error: 'رقم هاتف ولي الأمر غير صحيح (11 رقماً مصرياً)' });
        }
        if (phone === parent_phone) {
          return res.status(400).json({ error: 'يجب أن يكون رقم ولي الأمر مختلفاً عن رقم هاتف الطالب' });
        }
        if (!isValidEmail(email)) {
          return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح (مثال: student@gmail.com)' });
        }
        if (!governorate) {
          return res.status(400).json({ error: 'يرجى اختيار المحافظة' });
        }
        if (!VALID_GRADES.includes(grade)) {
          return res.status(400).json({ error: 'يرجى اختيار الصف الدراسي (الأول أو الثاني أو الثالث الثانوي)' });
        }
        const pwCheck = checkPasswordStrength(password);
        if (!pwCheck.valid) {
          return res.status(400).json({ error: pwCheck.error });
        }
        if (password !== confirm_password) {
          return res.status(400).json({ error: 'كلمة المرور وتأكيد كلمة المرور غير متطابقتين' });
        }

        // Check phone uniqueness
        const { data: existingPhone } = await supabase
          .from('users')
          .select('id')
          .eq('phone', phone)
          .maybeSingle();
        if (existingPhone) {
          return res.status(409).json({ error: 'رقم الهاتف مسجل بالفعل في المنصة' });
        }

        // Check email uniqueness
        const { data: existingEmail } = await supabase
          .from('student_security_profiles')
          .select('id')
          .eq('email', email)
          .maybeSingle();
        if (existingEmail) {
          return res.status(409).json({ error: 'البريد الإلكتروني مستخدم بالفعل لحساب آخر' });
        }

        // Cooldown check (60s per email/phone)
        const { data: recentOtp } = await supabase
          .from('verification_codes')
          .select('id, created_at')
          .eq('purpose', 'email_verify')
          .eq('email', email)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (recentOtp) {
          const elapsedSec = Math.floor((Date.now() - new Date(recentOtp.created_at).getTime()) / 1000);
          if (elapsedSec < OTP_COOLDOWN_SEC) {
            return res.status(429).json({
              error: `يرجى الانتظار ${OTP_COOLDOWN_SEC - elapsedSec} ثانية قبل طلب كود تحقق جديد.`,
              retry_after: OTP_COOLDOWN_SEC - elapsedSec,
            });
          }
        }

        // Revoke previous active email_verify codes for this email
        await supabase
          .from('verification_codes')
          .update({ status: 'revoked' })
          .eq('purpose', 'email_verify')
          .eq('email', email)
          .eq('status', 'active');

        const otpCode = generateSixDigitOtp();
        const now = new Date();
        const expiresAt = new Date(now.getTime() + OTP_TTL_MS).toISOString();

        const { data: codeRow, error: codeErr } = await supabase
          .from('verification_codes')
          .insert({
            purpose: 'email_verify',
            user_id: null,
            email,
            phone,
            code_hash: hashOtpCode(otpCode),
            attempts: 0,
            max_attempts: MAX_OTP_ATTEMPTS,
            status: 'active',
            expires_at: expiresAt,
            created_at: now.toISOString(),
          })
          .select('id')
          .single();

        if (codeErr) throw codeErr;

        const delivery = await sendEmailOtp({ to: email, code: otpCode, purpose: 'email_verify', studentName: full_name });
        await logSecurityEvent({
          phone,
          email,
          eventType: 'otp_sent',
          details: 'إرسال كود تحقق مكون من 6 أرقام لتأكيد البريد الإلكتروني عند التسجيل',
        });

        return res.status(200).json({
          ok: true,
          verification_id: codeRow.id,
          masked_email: maskEmail(email),
          expires_in_seconds: 300,
          cooldown_seconds: OTP_COOLDOWN_SEC,
          email_mode: delivery.mode,
          ...(delivery.simulated_code ? { simulated_otp: delivery.simulated_code } : {}),
          message: 'تم إرسال كود تحقق مكون من 6 أرقام إلى بريدك الإلكتروني لتأكيد ملكيته.',
        });
      }

      // =================== 2B. REGISTRATION STEP 2: VERIFY EMAIL OTP & CREATE STUDENT ===================
      if (action === 'register') {
        const { data: settings } = await supabase
          .from('platform_settings')
          .select('registration_enabled')
          .limit(1)
          .maybeSingle();

        if (settings && settings.registration_enabled === false) {
          return res.status(403).json({ error: 'التسجيل الجديد مغلق حالياً من قِبل الإدارة.' });
        }

        const full_name = String(req.body.full_name || '').trim();
        const phone = normalizePhone(req.body.phone);
        const parent_phone = normalizePhone(req.body.parent_phone);
        const email = normalizeEmail(req.body.email);
        const governorate = String(req.body.governorate || '').trim();
        const grade = String(req.body.grade || '').trim();
        const password = String(req.body.password || '');
        const confirm_password = String(req.body.confirm_password || '');
        const verification_id = Number(req.body.verification_id);
        const otp_code = String(req.body.otp_code || '').trim();

        if (full_name.length < 4 || !isValidEgyptianPhone(phone) || !isValidEgyptianPhone(parent_phone) || phone === parent_phone) {
          return res.status(400).json({ error: 'يرجى التحقق من صحة الاسم وأرقام الهواتف المصرية' });
        }
        if (!isValidEmail(email)) {
          return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح' });
        }
        if (!governorate || !VALID_GRADES.includes(grade)) {
          return res.status(400).json({ error: 'يرجى اختيار المحافظة والصف الدراسي' });
        }
        const pwCheck = checkPasswordStrength(password);
        if (!pwCheck.valid || password !== confirm_password) {
          return res.status(400).json({ error: pwCheck.error || 'كلمة المرور وتأكيدها غير متطابقتين' });
        }
        if (!verification_id || !/^\d{6}$/.test(otp_code)) {
          return res.status(400).json({ error: 'يرجى إدخال كود التحقق المكون من 6 أرقام المرسل إلى بريدك الإلكتروني' });
        }

        // Verify email OTP
        const { data: codeRow } = await supabase
          .from('verification_codes')
          .select('*')
          .eq('id', verification_id)
          .eq('purpose', 'email_verify')
          .eq('email', email)
          .eq('phone', phone)
          .maybeSingle();

        if (!codeRow || codeRow.status !== 'active') {
          return res.status(400).json({ error: 'كود التحقق غير صالح أو تم إلغاؤه. يرجى طلب كود جديد.' });
        }
        if (new Date(codeRow.expires_at).getTime() <= Date.now()) {
          await supabase.from('verification_codes').update({ status: 'expired' }).eq('id', codeRow.id);
          return res.status(400).json({ error: 'انتهت صلاحية كود التحقق (5 دقائق). يرجى طلب كود جديد.' });
        }

        if (!verifyOtpCode(otp_code, codeRow.code_hash)) {
          const nextAttempts = Number(codeRow.attempts || 0) + 1;
          const revoked = nextAttempts >= MAX_OTP_ATTEMPTS;
          await supabase
            .from('verification_codes')
            .update({ attempts: nextAttempts, status: revoked ? 'revoked' : 'active' })
            .eq('id', codeRow.id);

          await logSecurityEvent({
            phone,
            email,
            eventType: 'otp_failed',
            details: `محاولة خاطئة (${nextAttempts}/3) للتحقق من البريد الإلكتروني عند التسجيل`,
          });

          return res.status(400).json({
            error: revoked
              ? 'تم إلغاء كود التحقق بعد 3 محاولات خاطئة. يرجى طلب كود تحقق جديد.'
              : `كود التحقق غير صحيح. تبقى لك ${MAX_OTP_ATTEMPTS - nextAttempts} محاولات.`,
          });
        }

        // Re-check phone & email uniqueness right before insert
        const [{ data: dupPhone }, { data: dupEmail }] = await Promise.all([
          supabase.from('users').select('id').eq('phone', phone).maybeSingle(),
          supabase.from('student_security_profiles').select('id').eq('email', email).maybeSingle(),
        ]);
        if (dupPhone) return res.status(409).json({ error: 'رقم الهاتف مسجل بالفعل في المنصة' });
        if (dupEmail) return res.status(409).json({ error: 'البريد الإلكتروني مسجل بالفعل لحساب آخر' });

        // Consume OTP (single-use!)
        await supabase.from('verification_codes').update({ status: 'consumed' }).eq('id', codeRow.id);

        const nowIso = new Date().toISOString();
        // Security: role is ALWAYS enforced as 'student' on the server
        const { data: created, error: insErr } = await supabase
          .from('users')
          .insert({
            role: 'student',
            full_name,
            phone,
            parent_phone,
            governorate,
            grade,
            password_hash: hashPassword(password),
            is_active: true,
            last_login_at: nowIso,
            created_at: nowIso,
          })
          .select('*')
          .single();

        if (insErr) throw insErr;

        // Create verified security profile with registered email
        const { error: secErr } = await supabase.from('student_security_profiles').insert({
          user_id: created.id,
          email,
          email_verified: true,
          security_locked: false,
          failed_otp_count: 0,
          updated_at: nowIso,
        });
        if (secErr) throw secErr;

        await logSecurityEvent({
          userId: created.id,
          phone,
          email,
          eventType: 'email_verified',
          details: 'تم التحقق من ملكية البريد الإلكتروني وإنشاء حساب الطالب بنجاح',
        });

        const session = await createSession(created, req.headers['user-agent']);
        return res.status(201).json({
          token: session.token,
          expires_at: session.expires_at,
          user: { ...sanitizeUser(created), email, email_verified: true },
          redirectTo: '/student',
        });
      }

      // =================== 3A. FORGOT PASSWORD STEP 1: REQUEST 6-DIGIT EMAIL OTP ===================
      if (action === 'forgot-request-otp') {
        const phone = normalizePhone(req.body.phone);
        if (!isValidEgyptianPhone(phone)) {
          return res.status(400).json({ error: 'يرجى إدخال رقم هاتف مصري صحيح (11 رقماً)' });
        }

        const { data: user } = await supabase
          .from('users')
          .select('id, role, full_name, phone, is_active')
          .eq('phone', phone)
          .maybeSingle();

        if (!user || user.role !== 'student') {
          return res.status(404).json({ error: 'لم يتم العثور على حساب طالب مسجل بهذا الرقم' });
        }

        const sec = await getUserSecurityProfile(user.id);

        // STRICT SECURITY: Locked account CANNOT request new OTP or bypass lock!
        if (sec?.security_locked) {
          await logSecurityEvent({
            userId: user.id,
            phone: user.phone,
            email: sec.email,
            eventType: 'otp_failed',
            details: 'محاولة طلب كود استعادة جديد لحساب محظور أمنياً (تم الرفض)',
          });
          return res.status(423).json({
            locked: true,
            error:
              'هذا الحساب محظور أمنياً مؤقتاً بسبب محاولات تحقق خاطئة سابقة. لا يمكن إرسال كود جديد لحين مراجعة الإدارة ورفع الحظر.',
          });
        }

        if (!user.is_active) {
          return res.status(403).json({ error: 'هذا الحساب موقوف حالياً. يرجى التواصل مع إدارة منصة الدحيح.' });
        }

        if (!sec?.email) {
          return res.status(400).json({
            error: 'لا يوجد بريد إلكتروني مرتبط بهذا الحساب. يرجى التواصل مع إدارة منصة الدحيح لإضافة بريدك الإلكتروني.',
          });
        }

        // Rate-limiting: 60s cooldown + max 5 requests per hour
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
        const { data: recentCodes } = await supabase
          .from('verification_codes')
          .select('id, created_at')
          .eq('purpose', 'password_reset')
          .eq('user_id', user.id)
          .gte('created_at', oneHourAgo)
          .order('created_at', { ascending: false });

        if (recentCodes && recentCodes.length > 0) {
          const lastElapsedSec = Math.floor((Date.now() - new Date(recentCodes[0].created_at).getTime()) / 1000);
          if (lastElapsedSec < OTP_COOLDOWN_SEC) {
            return res.status(429).json({
              error: `يرجى الانتظار ${OTP_COOLDOWN_SEC - lastElapsedSec} ثانية قبل طلب كود جديد.`,
              retry_after: OTP_COOLDOWN_SEC - lastElapsedSec,
            });
          }
          if (recentCodes.length >= 5) {
            return res.status(429).json({
              error: 'تم تجاوز الحد الأقصى لطلبات إرسال الأكواد خلال الساعة. يرجى المحاولة لاحقاً.',
            });
          }
        }

        // Revoke any previous active/verified reset codes for this user
        await supabase
          .from('verification_codes')
          .update({ status: 'revoked', reset_grant_hash: null })
          .eq('purpose', 'password_reset')
          .eq('user_id', user.id)
          .in('status', ['active', 'verified']);

        const otpCode = generateSixDigitOtp();
        const now = new Date();
        const expiresAt = new Date(now.getTime() + OTP_TTL_MS).toISOString();

        const { data: codeRow, error: codeErr } = await supabase
          .from('verification_codes')
          .insert({
            purpose: 'password_reset',
            user_id: user.id,
            email: sec.email,
            phone: user.phone,
            code_hash: hashOtpCode(otpCode),
            attempts: 0,
            max_attempts: MAX_OTP_ATTEMPTS,
            status: 'active',
            expires_at: expiresAt,
            created_at: now.toISOString(),
          })
          .select('id')
          .single();

        if (codeErr) throw codeErr;

        const delivery = await sendEmailOtp({
          to: sec.email,
          code: otpCode,
          purpose: 'password_reset',
          studentName: user.full_name,
        });

        await logSecurityEvent({
          userId: user.id,
          phone: user.phone,
          email: sec.email,
          eventType: 'otp_sent',
          details: `إرسال كود استعادة كلمة مرور (6 أرقام، صالح 5 دقائق) إلى ${maskEmail(sec.email)}`,
        });

        return res.status(200).json({
          ok: true,
          request_id: codeRow.id,
          masked_email: maskEmail(sec.email),
          expires_in_seconds: 300,
          cooldown_seconds: OTP_COOLDOWN_SEC,
          email_mode: delivery.mode,
          ...(delivery.simulated_code ? { simulated_otp: delivery.simulated_code } : {}),
          message: `تم إرسال كود تحقق مكون من 6 أرقام إلى البريد الإلكتروني المسجل (${maskEmail(sec.email)}).`,
        });
      }

      // =================== 3B. FORGOT PASSWORD STEP 2: VERIFY 6-DIGIT OTP (3-STRIKE LOCKOUT) ===================
      if (action === 'forgot-verify-otp') {
        const request_id = Number(req.body.request_id);
        const phone = normalizePhone(req.body.phone);
        const code = String(req.body.code || '').trim();

        if (!request_id || !isValidEgyptianPhone(phone)) {
          return res.status(400).json({ error: 'بيانات طلب الاستعادة غير مكتملة' });
        }
        if (!/^\d{6}$/.test(code)) {
          return res.status(400).json({ error: 'يجب إدخال كود تحقق مكون من 6 أرقام فقط' });
        }

        const { data: user } = await supabase
          .from('users')
          .select('id, role, full_name, phone, is_active')
          .eq('phone', phone)
          .maybeSingle();

        if (!user || user.role !== 'student') {
          return res.status(404).json({ error: 'الحساب غير موجود' });
        }

        const sec = await getUserSecurityProfile(user.id);
        if (sec?.security_locked) {
          return res.status(423).json({
            locked: true,
            error: 'الحساب محظور أمنياً مؤقتاً لحين مراجعة الإدارة ورفع الحظر.',
          });
        }

        const { data: codeRow } = await supabase
          .from('verification_codes')
          .select('*')
          .eq('id', request_id)
          .eq('user_id', user.id)
          .eq('purpose', 'password_reset')
          .maybeSingle();

        if (!codeRow || codeRow.status !== 'active') {
          return res.status(400).json({ error: 'كود التحقق غير صالح أو تم استخدامه أو إلغاؤه مسبقاً.' });
        }

        if (new Date(codeRow.expires_at).getTime() <= Date.now()) {
          await supabase.from('verification_codes').update({ status: 'expired' }).eq('id', codeRow.id);
          return res.status(400).json({ error: 'انتهت صلاحية كود التحقق (5 دقائق). يرجى طلب كود جديد.' });
        }

        // Verify 6-digit OTP against salted SHA-256 hash
        if (!verifyOtpCode(code, codeRow.code_hash)) {
          const newAttempts = Number(codeRow.attempts || 0) + 1;
          const totalFailed = Number(sec?.failed_otp_count || 0) + 1;
          const nowIso = new Date().toISOString();

          await logSecurityEvent({
            userId: user.id,
            phone: user.phone,
            email: sec?.email,
            eventType: 'otp_failed',
            details: `إدخال كود تحقق خاطئ لاستعادة كلمة المرور (المحاولة ${Math.max(newAttempts, totalFailed)} من ${MAX_OTP_ATTEMPTS})`,
          });

          if (newAttempts >= MAX_OTP_ATTEMPTS || totalFailed >= MAX_OTP_ATTEMPTS) {
            // 3 CONSECUTIVE FAILED ATTEMPTS => REVOKE OTP + LOCK ACCOUNT + SUSPEND LOGIN + KILL SESSIONS!
            const lockReason = 'إدخال كود التحقق لاستعادة كلمة المرور بشكل خاطئ 3 مرات متتالية';

            await Promise.all([
              supabase.from('verification_codes').update({ attempts: newAttempts, status: 'revoked' }).eq('id', codeRow.id),
              supabase
                .from('student_security_profiles')
                .update({
                  security_locked: true,
                  lock_reason: lockReason,
                  failed_otp_count: totalFailed,
                  locked_at: nowIso,
                  updated_at: nowIso,
                })
                .eq('user_id', user.id),
              supabase.from('users').update({ is_active: false }).eq('id', user.id),
              supabase.from('sessions').delete().eq('user_id', user.id),
            ]);

            await logSecurityEvent({
              userId: user.id,
              phone: user.phone,
              email: sec?.email,
              eventType: 'account_locked',
              details: `${lockReason} — تم تعليق تسجيل الدخول وإبطال الجلسات لحين مراجعة الإدارة`,
            });

            await logAdminAction(
              null,
              'حظر أمني تلقائي لحساب طالب',
              'security_lock',
              user.id,
              `تم حظر حساب الطالب ${user.full_name} (${user.phone}) بعد 3 محاولات تحقق خاطئة متتالية`
            );

            return res.status(423).json({
              locked: true,
              attempts_remaining: 0,
              error:
                'تم إلغاء كود التحقق وحظر الحساب أمنياً مؤقتاً بعد 3 محاولات خاطئة متتالية، وتم تعليق تسجيل الدخول لحين مراجعة إدارة منصة الدحيح.',
            });
          }

          await Promise.all([
            supabase.from('verification_codes').update({ attempts: newAttempts }).eq('id', codeRow.id),
            supabase
              .from('student_security_profiles')
              .update({ failed_otp_count: totalFailed, updated_at: nowIso })
              .eq('user_id', user.id),
          ]);

          const remaining = Math.max(0, MAX_OTP_ATTEMPTS - Math.max(newAttempts, totalFailed));
          return res.status(400).json({
            attempts_remaining: remaining,
            error: `كود التحقق غير صحيح. تبقى لك ${remaining} ${remaining === 1 ? 'محاولة واحدة' : 'محاولتان'} قبل حظر الحساب أمنياً.`,
          });
        }

        // OTP IS CORRECT! Issue single-use reset grant token & mark OTP 'verified' (cannot be reused!)
        const rawGrantToken = generateToken();
        const grantHash = hashToken(rawGrantToken);

        await Promise.all([
          supabase
            .from('verification_codes')
            .update({ status: 'verified', reset_grant_hash: grantHash })
            .eq('id', codeRow.id),
          supabase
            .from('student_security_profiles')
            .update({ failed_otp_count: 0, updated_at: new Date().toISOString() })
            .eq('user_id', user.id),
        ]);

        await logSecurityEvent({
          userId: user.id,
          phone: user.phone,
          email: sec?.email,
          eventType: 'otp_verified',
          details: 'تم التحقق من كود الاستعادة بنجاح والسماح بتعيين كلمة مرور جديدة',
        });

        return res.status(200).json({
          ok: true,
          verified: true,
          reset_token: rawGrantToken,
          message: 'تم التحقق من الكود بنجاح. يمكنك الآن تعيين كلمة المرور الجديدة.',
        });
      }

      // =================== 3C. FORGOT PASSWORD STEP 3: COMPLETE PASSWORD RESET ===================
      if (action === 'forgot-complete-reset') {
        const request_id = Number(req.body.request_id);
        const phone = normalizePhone(req.body.phone);
        const reset_token = String(req.body.reset_token || '').trim();
        const new_password = String(req.body.new_password || '');
        const confirm_password = String(req.body.confirm_password || '');

        if (!request_id || !isValidEgyptianPhone(phone) || !reset_token) {
          return res.status(403).json({ error: 'لا يمكن تغيير كلمة المرور قبل إتمام التحقق من كود البريد الإلكتروني.' });
        }

        const pwCheck = checkPasswordStrength(new_password);
        if (!pwCheck.valid) {
          return res.status(400).json({ error: pwCheck.error });
        }
        if (new_password !== confirm_password) {
          return res.status(400).json({ error: 'كلمة المرور الجديدة وتأكيدها غير متطابقتين' });
        }

        const { data: user } = await supabase
          .from('users')
          .select('id, role, phone, is_active')
          .eq('phone', phone)
          .maybeSingle();

        if (!user || user.role !== 'student') {
          return res.status(404).json({ error: 'الحساب غير موجود' });
        }

        const sec = await getUserSecurityProfile(user.id);
        if (sec?.security_locked || !user.is_active) {
          return res.status(423).json({ error: 'الحساب محظور أمنياً أو موقوف لحين مراجعة الإدارة.' });
        }

        const { data: codeRow } = await supabase
          .from('verification_codes')
          .select('*')
          .eq('id', request_id)
          .eq('user_id', user.id)
          .eq('purpose', 'password_reset')
          .eq('status', 'verified')
          .maybeSingle();

        if (!codeRow || !verifyTokenHash(reset_token, codeRow.reset_grant_hash)) {
          return res.status(403).json({ error: 'رمز التفويض غير صالح أو تم استخدامه مسبقاً. يرجى إعادة التحقق.' });
        }

        // Max 10 minutes window from OTP creation to complete reset
        if (Date.now() - new Date(codeRow.created_at).getTime() > 10 * 60 * 1000) {
          await supabase.from('verification_codes').update({ status: 'expired', reset_grant_hash: null }).eq('id', codeRow.id);
          return res.status(400).json({ error: 'انتهت مهلة تغيير كلمة المرور. يرجى طلب كود تحقق جديد.' });
        }

        // Hash new password, consume grant token, and invalidate ALL old login sessions!
        await Promise.all([
          supabase.from('users').update({ password_hash: hashPassword(new_password) }).eq('id', user.id),
          supabase.from('verification_codes').update({ status: 'consumed', reset_grant_hash: null }).eq('id', codeRow.id),
          supabase.from('sessions').delete().eq('user_id', user.id),
        ]);

        await logSecurityEvent({
          userId: user.id,
          phone: user.phone,
          email: sec?.email,
          eventType: 'password_reset_success',
          details: 'تم تغيير كلمة المرور بنجاح عبر استعادة البريد الإلكتروني وإبطال كافة الجلسات السابقة',
        });

        return res.status(200).json({
          ok: true,
          message: 'تم تغيير كلمة المرور بنجاح وإبطال جميع جلسات الدخول القديمة. يمكنك تسجيل الدخول الآن بكلمة المرور الجديدة.',
        });
      }

      if (action === 'logout') {
        const user = await getAuthUser(req);
        if (user && user._sessionId) {
          await supabase.from('sessions').delete().eq('id', user._sessionId);
        }
        return res.status(200).json({ ok: true });
      }

      return res.status(400).json({ error: 'إجراء غير معروف' });
    }

    // PUT /api/auth
    if (req.method === 'PUT') {
      const authUser = await requireAuth(req, res);
      if (!authUser) return;

      const { action } = req.body || {};

      // Change password (allowed for BOTH student and admin, requires current password!)
      if (action === 'change-password') {
        const current_password = String(req.body.current_password || '');
        const new_password = String(req.body.new_password || '');
        const confirm_password = String(req.body.confirm_password || '');

        if (!current_password) {
          return res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية' });
        }
        const pwCheck = checkPasswordStrength(new_password);
        if (!pwCheck.valid) {
          return res.status(400).json({ error: pwCheck.error });
        }
        if (new_password !== confirm_password) {
          return res.status(400).json({ error: 'كلمة المرور الجديدة وتأكيدها غير متطابقين' });
        }

        const { data: fullUser } = await supabase
          .from('users')
          .select('id, password_hash, role, phone')
          .eq('id', authUser.id)
          .single();

        if (!fullUser || !verifyPassword(current_password, fullUser.password_hash)) {
          return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' });
        }

        const { error: updErr } = await supabase
          .from('users')
          .update({ password_hash: hashPassword(new_password) })
          .eq('id', authUser.id);

        if (updErr) throw updErr;

        // Invalidate other sessions for security (keep current session active)
        await supabase
          .from('sessions')
          .delete()
          .eq('user_id', authUser.id)
          .neq('id', authUser._sessionId);

        if (authUser.role === 'admin') {
          await logAdminAction(authUser.id, 'تغيير كلمة مرور الإدارة', 'admin_account', authUser.id, 'تم تحديث كلمة مرور حساب الإدارة الرئيسي');
        } else {
          await logSecurityEvent({
            userId: authUser.id,
            phone: fullUser.phone,
            email: authUser.email,
            eventType: 'password_reset_success',
            details: 'قام الطالب بتغيير كلمة المرور من داخل حسابه باستخدام كلمة المرور الحالية',
          });
        }

        return res.status(200).json({ ok: true, message: 'تم تحديث كلمة المرور بنجاح' });
      }

      // STRICT SERVER-SIDE ENFORCEMENT: Students CANNOT edit ANY personal data!
      if (action === 'update-profile') {
        if (authUser.role !== 'admin') {
          await logSecurityEvent({
            userId: authUser.id,
            phone: authUser.phone,
            email: authUser.email,
            eventType: 'profile_edit_blocked',
            details: 'محاولة غير مصرح بها لتعديل البيانات الشخصية من حساب طالب (تم الحظر من الخادم)',
          });
          return res.status(403).json({
            error: 'غير مسموح للطلاب بتعديل البيانات الشخصية. يمكنك تغيير كلمة المرور فقط، ولتعديل أي بيانات يرجى التواصل مع إدارة منصة الدحيح.',
          });
        }

        const updates = {};
        if (req.body.full_name !== undefined) {
          const name = String(req.body.full_name).trim();
          if (name.length < 3) return res.status(400).json({ error: 'الاسم قصير جداً' });
          updates.full_name = name;
        }
        if (req.body.phone !== undefined) {
          const ph = normalizePhone(req.body.phone);
          if (!isValidEgyptianPhone(ph)) return res.status(400).json({ error: 'رقم الهاتف المصري غير صحيح' });
          const { data: dup } = await supabase
            .from('users')
            .select('id')
            .eq('phone', ph)
            .neq('id', authUser.id)
            .maybeSingle();
          if (dup) return res.status(409).json({ error: 'رقم الهاتف مستخدم في حساب آخر' });
          updates.phone = ph;
        }

        if (Object.keys(updates).length === 0) {
          return res.status(400).json({ error: 'لا توجد بيانات لتحديثها' });
        }

        const { data: updated, error } = await supabase
          .from('users')
          .update(updates)
          .eq('id', authUser.id)
          .select('*')
          .single();

        if (error) throw error;
        await logAdminAction(authUser.id, 'تحديث بيانات حساب الإدارة', 'admin_account', authUser.id, 'تم تعديل بيانات المدير الرئيسي');
        return res.status(200).json({ user: sanitizeUser(updated), message: 'تم حفظ التغييرات بنجاح' });
      }

      return res.status(400).json({ error: 'إجراء غير معروف' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Auth API error:', err);
    return res.status(500).json({ error: err.message || 'حدث خطأ في الخادم' });
  }
}
