import crypto from 'crypto';
import supabase from './db-client.js';

export const VALID_GRADES = ['1st', '2nd', '3rd'];

export function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function verifyTokenHash(rawToken, storedHash) {
  if (!rawToken || !storedHash) return false;
  const computed = Buffer.from(hashToken(rawToken), 'hex');
  const stored = Buffer.from(String(storedHash), 'hex');
  if (computed.length !== stored.length) return false;
  return crypto.timingSafeEqual(computed, stored);
}

export function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(code) {
  const salt = crypto.randomBytes(16).toString('hex');
  const digest = crypto.createHash('sha256').update(`${salt}:${String(code).trim()}`).digest('hex');
  return `${salt}:${digest}`;
}

export function verifyOtpCode(code, storedHash) {
  if (!code || !storedHash || !storedHash.includes(':')) return false;
  const [salt, digestHex] = storedHash.split(':');
  if (!salt || !digestHex) return false;
  const computed = crypto.createHash('sha256').update(`${salt}:${String(code).trim()}`).digest();
  const stored = Buffer.from(digestHex, 'hex');
  if (computed.length !== stored.length) return false;
  return crypto.timingSafeEqual(computed, stored);
}

export function normalizePhone(phone) {
  if (!phone) return '';
  return String(phone).trim().replace(/[\s\-()]/g, '');
}

export function isValidEgyptianPhone(phone) {
  return /^01[0125]\d{8}$/.test(normalizePhone(phone));
}

export function normalizeEmail(email) {
  if (!email) return '';
  return String(email).trim().toLowerCase();
}

export function isValidEmail(email) {
  const e = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 160;
}

export function maskEmail(email) {
  const e = normalizeEmail(email);
  const parts = e.split('@');
  if (parts.length !== 2) return '***@***.***';
  const [local, domain] = parts;
  const dParts = domain.split('.');
  const dName = dParts[0] || '';
  const dExt = dParts.slice(1).join('.') || '';

  const maskedLocal =
    local.length <= 2
      ? `${local[0] || '*'}***`
      : `${local.slice(0, 2)}${'*'.repeat(Math.min(5, Math.max(3, local.length - 3)))}${local.slice(-1)}`;
  const maskedDomain =
    dName.length <= 2
      ? `${dName[0] || '*'}***`
      : `${dName.slice(0, 2)}***${dName.slice(-1)}`;

  return `${maskedLocal}@${maskedDomain}.${dExt}`;
}

export function checkPasswordStrength(password) {
  const pw = String(password || '');
  if (pw.length < 8) {
    return { valid: false, error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' };
  }
  const hasLetter = /[A-Za-z\u0600-\u06FF]/.test(pw);
  const hasDigit = /\d/.test(pw);
  if (!hasLetter || !hasDigit) {
    return { valid: false, error: 'كلمة المرور يجب أن تحتوي على حروف وأرقام معاً لزيادة الأمان' };
  }
  return { valid: true, error: '' };
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

export async function getUserSecurityProfile(userId) {
  const { data } = await supabase
    .from('student_security_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  return data || null;
}

export async function logSecurityEvent({ userId = null, phone = null, email = null, eventType, details = '' }) {
  try {
    await supabase.from('security_attempt_logs').insert({
      user_id: userId,
      phone: phone || null,
      email: email || null,
      event_type: eventType,
      details: String(details || ''),
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Security log failed:', err.message);
  }
}

export async function sendEmailOtp({ to, code, purpose, studentName = '' }) {
  const subject =
    purpose === 'email_verify'
      ? 'منصة الدحيح – كود التحقق من البريد الإلكتروني'
      : 'منصة الدحيح – كود استعادة كلمة المرور';

  const html = `
    <div dir="rtl" style="font-family: Tahoma, Arial, sans-serif; max-width: 520px; margin: auto; padding: 24px; background: #0f172a; color: #f8fafc; border-radius: 16px;">
      <h2 style="color: #38bdf8; margin-top: 0;">منصة الدحيح التعليمية – الفيزياء</h2>
      <p>مرحباً ${studentName || 'طالبنا العزيز'}،</p>
      <p>${purpose === 'email_verify' ? 'استخدم الكود التالي لتأكيد ملكية بريدك الإلكتروني وإتمام التسجيل:' : 'تلقينا طلباً لاستعادة كلمة المرور الخاصة بحسابك. كود التحقق المكون من 6 أرقام هو:'}</p>
      <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; padding: 16px; margin: 18px 0; background: #1e293b; border-radius: 12px; color: #fbbf24;">${code}</div>
      <p style="font-size: 13px; color: #cbd5e1;">هذا الكود صالح لمدة 5 دقائق فقط ويُستخدم مرة واحدة فقط. إدخال الكود بشكل خاطئ 3 مرات متتالية يؤدي إلى حظر الحساب أمنياً مؤقتاً لحين مراجعة الإدارة.</p>
    </div>
  `;

  if (process.env.RESEND_API_KEY) {
    try {
      const from = process.env.EMAIL_FROM || 'الدحيح <no-reply@aldahih.edu.eg>';
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, html }),
      });
      if (resp.ok) {
        return { delivered: true, mode: 'email_provider' };
      }
    } catch (err) {
      console.error('External email provider failed:', err.message);
    }
  }

  // No external paid SMTP/Resend key configured in this hosting environment
  return {
    delivered: false,
    mode: 'simulated_inbox',
    simulated_code: code,
  };
}

export async function createSession(user, userAgent = '') {
  const rawToken = generateToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await supabase.from('sessions').insert({
    user_id: user.id,
    token_hash: tokenHash,
    role: user.role,
    user_agent: String(userAgent || '').slice(0, 255),
    expires_at: expiresAt,
    created_at: new Date().toISOString(),
  });
  if (error) throw error;
  return { token: rawToken, expires_at: expiresAt };
}

export async function getAuthUser(req) {
  const header = req.headers.authorization || req.headers.Authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;

  const tokenHash = hashToken(token);
  const { data: session, error: sessErr } = await supabase
    .from('sessions')
    .select('id, user_id, role, expires_at')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (sessErr || !session) return null;
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    await supabase.from('sessions').delete().eq('id', session.id);
    return null;
  }

  const { data: user, error: userErr } = await supabase
    .from('users')
    .select('*')
    .eq('id', session.user_id)
    .maybeSingle();

  if (userErr || !user || !user.is_active) return null;
  if (user.role !== session.role) return null;

  let email = null;
  let email_verified = false;
  if (user.role === 'student') {
    const sec = await getUserSecurityProfile(user.id);
    if (sec?.security_locked) {
      // Locked accounts can never stay authenticated!
      await supabase.from('sessions').delete().eq('user_id', user.id);
      return null;
    }
    email = sec?.email || null;
    email_verified = Boolean(sec?.email_verified);
  }

  return { ...sanitizeUser(user), email, email_verified, _sessionId: session.id };
}

export async function requireAuth(req, res) {
  const user = await getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'يجب تسجيل الدخول أولاً للوصول إلى هذا المورد' });
    return null;
  }
  return user;
}

export async function requireAdmin(req, res) {
  const user = await getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'جلسة غير صالحة أو منتهية. يرجى تسجيل الدخول.' });
    return null;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'غير مصرح لك بالوصول. هذه العملية متاحة للإدارة فقط.' });
    return null;
  }
  return user;
}

export async function requireStudent(req, res) {
  const user = await getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب الطالب أولاً.' });
    return null;
  }
  if (user.role !== 'student') {
    res.status(403).json({ error: 'هذا المسار مخصص لحسابات الطلاب فقط.' });
    return null;
  }
  return user;
}

export async function logAdminAction(adminId, action, entityType, entityId, details) {
  try {
    await supabase.from('admin_activity_logs').insert({
      admin_id: adminId,
      action,
      entity_type: entityType,
      entity_id: entityId != null ? String(entityId) : null,
      details: details || '',
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Activity log failed:', err.message);
  }
}

export async function hasActivePlatformSubscription(student) {
  if (!student) return false;
  const now = Date.now();

  const [subsRes, lecEnrRes] = await Promise.all([
    supabase
      .from('subscriptions')
      .select('id, course_id, student_id, target_grade, status, starts_at, ends_at')
      .eq('status', 'active'),
    supabase
      .from('lecture_enrollments')
      .select('id, lecture_id, student_id, target_grade, status, starts_at, expires_at')
      .eq('status', 'active'),
  ]);

  for (const sub of subsRes.data || []) {
    if (sub.starts_at && new Date(sub.starts_at).getTime() > now) continue;
    if (sub.ends_at && new Date(sub.ends_at).getTime() < now) continue;
    if (sub.student_id === student.id || (sub.target_grade && sub.target_grade === student.grade)) {
      return true;
    }
  }

  for (const enr of lecEnrRes.data || []) {
    if (enr.starts_at && new Date(enr.starts_at).getTime() > now) continue;
    if (enr.expires_at && new Date(enr.expires_at).getTime() < now) continue;
    if (enr.student_id === student.id || (enr.target_grade && enr.target_grade === student.grade)) {
      return true;
    }
  }

  return false;
}

export async function getAccessibleCourseIds(student) {
  const now = Date.now();
  const { data: publishedCourses, error: cErr } = await supabase
    .from('courses')
    .select('id, grade, is_free, is_published')
    .eq('is_published', true);

  if (cErr || !publishedCourses) return [];

  const { data: subs, error: sErr } = await supabase
    .from('subscriptions')
    .select('course_id, student_id, target_grade, status, starts_at, ends_at')
    .eq('status', 'active');

  if (sErr) return [];

  const activeSubCourseIds = new Set();
  for (const sub of subs || []) {
    if (sub.starts_at && new Date(sub.starts_at).getTime() > now) continue;
    if (sub.ends_at && new Date(sub.ends_at).getTime() < now) continue;
    if (sub.student_id === student.id || (sub.target_grade && sub.target_grade === student.grade)) {
      activeSubCourseIds.add(sub.course_id);
    }
  }

  // Strict rule: Only subscribed students can access courses/videos/files
  if (activeSubCourseIds.size === 0) return [];

  const allowed = [];
  for (const c of publishedCourses) {
    if (activeSubCourseIds.has(c.id)) {
      allowed.push(c.id);
    } else if (c.is_free && c.grade === student.grade) {
      allowed.push(c.id);
    }
  }
  return allowed;
}
