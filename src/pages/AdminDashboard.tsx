import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Headphones,
  HelpCircle,
  Home,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Ticket,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../components/Toast';
import { apiRequest } from '../lib/api';
import { formatDateAr } from '../lib/constants';
import BrandLogo from '../components/BrandLogo';
import { SimpleBarChart } from '../components/Charts';
import AdminStudentsSection from '../components/admin/AdminStudentsSection';
import AdminContentSections from '../components/admin/AdminContentSections';
import AdminExamsSections from '../components/admin/AdminExamsSections';
import AdminOperationsSections from '../components/admin/AdminOperationsSections';
import AdminLockedAccountsSection from '../components/admin/AdminLockedAccountsSection';
import AdminLecturesSection from '../components/admin/AdminLecturesSection';
import AdminManagedLessonsSection from '../components/admin/AdminManagedLessonsSection';
import AdminAssignmentsSection from '../components/admin/AdminAssignmentsSection';
import AdminSupportHub, { SupportSubTab } from '../components/admin/AdminSupportHub';

type AdminTab =
  | 'overview'
  | 'students'
  | 'locked_accounts'
  | 'support_tickets'
  | 'support_inbox'
  | 'support_analytics'
  | 'support_assigned'
  | 'support_faqs'
  | 'courses'
  | 'grades'
  | 'units'
  | 'lectures'
  | 'managed_lessons_add'
  | 'managed_lessons_list'
  | 'assignments'
  | 'lessons'
  | 'exams'
  | 'questions'
  | 'results'
  | 'announcements'
  | 'subscriptions'
  | 'activation_codes'
  | 'reports'
  | 'settings'
  | 'admin_account';

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [lessonsMenuOpen, setLessonsMenuOpen] = useState(true);
  const [supportMenuOpen, setSupportMenuOpen] = useState(true);
  const [subsMenuOpen, setSubsMenuOpen] = useState(true);
  const [lectureSubPage, setLectureSubPage] = useState<'list' | 'add'>('list');
  const [loading, setLoading] = useState(true);
  const [studentGradeJump, setStudentGradeJump] = useState('');

  const [overview, setOverview] = useState<any>(null);
  const [courses, setCourses] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [lessons, setLessons] = useState<any[]>([]);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);

  const loadCore = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [ov, cRes, uRes, lRes, aRes, sRes, setRes] = await Promise.all([
        apiRequest('/api/admin-manage?resource=overview'),
        apiRequest('/api/admin-content?resource=courses'),
        apiRequest('/api/admin-content?resource=units'),
        apiRequest('/api/admin-content?resource=lessons'),
        apiRequest('/api/admin-content?resource=attachments'),
        apiRequest('/api/admin-users'),
        apiRequest('/api/admin-manage?resource=settings'),
      ]);
      setOverview(ov);
      setCourses(cRes.courses || []);
      setUnits(uRes.units || []);
      setLessons(lRes.lessons || []);
      setAttachments(aRes.attachments || []);
      setStudents(sRes.students || []);
      setSettings(setRes.settings || null);
    } catch (err: any) {
      showToast(err.message || 'تعذر تحميل بيانات لوحة الإدارة', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadCore();
  }, [loadCore]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // All admin sidebar items ordered exactly as requested while preserving every section
  const sidebarItems: { id: AdminTab; label: string; icon: any; badge?: number; danger?: boolean }[] = [
    { id: 'overview', label: 'الرئيسية', icon: Home },
    { id: 'grades', label: 'الصفوف الدراسية', icon: GraduationCap },
    { id: 'courses', label: 'الكورسات', icon: BookOpen, badge: courses.length },
    { id: 'units', label: 'الوحدات والفصول', icon: Layers, badge: units.length },
    { id: 'lessons', label: 'الدروس', icon: Video, badge: lessons.length },
    { id: 'exams', label: 'الامتحانات', icon: ClipboardCheck, badge: overview?.stats?.total_exams },
    { id: 'questions', label: 'بنك الأسئلة', icon: HelpCircle },
    { id: 'subscriptions', label: 'الاشتراكات', icon: Ticket },
    { id: 'announcements', label: 'الإعلانات', icon: Bell },
    { id: 'reports', label: 'التقارير والإحصائيات', icon: BarChart3, badge: overview?.stats?.pending_support },
    { id: 'results', label: 'النتائج', icon: Award },
    { id: 'students', label: 'الطلاب', icon: Users, badge: overview?.stats?.total_students },
    { id: 'locked_accounts', label: 'الحسابات المحظورة أمنياً', icon: ShieldAlert, badge: overview?.stats?.locked_accounts, danger: true },
    { id: 'support_tickets', label: 'الدعم', icon: Headphones, badge: overview?.stats?.unread_chats },
    { id: 'settings', label: 'إعدادات المنصة', icon: Settings },
    { id: 'admin_account', label: 'إعدادات حساب الإدارة', icon: KeyRound },
  ];

  const stats = overview?.stats || {};

  return (
    <div className="min-h-screen bg-transparent text-slate-900 dark:text-slate-100 flex">
      {sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)} className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-xs" />
      )}

      {/* Admin RTL Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 right-0 z-50 h-screen w-72 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <Link to="/">
            <BrandLogo logoUrl={settings?.logo_url} size="sm" showSubtitle subtitle="لوحة الإدارة الرئيسية" />
          </Link>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mx-3 mt-3 p-3 rounded-2xl bg-gradient-to-l from-indigo-600/15 to-cyan-500/10 border border-indigo-500/20 flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-indigo-500 shrink-0" />
          <div className="min-w-0">
            <div className="font-extrabold text-xs truncate">{user?.full_name}</div>
            <div className="text-[10px] text-slate-500 font-semibold">المدير الوحيد للمنصة</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {sidebarItems.map((item) => {
            if (item.id === 'lessons') {
              const isLessonsGroup = tab === 'lectures' || tab === 'managed_lessons_add' || tab === 'managed_lessons_list' || tab === 'assignments' || tab === 'lessons';
              return (
                <div key="lessons-group" className="space-y-1">
                  <button
                    onClick={() => setLessonsMenuOpen((v) => !v)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                      isLessonsGroup
                        ? 'bg-indigo-600/15 text-indigo-600 dark:text-cyan-400'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Video className="w-4 h-4 shrink-0" />
                      <span>الدروس</span>
                    </span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${lessonsMenuOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {lessonsMenuOpen && (
                    <div className="pr-5 space-y-1">
                      <button
                        onClick={() => {
                          setLectureSubPage('list');
                          setTab('lectures');
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition ${
                          tab === 'lectures'
                            ? 'bg-gradient-to-l from-indigo-600 to-indigo-500 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span>إدارة المحاضرات</span>
                      </button>
                      <button
                        onClick={() => {
                          setTab('managed_lessons_add');
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition ${
                          tab === 'managed_lessons_add'
                            ? 'bg-gradient-to-l from-indigo-600 to-indigo-500 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span>إضافة درس</span>
                      </button>
                      <button
                        onClick={() => {
                          setTab('managed_lessons_list');
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition ${
                          tab === 'managed_lessons_list'
                            ? 'bg-gradient-to-l from-indigo-600 to-indigo-500 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span>كل الدروس</span>
                      </button>
                      <button
                        onClick={() => {
                          setTab('assignments');
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition ${
                          tab === 'assignments'
                            ? 'bg-gradient-to-l from-indigo-600 to-indigo-500 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span>الواجبات والتدريبات</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            }
            if (item.id === 'support_tickets') {
              const isSupportGroup = tab.startsWith('support_');
              const supportLinks: { id: AdminTab; label: string }[] = [
                { id: 'support_tickets', label: 'إدارة تذاكر الدعم' },
                { id: 'support_inbox', label: 'صندوق المحادثات' },
                { id: 'support_analytics', label: 'تحليلات الدعم' },
                { id: 'support_assigned', label: 'التذاكر المسندة إليّ' },
                { id: 'support_faqs', label: 'إدارة الأسئلة الشائعة' },
              ];
              return (
                <div key="support-group" className="space-y-1">
                  <button
                    onClick={() => setSupportMenuOpen((v) => !v)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                      isSupportGroup
                        ? 'bg-indigo-600/15 text-indigo-600 dark:text-cyan-400'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Headphones className="w-4 h-4 shrink-0" />
                      <span>الدعم</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      {(overview?.stats?.unread_chats || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white">
                          {overview.stats.unread_chats}
                        </span>
                      )}
                      <ChevronDown className={`w-4 h-4 transition-transform ${supportMenuOpen ? 'rotate-180' : ''}`} />
                    </span>
                  </button>
                  {supportMenuOpen && (
                    <div className="pr-5 space-y-1">
                      {supportLinks.map((sl) => (
                        <button
                          key={sl.id}
                          onClick={() => {
                            setTab(sl.id);
                            setSidebarOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition ${
                            tab === sl.id
                              ? 'bg-gradient-to-l from-indigo-600 to-indigo-500 text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <span>{sl.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            }
            if (item.id === 'subscriptions') {
              const isSubsGroup = tab === 'subscriptions' || tab === 'activation_codes';
              return (
                <div key="subs-group" className="space-y-1">
                  <button
                    onClick={() => setSubsMenuOpen((v) => !v)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                      isSubsGroup
                        ? 'bg-indigo-600/15 text-indigo-600 dark:text-cyan-400'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Ticket className="w-4 h-4 shrink-0" />
                      <span>الاشتراكات</span>
                    </span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${subsMenuOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {subsMenuOpen && (
                    <div className="pr-5 space-y-1">
                      <button
                        onClick={() => {
                          setTab('subscriptions');
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition ${
                          tab === 'subscriptions'
                            ? 'bg-gradient-to-l from-indigo-600 to-indigo-500 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span>إدارة الاشتراكات</span>
                      </button>
                      <button
                        onClick={() => {
                          setTab('activation_codes');
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition ${
                          tab === 'activation_codes'
                            ? 'bg-gradient-to-l from-indigo-600 to-indigo-500 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span>إنشاء أكواد تفعيل</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            }
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                  active
                    ? 'bg-gradient-to-l from-indigo-600 to-indigo-500 text-white shadow-md shadow-indigo-500/25'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      active
                        ? 'bg-white/20 text-white'
                        : item.danger
                        ? 'bg-rose-500 text-white'
                        : 'bg-indigo-500/15 text-indigo-600 dark:text-cyan-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-bold text-sm transition"
          >
            <LogOut className="w-4 h-4" />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-black truncate">
              إدارة الدحيح —{' '}
              {tab === 'lectures'
                ? 'إدارة المحاضرات'
                : tab === 'managed_lessons_add'
                ? 'إضافة درس'
                : tab === 'managed_lessons_list'
                ? 'كل الدروس'
                : tab === 'assignments'
                ? 'الواجبات والتدريبات'
                : tab === 'support_tickets'
                ? 'إدارة تذاكر الدعم'
                : tab === 'support_inbox'
                ? 'صندوق المحادثات'
                : tab === 'support_analytics'
                ? 'تحليلات الدعم'
                : tab === 'support_assigned'
                ? 'التذاكر المسندة إليّ'
                : tab === 'support_faqs'
                ? 'إدارة الأسئلة الشائعة'
                : tab === 'activation_codes'
                ? 'إنشاء أكواد تفعيل'
                : sidebarItems.find((s) => s.id === tab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <Link to="/" className="hidden sm:inline-flex px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:border-indigo-500">
              عرض الموقع العام
            </Link>
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500"
              aria-label="تبديل المظهر"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="py-24 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-9 h-9 animate-spin text-indigo-500" />
              <p className="text-sm font-semibold text-slate-500">جاري تحميل لوحة إدارة منصة الدحيح...</p>
            </div>
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {tab === 'overview' && (
                <div className="space-y-7">
                  <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-l from-slate-950 via-indigo-950 to-slate-900 text-white border border-indigo-500/20 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-cyan-300 text-xs font-bold mb-2">
                        <ShieldCheck className="w-3.5 h-3.5" /> تحكم إداري كامل ومحصّن
                      </span>
                      <h2 className="text-2xl sm:text-3xl font-black">مرحباً بك في لوحة إدارة الدحيح</h2>
                      <p className="text-sm text-slate-300 mt-1">
                        جميع الإحصائيات والمحتوى هنا حقيقية ومرتبطة مباشرة بقاعدة البيانات. ابدأ بإضافة الكورسات والوحدات والدروس والامتحانات.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5 shrink-0">
                      <button onClick={() => setTab('courses')} className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-xs">
                        + إضافة كورس
                      </button>
                      <button onClick={() => setTab('exams')} className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 font-bold text-xs">
                        + إنشاء امتحان
                      </button>
                      <button onClick={() => setTab('announcements')} className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-xs">
                        + نشر إعلان
                      </button>
                    </div>
                  </div>

                  {/* Security Lock Alert Banner if any student account is locked */}
                  {(stats.locked_accounts || 0) > 0 && (
                    <div className="rounded-2xl p-4 bg-rose-500/10 border border-rose-500/35 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 text-rose-600 dark:text-rose-300">
                        <ShieldAlert className="w-6 h-6 shrink-0" />
                        <div className="text-sm font-extrabold">
                          يوجد {stats.locked_accounts} حساب طالب في حالة حظر أمني مؤقت بانتظار مراجعة الإدارة
                        </div>
                      </div>
                      <button
                        onClick={() => setTab('locked_accounts')}
                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition"
                      >
                        مراجعة الحسابات المحظورة
                      </button>
                    </div>
                  )}

                  {/* KPI Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'إجمالي الطلاب', value: stats.total_students || 0, sub: `${stats.active_students || 0} نشط`, icon: Users, color: 'text-indigo-500 bg-indigo-500/10' },
                      { label: 'الكورسات والدروس', value: stats.total_courses || 0, sub: `${stats.total_lessons || 0} درس`, icon: BookOpen, color: 'text-cyan-500 bg-cyan-500/10' },
                      { label: 'الامتحانات والنتائج', value: stats.total_exams || 0, sub: `متوسط ${stats.avg_exam_score || 0}%`, icon: ClipboardCheck, color: 'text-amber-500 bg-amber-500/10' },
                      { label: 'الاشتراكات النشطة', value: stats.active_subscriptions || 0, sub: `${stats.pending_support || 0} طلب دعم`, icon: Ticket, color: 'text-emerald-500 bg-emerald-500/10' },
                    ].map((k) => (
                      <div key={k.label} className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className={`w-10 h-10 rounded-xl ${k.color} flex items-center justify-center mb-3`}>
                          <k.icon className="w-5 h-5" />
                        </div>
                        <div className="text-2xl font-black">{k.value}</div>
                        <div className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-0.5">{k.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{k.sub}</div>
                      </div>
                    ))}
                  </div>

                  {/* Charts + Activity */}
                  <div className="grid lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-6 rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <h3 className="font-extrabold text-sm mb-4">توزيع الطلاب حسب الصفوف</h3>
                      <SimpleBarChart data={overview?.charts?.students_by_grade || []} unit=" طالب" />
                    </div>
                    <div className="lg:col-span-6 rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <h3 className="font-extrabold text-sm mb-4 flex items-center gap-2">
                        <Activity className="w-4 h-4 text-indigo-500" />
                        آخر العمليات الإدارية
                      </h3>
                      {(overview?.recent_logs || []).length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-500">لا توجد عمليات مسجلة بعد</div>
                      ) : (
                        <div className="space-y-2.5 max-h-60 overflow-y-auto">
                          {overview.recent_logs.map((l: any) => (
                            <div key={l.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs gap-2">
                              <span className="truncate">
                                <strong className="text-indigo-500">{l.action}:</strong> {l.details}
                              </span>
                              <span className="text-[10px] text-slate-400 shrink-0">{formatDateAr(l.created_at)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'students' && (
                <AdminStudentsSection courses={courses} initialGradeFilter={studentGradeJump} />
              )}

              {tab === 'locked_accounts' && (
                <AdminLockedAccountsSection onRefreshOverview={loadCore} />
              )}

              {tab.startsWith('support_') && (
                <AdminSupportHub
                  subTab={tab.replace('support_', '') as SupportSubTab}
                  students={students}
                  onUnreadChange={() => loadCore(true)}
                />
              )}

              {tab === 'lectures' && (
                <AdminLecturesSection
                  courses={courses}
                  units={units}
                  students={students}
                  initialSubPage={lectureSubPage}
                />
              )}

              {(tab === 'managed_lessons_add' || tab === 'managed_lessons_list') && (
                <AdminManagedLessonsSection
                  courses={courses}
                  units={units}
                  initialSubPage={tab === 'managed_lessons_add' ? 'add' : 'list'}
                />
              )}

              {tab === 'assignments' && <AdminAssignmentsSection courses={courses} />}

              {(tab === 'courses' || tab === 'grades' || tab === 'units' || tab === 'lessons') && (
                <AdminContentSections
                  section={tab}
                  courses={courses}
                  units={units}
                  lessons={lessons}
                  attachments={attachments}
                  settings={settings}
                  overviewCharts={overview?.charts}
                  onRefresh={loadCore}
                  onJumpToStudents={(grade) => {
                    setStudentGradeJump(grade);
                    setTab('students');
                  }}
                />
              )}

              {(tab === 'exams' || tab === 'questions' || tab === 'results') && (
                <AdminExamsSections section={tab} courses={courses} units={units} lessons={lessons} />
              )}

              {(tab === 'announcements' || tab === 'subscriptions' || tab === 'activation_codes' || tab === 'reports' || tab === 'settings' || tab === 'admin_account') && (
                <AdminOperationsSections
                  section={tab === 'activation_codes' ? 'subscriptions' : tab}
                  initialSubTab={tab === 'activation_codes' ? 'codes' : 'subs'}
                  courses={courses}
                  students={students}
                  settings={settings}
                  overviewCharts={overview?.charts}
                  onRefresh={loadCore}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
