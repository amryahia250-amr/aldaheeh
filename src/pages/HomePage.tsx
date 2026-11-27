import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Atom,
  ClipboardCheck,
  ExternalLink,
  FileText,
  GraduationCap,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Phone,
  ShieldCheck,
  Sparkles,
  Sun,
  Video,
  X,
  Zap,
  ArrowLeft,
  Globe,
  Send,
  Youtube,
  Share2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import BrandLogo from '../components/BrandLogo';

interface PublicData {
  settings: any;
}

export default function HomePage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();

  const [data, setData] = useState<PublicData | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiRequest<PublicData>('/api/public', { auth: false });
        setData(res);
      } catch (err: any) {
        console.error(err);
      }
    })();
  }, []);

  const settings = data?.settings || {};

  const features = [
    {
      icon: Video,
      title: 'شرح فيزيائي مبسّط ومنهجي',
      desc: 'دروس منظمة حسب الوحدات والفصول، تغطي المفاهيم والمسائل والتطبيقات الحديثة للثانوية العامة.',
      accent: 'from-indigo-500 to-blue-500',
    },
    {
      icon: ClipboardCheck,
      title: 'امتحانات إلكترونية بمؤقت وتصحيح فوري',
      desc: 'اختبارات دورية على كل درس ووحدة وامتحانات شاملة بنظام الاختيار من متعدد وتحليل دقيق للدرجات.',
      accent: 'from-cyan-500 to-teal-500',
    },
    {
      icon: FileText,
      title: 'ملخصات PDF وواجبات وتدريبات',
      desc: 'مذكرات منظمة وملخصات قوانين وواجبات مرفقة مباشرة بكل درس لسهولة المراجعة في أي وقت.',
      accent: 'from-violet-500 to-purple-500',
    },
    {
      icon: ShieldCheck,
      title: 'متابعة دقيقة لمستوى الطالب',
      desc: 'سجل تقدم دراسي لكل طالب يوضح الدروس المكتملة ونتائج الامتحانات مع إمكانية متابعة ولي الأمر.',
      accent: 'from-amber-500 to-orange-500',
    },
  ];

  const dashboardPath = user ? (user.role === 'admin' ? '/admin' : '/student') : '/login';

  const cleanWhatsapp = String(settings.whatsapp_number || '').replace(/[^\d]/g, '');
  const whatsappLink = cleanWhatsapp
    ? `https://wa.me/${cleanWhatsapp.startsWith('0') ? `2${cleanWhatsapp}` : cleanWhatsapp}`
    : '';

  const socialLinks = [
    { label: 'فيسبوك', url: settings.facebook_url, color: 'from-blue-600 to-blue-500', icon: Globe },
    { label: 'يوتيوب', url: settings.youtube_url, color: 'from-rose-600 to-red-500', icon: Youtube },
    { label: 'تيليجرام', url: settings.telegram_url, color: 'from-sky-500 to-cyan-500', icon: Send },
    { label: 'إنستجرام', url: settings.instagram_url, color: 'from-fuchsia-600 to-amber-500', icon: Share2 },
  ].filter((s) => Boolean(s.url));

  const hasAnyContact =
    Boolean(settings.contact_phone) ||
    Boolean(settings.whatsapp_number) ||
    Boolean(settings.contact_email) ||
    Boolean(settings.address) ||
    socialLinks.length > 0;

  return (
    <div className="min-h-screen bg-transparent text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0">
            <BrandLogo
              logoUrl={settings.logo_url}
              showSubtitle
              subtitle={settings.platform_subtitle || 'منصة الفيزياء للثانوية العامة'}
            />
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-indigo-500 transition">المميزات</a>
            <a href="#contact" className="hover:text-indigo-500 transition">روابط التواصل</a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <button
              onClick={toggleTheme}
              aria-label="تبديل المظهر"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 hover:border-indigo-500/50 transition"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>

            {user ? (
              <Link
                to={dashboardPath}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 hover:opacity-95 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition"
              >
                <span>لوحة التحكم</span>
                <ArrowLeft className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-indigo-500 font-bold text-sm transition"
                >
                  تسجيل الدخول
                </Link>
                <Link
                  to="/register"
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 via-indigo-500 to-cyan-500 hover:opacity-95 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition"
                >
                  إنشاء حساب جديد
                </Link>
              </>
            )}
          </div>

          <div className="flex md:hidden items-center gap-2">
            <button
              onClick={toggleTheme}
              aria-label="تبديل المظهر"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>
            <button
              onClick={() => setMobileMenu((v) => !v)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
            >
              {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenu && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 space-y-3">
            <div className="flex flex-col gap-2 text-sm font-semibold">
              <a href="#features" onClick={() => setMobileMenu(false)} className="py-2 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900">المميزات</a>
              <a href="#contact" onClick={() => setMobileMenu(false)} className="py-2 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900">روابط التواصل</a>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2">
              {user ? (
                <Link to={dashboardPath} className="w-full text-center py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm">
                  الذهاب إلى لوحة التحكم
                </Link>
              ) : (
                <>
                  <Link to="/login" className="w-full text-center py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-sm">
                    تسجيل الدخول
                  </Link>
                  <Link to="/register" className="w-full text-center py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 text-white font-bold text-sm">
                    إنشاء حساب طالب جديد
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section with Teacher Portrait Showcase */}
      <section className="relative overflow-hidden bg-slate-950/75 text-white border-b border-white/10">
        <img
          src={settings.hero_image_url || '/images/hero-physics.png'}
          alt="منصة الدحيح للفيزياء"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-slate-950/90 via-slate-950/75 to-indigo-950/55" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-cyan-300 text-xs sm:text-sm font-bold">
                <Sparkles className="w-4 h-4" />
                <span>منصة الدحيح التعليمية – فيزياء المرحلة الثانوية في مصر</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black leading-[1.2] tracking-tight">
                افهم الفيزياء بعمق مع{' '}
                <span className="bg-gradient-to-l from-cyan-400 via-indigo-400 to-violet-400 bg-clip-text text-transparent">
                  الدحيح
                </span>
              </h1>

              {settings.teacher_name && (
                <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-white/5 border border-white/10 text-sm sm:text-base font-bold text-indigo-100">
                  <GraduationCap className="w-5 h-5 text-amber-400" />
                  <span>بإشراف: {settings.teacher_name}</span>
                </div>
              )}

              <p className="text-slate-300 text-base sm:text-lg leading-relaxed max-w-2xl">
                {settings.teacher_bio ||
                  'منصة تعليمية مصرية متكاملة لمادة الفيزياء لطلاب الصف الأول والثاني والثالث الثانوي. شروحات منظمة، مذكرات وملخصات PDF، وامتحانات إلكترونية ذكية لمتابعة مستواك خطوة بخطوة.'}
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  to={user ? dashboardPath : '/register'}
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-gradient-to-l from-indigo-600 via-indigo-500 to-cyan-500 hover:brightness-110 text-white font-extrabold text-base shadow-xl shadow-indigo-600/30 transition"
                >
                  <span>{user ? 'دخول لوحة التحكم' : 'ابدأ رحلتك الآن'}</span>
                  <ArrowLeft className="w-5 h-5" />
                </Link>
                {!user && (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-base backdrop-blur-md transition"
                  >
                    تسجيل الدخول
                  </Link>
                )}
              </div>
            </div>

            {/* Teacher Portrait Showcase (replaces Stats Card, controllable from Platform Settings!) */}
            <div className="lg:col-span-5">
              <div className="relative rounded-3xl border border-white/15 bg-slate-900/75 backdrop-blur-xl p-5 shadow-2xl overflow-hidden">
                <div className="relative aspect-[4/4] w-full rounded-2xl overflow-hidden bg-gradient-to-br from-indigo-950 via-slate-900 to-cyan-950 border border-white/10 flex items-center justify-center">
                  {settings.teacher_image_url ? (
                    <img
                      src={settings.teacher_image_url}
                      alt={settings.teacher_name || 'مدرس الفيزياء – منصة الدحيح'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center p-8 space-y-4">
                      <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-indigo-600 to-cyan-500 flex items-center justify-center shadow-xl shadow-indigo-500/30">
                        <Atom className="w-14 h-14 text-white animate-spin-slow" />
                      </div>
                      <div>
                        <div className="text-2xl font-black text-white">{settings.teacher_name || 'منصة الدحيح'}</div>
                        <div className="text-xs text-cyan-300 mt-1">الفيزياء للثانوية العامة في مصر</div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                  <span className="font-extrabold flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4 text-amber-400" />
                    {settings.teacher_name || 'منصة الدحيح للفيزياء'}
                  </span>
                  <span className="flex items-center gap-1.5 text-cyan-400 font-mono">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    E = mc²
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section id="features" className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <span className="text-xs font-extrabold tracking-wide uppercase text-indigo-600 dark:text-cyan-400">
            لماذا منصة الدحيح؟
          </span>
          <h2 className="text-3xl sm:text-4xl font-black mt-2">
            كل ما تحتاجه للتفوق في فيزياء الثانوية العامة
          </h2>
          <p className="text-slate-600 dark:text-slate-400 mt-3">
            بيئة تعليمية منظمة تجمع بين قوة الشرح وسهولة الوصول والمتابعة المستمرة.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((f) => (
            <div
              key={f.title}
              className="group rounded-3xl p-6 bg-white/90 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 shadow-sm hover:shadow-xl hover:shadow-indigo-500/10 transition-all"
            >
              <div
                className={`w-13 h-13 rounded-2xl bg-gradient-to-br ${f.accent} text-white flex items-center justify-center mb-5 shadow-lg group-hover:scale-105 transition`}
              >
                <f.icon className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold mb-2">{f.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Platform Contact & Social Links Section (Replaces Support Form) */}
      <section id="contact" className="py-20 border-t border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-extrabold text-indigo-600 dark:text-cyan-400">روابط التواصل للمنصة</span>
            <h2 className="text-3xl sm:text-4xl font-black mt-2">تواصل مع منصة الدحيح</h2>
            <p className="text-slate-600 dark:text-slate-400 mt-2 text-sm">
              تابعنا وتواصل معنا مباشرة عبر القنوات الرسمية لمنصة الدحيح التعليمية.
            </p>
          </div>

          {!hasAnyContact ? (
            <div className="rounded-3xl p-10 bg-white/90 dark:bg-slate-900/85 backdrop-blur-md border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
              ستظهر هنا أرقام التواصل وروابط الشبكات الاجتماعية فور إضافتها من إعدادات المنصة.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Direct Contact Cards */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {settings.contact_phone && (
                  <a
                    href={`tel:${settings.contact_phone}`}
                    className="flex items-center gap-3.5 p-5 rounded-2xl bg-white/90 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition"
                  >
                    <div className="w-11 h-11 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                      <Phone className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">هاتف التواصل</div>
                      <div className="font-extrabold text-sm truncate" dir="ltr">{settings.contact_phone}</div>
                    </div>
                  </a>
                )}

                {whatsappLink && (
                  <a
                    href={whatsappLink}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3.5 p-5 rounded-2xl bg-white/90 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200 dark:border-slate-800 hover:border-emerald-500 transition"
                  >
                    <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">واتساب المنصة</div>
                      <div className="font-extrabold text-sm truncate" dir="ltr">{settings.whatsapp_number}</div>
                    </div>
                  </a>
                )}

                {settings.contact_email && (
                  <a
                    href={`mailto:${settings.contact_email}`}
                    className="flex items-center gap-3.5 p-5 rounded-2xl bg-white/90 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200 dark:border-slate-800 hover:border-cyan-500 transition"
                  >
                    <div className="w-11 h-11 rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center shrink-0">
                      <Mail className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">البريد الإلكتروني</div>
                      <div className="font-extrabold text-xs sm:text-sm truncate" dir="ltr">{settings.contact_email}</div>
                    </div>
                  </a>
                )}

                {settings.address && (
                  <div className="flex items-center gap-3.5 p-5 rounded-2xl bg-white/90 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200 dark:border-slate-800">
                    <div className="w-11 h-11 rounded-xl bg-violet-500/15 text-violet-500 flex items-center justify-center shrink-0">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">العنوان</div>
                      <div className="font-extrabold text-sm truncate">{settings.address}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* Social Media Links */}
              {socialLinks.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {socialLinks.map((soc) => (
                    <a
                      key={soc.label}
                      href={soc.url}
                      target="_blank"
                      rel="noreferrer"
                      className={`group rounded-2xl p-4 bg-gradient-to-l ${soc.color} text-white font-extrabold text-sm shadow-lg hover:brightness-110 transition flex items-center justify-between`}
                    >
                      <span className="flex items-center gap-2.5">
                        <soc.icon className="w-5 h-5" />
                        <span>{soc.label}</span>
                      </span>
                      <ExternalLink className="w-4 h-4 opacity-80 group-hover:translate-x-[-2px] transition" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <BrandLogo
            logoUrl={settings.logo_url}
            size="sm"
            showSubtitle
            subtitle={settings.platform_subtitle || 'منصة الدحيح التعليمية – الفيزياء'}
          />

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
            {socialLinks.map((s) => (
              <a key={s.label} href={s.url} target="_blank" rel="noreferrer" className="hover:text-indigo-500">
                {s.label}
              </a>
            ))}
            <Link to="/login" className="hover:text-indigo-500">تسجيل الدخول</Link>
            <Link to="/register" className="hover:text-indigo-500">إنشاء حساب طالب</Link>
          </div>

          <div className="text-xs text-slate-500">
            © {new Date().getFullYear()} منصة الدحيح التعليمية – جميع الحقوق محفوظة
          </div>
        </div>
      </footer>
    </div>
  );
}
