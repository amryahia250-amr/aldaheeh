import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Moon,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Sun,
  User,
  UserCheck,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../components/Toast';
import { apiRequest } from '../lib/api';
import { EGYPT_GOVERNORATES, GRADES } from '../lib/constants';
import BrandLogo from '../components/BrandLogo';

type Mode = 'login' | 'register' | 'forgot_phone' | 'forgot_otp' | 'forgot_newpw';

export default function AuthPage({ initialMode = 'login' }: { initialMode?: 'login' | 'register' }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const { user, login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [accountLockedBanner, setAccountLockedBanner] = useState(false);

  // Unified Login form (NO separate admin login button)
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Student Registration (Step 1: form + email, Step 2: 6-digit email verification OTP)
  const [reg, setReg] = useState({
    full_name: '',
    phone: '',
    parent_phone: '',
    email: '',
    governorate: '',
    grade: '',
    password: '',
    confirm_password: '',
  });
  const [regStep, setRegStep] = useState<'form' | 'otp'>('form');
  const [regVerificationId, setRegVerificationId] = useState<number | null>(null);
  const [regMaskedEmail, setRegMaskedEmail] = useState('');
  const [regOtp, setRegOtp] = useState('');
  const [regSimOtp, setRegSimOtp] = useState<string | null>(null);

  // Forgot Password Wizard (Step 1: phone -> Step 2: 6-digit OTP -> Step 3: new password)
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotRequestId, setForgotRequestId] = useState<number | null>(null);
  const [forgotMaskedEmail, setForgotMaskedEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotResetToken, setForgotResetToken] = useState('');
  const [forgotSimOtp, setForgotSimOtp] = useState<string | null>(null);
  const [newPwForm, setNewPwForm] = useState({ new_password: '', confirm_password: '' });

  // Timers (5 min OTP expiry + 60s resend cooldown)
  const [otpExpirySec, setOtpExpirySec] = useState(0);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);

  useEffect(() => {
    setMode(initialMode);
    setRegStep('form');
    setErrorMsg('');
    setSuccessMsg('');
    setAccountLockedBanner(false);
  }, [initialMode]);

  useEffect(() => {
    if (user) {
      navigate(user.role === 'admin' ? '/admin' : '/student', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    if (otpExpirySec <= 0 && resendCooldownSec <= 0) return;
    const t = setInterval(() => {
      setOtpExpirySec((s) => (s > 0 ? s - 1 : 0));
      setResendCooldownSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [otpExpirySec > 0, resendCooldownSec > 0]);

  const validatePhone = (p: string) => /^01[0125]\d{8}$/.test(p.trim());
  const validateEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());
  const validateStrongPw = (pw: string) => pw.length >= 8 && /[A-Za-z\u0600-\u06FF]/.test(pw) && /\d/.test(pw);

  const formatTimer = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  // =================== LOGIN ===================
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setAccountLockedBanner(false);

    if (!validatePhone(loginPhone)) {
      setErrorMsg('يرجى إدخال رقم هاتف مصري صحيح مكون من 11 رقماً (يبدأ بـ 010 أو 011 أو 012 أو 015)');
      return;
    }
    if (!loginPassword) {
      setErrorMsg('يرجى إدخال كلمة المرور');
      return;
    }

    setSubmitting(true);
    try {
      const { redirectTo, user: loggedUser } = await login(loginPhone.trim(), loginPassword);
      showToast(`مرحباً بك، ${loggedUser.full_name}`, 'success');
      navigate(redirectTo, { replace: true });
    } catch (err: any) {
      if (err.status === 423) setAccountLockedBanner(true);
      setErrorMsg(err.message || 'فشل تسجيل الدخول');
    } finally {
      setSubmitting(false);
    }
  };

  // =================== REGISTRATION STEP 1: SEND EMAIL OTP ===================
  const handleSendRegisterOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (reg.full_name.trim().length < 4) {
      setErrorMsg('يرجى إدخال الاسم الكامل بشكل صحيح (4 أحرف على الأقل)');
      return;
    }
    if (!validatePhone(reg.phone)) {
      setErrorMsg('رقم هاتف الطالب غير صحيح (يجب أن يكون 11 رقماً مصرياً)');
      return;
    }
    if (!validatePhone(reg.parent_phone)) {
      setErrorMsg('رقم هاتف ولي الأمر غير صحيح (يجب أن يكون 11 رقماً مصرياً)');
      return;
    }
    if (reg.phone.trim() === reg.parent_phone.trim()) {
      setErrorMsg('رقم ولي الأمر يجب أن يكون مختلفاً عن رقم الطالب');
      return;
    }
    if (!validateEmail(reg.email)) {
      setErrorMsg('يرجى إدخال بريد إلكتروني صحيح للتحقق من ملكية الحساب');
      return;
    }
    if (!reg.governorate) {
      setErrorMsg('يرجى اختيار المحافظة');
      return;
    }
    if (!reg.grade) {
      setErrorMsg('يرجى اختيار الصف الدراسي');
      return;
    }
    if (!validateStrongPw(reg.password)) {
      setErrorMsg('كلمة المرور يجب أن تكون 8 أحرف على الأقل وتحتوي على حروف وأرقام معاً');
      return;
    }
    if (reg.password !== reg.confirm_password) {
      setErrorMsg('كلمة المرور وتأكيد كلمة المرور غير متطابقتين');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<any>('/api/auth', {
        method: 'POST',
        auth: false,
        body: { action: 'send-register-otp', ...reg },
      });
      setRegVerificationId(res.verification_id);
      setRegMaskedEmail(res.masked_email);
      setRegSimOtp(res.simulated_otp || null);
      setOtpExpirySec(res.expires_in_seconds || 300);
      setResendCooldownSec(res.cooldown_seconds || 60);
      setRegOtp('');
      setRegStep('otp');
      setSuccessMsg(res.message);
    } catch (err: any) {
      setErrorMsg(err.message || 'تعذر إرسال كود التحقق');
    } finally {
      setSubmitting(false);
    }
  };

  // =================== REGISTRATION STEP 2: VERIFY EMAIL OTP & CREATE ACCOUNT ===================
  const handleCompleteRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!/^\d{6}$/.test(regOtp.trim())) {
      setErrorMsg('يرجى إدخال كود التحقق المكون من 6 أرقام');
      return;
    }
    setSubmitting(true);
    try {
      const { redirectTo, user: createdUser } = await register({
        ...reg,
        verification_id: regVerificationId,
        otp_code: regOtp.trim(),
      });
      showToast(`تم التحقق من بريدك وإنشاء حسابك في منصة الدحيح بنجاح، أهلاً يا ${createdUser.full_name}`, 'success');
      navigate(redirectTo, { replace: true });
    } catch (err: any) {
      setErrorMsg(err.message || 'تعذر إتمام التسجيل');
    } finally {
      setSubmitting(false);
    }
  };

  // =================== FORGOT PASSWORD STEP 1: REQUEST OTP ===================
  const handleForgotRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setAccountLockedBanner(false);

    if (!validatePhone(forgotPhone)) {
      setErrorMsg('يرجى إدخال رقم الهاتف المصري المسجل في حسابك (11 رقماً)');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<any>('/api/auth', {
        method: 'POST',
        auth: false,
        body: { action: 'forgot-request-otp', phone: forgotPhone.trim() },
      });
      setForgotRequestId(res.request_id);
      setForgotMaskedEmail(res.masked_email);
      setForgotSimOtp(res.simulated_otp || null);
      setOtpExpirySec(res.expires_in_seconds || 300);
      setResendCooldownSec(res.cooldown_seconds || 60);
      setForgotOtp('');
      setForgotResetToken('');
      setMode('forgot_otp');
      setSuccessMsg(res.message);
    } catch (err: any) {
      if (err.status === 423) setAccountLockedBanner(true);
      setErrorMsg(err.message || 'تعذر إرسال كود التحقق');
    } finally {
      setSubmitting(false);
    }
  };

  // =================== FORGOT PASSWORD STEP 2: VERIFY 6-DIGIT OTP ===================
  const handleForgotVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setAccountLockedBanner(false);

    if (!/^\d{6}$/.test(forgotOtp.trim())) {
      setErrorMsg('يرجى إدخال كود التحقق المكون من 6 أرقام فقط');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<any>('/api/auth', {
        method: 'POST',
        auth: false,
        body: {
          action: 'forgot-verify-otp',
          request_id: forgotRequestId,
          phone: forgotPhone.trim(),
          code: forgotOtp.trim(),
        },
      });
      if (res.verified && res.reset_token) {
        setForgotResetToken(res.reset_token);
        setForgotSimOtp(null);
        setMode('forgot_newpw');
        setSuccessMsg(res.message);
      }
    } catch (err: any) {
      if (err.status === 423) {
        setAccountLockedBanner(true);
        setForgotSimOtp(null);
        setForgotRequestId(null);
      }
      setErrorMsg(err.message || 'كود التحقق غير صحيح');
    } finally {
      setSubmitting(false);
    }
  };

  // =================== FORGOT PASSWORD STEP 3: COMPLETE RESET ===================
  const handleForgotCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!forgotResetToken) {
      setErrorMsg('يجب التحقق من كود البريد الإلكتروني أولاً');
      setMode('forgot_phone');
      return;
    }
    if (!validateStrongPw(newPwForm.new_password)) {
      setErrorMsg('كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل وتحتوي على حروف وأرقام معاً');
      return;
    }
    if (newPwForm.new_password !== newPwForm.confirm_password) {
      setErrorMsg('كلمة المرور الجديدة وتأكيدها غير متطابقتين');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth', {
        method: 'POST',
        auth: false,
        body: {
          action: 'forgot-complete-reset',
          request_id: forgotRequestId,
          phone: forgotPhone.trim(),
          reset_token: forgotResetToken,
          new_password: newPwForm.new_password,
          confirm_password: newPwForm.confirm_password,
        },
      });
      showToast('تم تغيير كلمة المرور بنجاح!', 'success');
      setSuccessMsg(res.message);
      setLoginPhone(forgotPhone.trim());
      setLoginPassword('');
      setForgotResetToken('');
      setNewPwForm({ new_password: '', confirm_password: '' });
      setMode('login');
    } catch (err: any) {
      setErrorMsg(err.message || 'تعذر تغيير كلمة المرور');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent flex flex-col justify-between relative overflow-hidden">
      {/* Top Bar */}
      <div className="relative z-10 max-w-6xl w-full mx-auto px-4 py-5 flex items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-500 transition">
          <ArrowRight className="w-4 h-4" />
          العودة للرئيسية
        </Link>
        <button
          onClick={toggleTheme}
          className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          aria-label="تبديل المظهر"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
        </button>
      </div>

      {/* Main Auth Container */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-5xl grid lg:grid-cols-12 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
          {/* Right Branding Panel */}
          <div className="lg:col-span-5 relative bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white p-8 sm:p-10 flex flex-col justify-between overflow-hidden">
            <img src="/images/hero-physics.png" alt="" className="absolute inset-0 w-full h-full object-cover opacity-30" />
            <div className="relative z-10 space-y-6">
              <BrandLogo size="lg" showSubtitle subtitle="منصة الفيزياء للثانوية العامة" />
              <div className="pt-4 space-y-3">
                <h2 className="text-2xl sm:text-3xl font-black leading-snug">بوابة الدخول الموحدة لمنصة الدحيح</h2>
                <p className="text-sm text-indigo-100/80 leading-relaxed">
                  سجّل دخولك برقم هاتفك وكلمة المرور للوصول الفوري إلى لوحتك الشخصية، الكورسات، فيديوهات الشرح، الملخصات، والامتحانات الإلكترونية.
                </p>
              </div>
            </div>

            <div className="relative z-10 mt-10 space-y-3 text-xs text-indigo-200/90">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>حماية مشددة للبيانات واستعادة آمنة عبر البريد الإلكتروني</span>
              </div>
              <div className="flex items-center gap-2.5">
                <GraduationCap className="w-4 h-4 text-amber-400 shrink-0" />
                <span>توجيه تلقائي حسب نوع الحساب فور التحقق من الخادم</span>
              </div>
            </div>
          </div>

          {/* Left Form Panel */}
          <div className="lg:col-span-7 p-6 sm:p-10">
            {/* Switch Tabs (Login / Register ONLY — NO separate admin button) */}
            {(mode === 'login' || mode === 'register') && (
              <div className="grid grid-cols-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 mb-7">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg('');
                    setSuccessMsg('');
                    setAccountLockedBanner(false);
                  }}
                  className={`py-2.5 rounded-xl text-sm font-extrabold transition ${
                    mode === 'login'
                      ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  تسجيل الدخول
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setRegStep('form');
                    setErrorMsg('');
                    setSuccessMsg('');
                    setAccountLockedBanner(false);
                  }}
                  className={`py-2.5 rounded-xl text-sm font-extrabold transition ${
                    mode === 'register'
                      ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  إنشاء حساب جديد
                </button>
              </div>
            )}

            {accountLockedBanner && (
              <div className="mb-5 p-4 rounded-2xl bg-rose-600/15 border-2 border-rose-500/50 text-rose-700 dark:text-rose-200 text-sm space-y-1.5">
                <div className="font-black flex items-center gap-2 text-rose-600 dark:text-rose-400">
                  <ShieldAlert className="w-5 h-5 shrink-0" />
                  تم حظر الحساب أمنياً مؤقتاً
                </div>
                <p className="text-xs leading-relaxed">
                  لا يمكن إرسال أكواد جديدة أو تسجيل الدخول حالياً لحماية حسابك. يرجى التواصل مع إدارة منصة الدحيح للتحقق من هويتك ورفع الحظر.
                </p>
              </div>
            )}

            {errorMsg && (
              <div className="mb-5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-sm font-semibold flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-sm font-semibold flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* ================= UNIFIED LOGIN FORM ================= */}
            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <h1 className="text-2xl font-black">مرحباً بعودتك إلى الدحيح</h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">أدخل رقم الهاتف وكلمة المرور للمتابعة</p>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5 text-slate-600 dark:text-slate-300">رقم الهاتف</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      value={loginPhone}
                      onChange={(e) => setLoginPhone(e.target.value)}
                      placeholder="01xxxxxxxxx"
                      className="w-full pr-10 pl-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm text-right"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5 text-slate-600 dark:text-slate-300">كلمة المرور</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPw ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pr-10 pl-10 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-500"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-l from-indigo-600 via-indigo-500 to-cyan-500 hover:brightness-110 text-white font-extrabold text-sm shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2 transition disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  تسجيل الدخول
                </button>

                {/* Small, clear "نسيت كلمة المرور؟" link directly below the login button */}
                <div className="flex flex-col items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot_phone');
                      setForgotPhone(loginPhone);
                      setErrorMsg('');
                      setSuccessMsg('');
                      setAccountLockedBanner(false);
                    }}
                    className="text-xs font-extrabold text-indigo-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    نسيت كلمة المرور؟
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setRegStep('form');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-indigo-500"
                  >
                    ليس لديك حساب؟ أنشئ حساب طالب جديد
                  </button>
                </div>
              </form>
            )}

            {/* ================= STUDENT REGISTRATION (2 STEPS WITH EMAIL VERIFICATION) ================= */}
            {mode === 'register' && regStep === 'form' && (
              <form onSubmit={handleSendRegisterOtp} className="space-y-3.5">
                <div>
                  <h1 className="text-2xl font-black">إنشاء حساب طالب جديد</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    تنبيه: بياناتك الشخصية لا يمكن تعديلها بعد إنشاء الحساب إلا عن طريق الإدارة، والبريد الإلكتروني مطلوب للتحقق واستعادة كلمة المرور.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">الاسم الكامل للطالب *</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      value={reg.full_name}
                      onChange={(e) => setReg({ ...reg, full_name: e.target.value })}
                      placeholder="الاسم ثلاثي أو رباعي"
                      className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">رقم هاتف الطالب *</label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={reg.phone}
                        onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                        placeholder="01xxxxxxxxx"
                        className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">رقم هاتف ولي الأمر *</label>
                    <div className="relative">
                      <UserCheck className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={reg.parent_phone}
                        onChange={(e) => setReg({ ...reg, parent_phone: e.target.value })}
                        placeholder="01xxxxxxxxx"
                        className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">
                    البريد الإلكتروني (إلزامي للتحقق واستعادة كلمة المرور) *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      dir="ltr"
                      required
                      value={reg.email}
                      onChange={(e) => setReg({ ...reg, email: e.target.value })}
                      placeholder="student@example.com"
                      className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm text-right"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">المحافظة *</label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        required
                        value={reg.governorate}
                        onChange={(e) => setReg({ ...reg, governorate: e.target.value })}
                        className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                      >
                        <option value="" disabled>اختر المحافظة</option>
                        {EGYPT_GOVERNORATES.map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">الصف الدراسي *</label>
                    <div className="relative">
                      <GraduationCap className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        required
                        value={reg.grade}
                        onChange={(e) => setReg({ ...reg, grade: e.target.value })}
                        className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                      >
                        <option value="" disabled>اختر الصف الدراسي</option>
                        {GRADES.map((g) => (
                          <option key={g.id} value={g.id}>{g.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">كلمة المرور *</label>
                    <input
                      type={showPw ? 'text' : 'password'}
                      required
                      value={reg.password}
                      onChange={(e) => setReg({ ...reg, password: e.target.value })}
                      placeholder="8 أحرف (حروف + أرقام)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1 text-slate-600 dark:text-slate-300">تأكيد كلمة المرور *</label>
                    <input
                      type={showPw ? 'text' : 'password'}
                      required
                      value={reg.confirm_password}
                      onChange={(e) => setReg({ ...reg, confirm_password: e.target.value })}
                      placeholder="أعد كتابة كلمة المرور"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
                  <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} className="rounded" />
                  إظهار كلمة المرور
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-l from-indigo-600 via-indigo-500 to-cyan-500 hover:brightness-110 text-white font-extrabold text-sm shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2 transition disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  إرسال كود التحقق إلى البريد الإلكتروني
                </button>
              </form>
            )}

            {/* REGISTRATION STEP 2: ENTER 6-DIGIT EMAIL VERIFICATION CODE */}
            {mode === 'register' && regStep === 'otp' && (
              <form onSubmit={handleCompleteRegister} className="space-y-5">
                <div>
                  <h1 className="text-xl font-black flex items-center gap-2">
                    <Mail className="w-5 h-5 text-cyan-500" />
                    تأكيد ملكية البريد الإلكتروني
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    أدخل كود التحقق المكون من 6 أرقام المرسل إلى <strong dir="ltr">{regMaskedEmail}</strong> لإتمام إنشاء حسابك.
                  </p>
                </div>

                {regSimOtp && (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 space-y-1">
                    <div className="font-extrabold">تنبيه بيئة الاستضافة (لا يوجد خادم SMTP خارجي مربوط):</div>
                    <div>كود التحقق المولّد من الخادم (محفوظ مشفراً في قاعدة البيانات): <strong className="font-mono text-base tracking-widest mx-1">{regSimOtp}</strong></div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold mb-1.5">كود التحقق (6 أرقام)</label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={regOtp}
                    onChange={(e) => setRegOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full text-center tracking-[0.5em] font-mono text-2xl font-black py-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none"
                  />
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      صلاحية الكود: <strong className="font-mono">{formatTimer(otpExpirySec)}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={resendCooldownSec > 0 || submitting}
                      onClick={() => handleSendRegisterOtp()}
                      className="font-bold text-indigo-500 disabled:opacity-45 inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {resendCooldownSec > 0 ? `إعادة الإرسال بعد ${resendCooldownSec}ث` : 'إعادة إرسال الكود'}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRegStep('form');
                      setErrorMsg('');
                    }}
                    className="px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
                  >
                    رجوع
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || regOtp.length !== 6}
                    className="flex-1 py-3 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    تأكيد البريد وإنشاء الحساب
                  </button>
                </div>
              </form>
            )}

            {/* ================= FORGOT PASSWORD STEP 1: PHONE ================= */}
            {mode === 'forgot_phone' && (
              <form onSubmit={handleForgotRequestOtp} className="space-y-5">
                <div>
                  <span className="text-[11px] font-extrabold text-indigo-500">الخطوة 1 من 3</span>
                  <h1 className="text-2xl font-black flex items-center gap-2 mt-0.5">
                    <KeyRound className="w-6 h-6 text-indigo-500" />
                    استعادة كلمة المرور
                  </h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    أدخل رقم هاتفك المسجل في منصة الدحيح، وسنرسل كود تحقق مكوناً من 6 أرقام إلى بريدك الإلكتروني المرتبط بالحساب.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">رقم الهاتف المسجل</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      value={forgotPhone}
                      onChange={(e) => setForgotPhone(e.target.value)}
                      placeholder="01xxxxxxxxx"
                      className="w-full pr-10 pl-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm text-right"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 hover:brightness-110 text-white font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  إرسال كود التحقق إلى البريد الإلكتروني
                </button>

                <div className="text-center pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setSuccessMsg('');
                      setAccountLockedBanner(false);
                    }}
                    className="text-xs font-bold text-slate-500 hover:text-indigo-500"
                  >
                    العودة إلى تسجيل الدخول
                  </button>
                </div>
              </form>
            )}

            {/* ================= FORGOT PASSWORD STEP 2: 6-DIGIT OTP ================= */}
            {mode === 'forgot_otp' && (
              <form onSubmit={handleForgotVerifyOtp} className="space-y-5">
                <div>
                  <span className="text-[11px] font-extrabold text-indigo-500">الخطوة 2 من 3</span>
                  <h1 className="text-2xl font-black mt-0.5">إدخال كود التحقق</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    تم إرسال كود مكون من 6 أرقام إلى البريد الإلكتروني المرتبط بحسابك:{' '}
                    <strong dir="ltr" className="text-indigo-600 dark:text-cyan-400">{forgotMaskedEmail}</strong>
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>
                    تنبيه أمني: الكود صالح لمدة 5 دقائق ويُستخدم مرة واحدة فقط. إدخال الكود بشكل خاطئ <strong>3 مرات متتالية</strong> يؤدي إلى إلغاء الكود وحظر الحساب أمنياً لحين مراجعة الإدارة.
                  </span>
                </div>

                {forgotSimOtp && (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 space-y-1">
                    <div className="font-extrabold">محاكاة صندوق البريد (لعدم ربط خادم SMTP خارجي بالاستضافة):</div>
                    <div>كود الاستعادة المولّد: <strong className="font-mono text-base tracking-widest mx-1">{forgotSimOtp}</strong></div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold mb-1.5">كود التحقق (6 أرقام)</label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    disabled={accountLockedBanner}
                    value={forgotOtp}
                    onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full text-center tracking-[0.5em] font-mono text-2xl font-black py-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none disabled:opacity-40"
                  />
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      صلاحية الكود: <strong className="font-mono">{formatTimer(otpExpirySec)}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={resendCooldownSec > 0 || submitting || accountLockedBanner}
                      onClick={() => handleForgotRequestOtp()}
                      className="font-bold text-indigo-500 disabled:opacity-45 inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {resendCooldownSec > 0 ? `إعادة الإرسال بعد ${resendCooldownSec}ث` : 'إرسال كود جديد'}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || forgotOtp.length !== 6 || accountLockedBanner}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  التحقق من الكود والمتابعة
                </button>

                <div className="text-center pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="text-xs font-bold text-slate-500 hover:text-indigo-500"
                  >
                    العودة إلى تسجيل الدخول
                  </button>
                </div>
              </form>
            )}

            {/* ================= FORGOT PASSWORD STEP 3: SET NEW PASSWORD (ONLY AFTER VALID OTP) ================= */}
            {mode === 'forgot_newpw' && forgotResetToken && (
              <form onSubmit={handleForgotCompleteReset} className="space-y-5">
                <div>
                  <span className="text-[11px] font-extrabold text-emerald-500">الخطوة 3 من 3 — تم التحقق بنجاح</span>
                  <h1 className="text-2xl font-black mt-0.5">تعيين كلمة المرور الجديدة</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    اختر كلمة مرور قوية (8 أحرف على الأقل تحتوي على حروف وأرقام). سيتم إبطال كلمة المرور القديمة وجميع الجلسات السابقة تلقائياً.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">كلمة المرور الجديدة *</label>
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={newPwForm.new_password}
                    onChange={(e) => setNewPwForm({ ...newPwForm, new_password: e.target.value })}
                    placeholder="8 أحرف على الأقل (حروف + أرقام)"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">تأكيد كلمة المرور الجديدة *</label>
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={newPwForm.confirm_password}
                    onChange={(e) => setNewPwForm({ ...newPwForm, confirm_password: e.target.value })}
                    placeholder="أعد كتابة كلمة المرور الجديدة"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
                  <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} className="rounded" />
                  إظهار كلمة المرور
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  حفظ كلمة المرور الجديدة
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      <div className="text-center py-4 text-xs text-slate-500">منصة الدحيح التعليمية – الفيزياء للثانوية العامة</div>
    </div>
  );
}
