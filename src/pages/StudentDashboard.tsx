import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ClipboardCheck,
  Clock,
  ClipboardList,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Headphones,
  Home,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Menu,
  Moon,
  PlayCircle,
  Search,
  Send,
  ShieldCheck,
  Star,
  Sun,
  TrendingUp,
  Upload,
  User,
  Video,
  X,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../components/Toast';
import { apiRequest, uploadStudentHomeworkFile } from '../lib/api';
import {
  getGradeLabel,
  getGradeBadge,
  getExamTypeLabel,
  getAttachmentTypeLabel,
  formatDateAr,
} from '../lib/constants';
import BrandLogo from '../components/BrandLogo';
import VideoPlayer from '../components/VideoPlayer';
import FloatingSupportWidget from '../components/FloatingSupportWidget';
import { sanitizeRichHtml } from '../components/RichTextEditor';
import { ProgressRing, SimpleBarChart, ScoreTrendChart } from '../components/Charts';

type TabId =
  | 'home'
  | 'my_courses'
  | 'courses'
  | 'player'
  | 'files'
  | 'assignments'
  | 'exams'
  | 'results'
  | 'progress'
  | 'announcements'
  | 'profile';

export default function StudentDashboard() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabId>('home');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Core overview data
  const [overview, setOverview] = useState<any>(null);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [authorizedLectures, setAuthorizedLectures] = useState<any[]>([]);
  const [managedLessons, setManagedLessons] = useState<any[]>([]);
  const [studentAssignments, setStudentAssignments] = useState<any[]>([]);
  const [activeAssignmentModal, setActiveAssignmentModal] = useState<any>(null);
  const [assignAnswer, setAssignAnswer] = useState('');
  const [assignFileUrl, setAssignFileUrl] = useState('');
  const [uploadingHw, setUploadingHw] = useState(false);
  const [submittingHw, setSubmittingHw] = useState(false);
  const [activeLectureModal, setActiveLectureModal] = useState<any>(null);
  const [activeManagedLesson, setActiveManagedLesson] = useState<any>(null);
  const [examsData, setExamsData] = useState<{ exams: any[]; attempts: any[] }>({ exams: [], attempts: [] });

  // Course player state
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [courseDetail, setCourseDetail] = useState<any>(null);
  const [loadingCourse, setLoadingCourse] = useState(false);
  const [activeLesson, setActiveLesson] = useState<any>(null);
  const [openUnitIds, setOpenUnitIds] = useState<number[]>([]);

  // Activation code redemption + modal
  const [activationCode, setActivationCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [codeModalCourse, setCodeModalCourse] = useState<any>(null);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Files filter
  const [fileSearch, setFileSearch] = useState('');
  const [fileTypeFilter, setFileTypeFilter] = useState('all');

  // Exam runner state
  const [activeExamSession, setActiveExamSession] = useState<{
    attempt: any;
    exam: any;
    questions: any[];
  } | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<number, string>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [submittingExam, setSubmittingExam] = useState(false);
  const [examResultModal, setExamResultModal] = useState<any>(null);

  // Password & review forms (student personal data is strictly read-only)
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, att, ex, lec, ml, asgn] = await Promise.all([
        apiRequest('/api/student?section=overview'),
        apiRequest('/api/student?section=attachments'),
        apiRequest('/api/exams?action=list'),
        apiRequest('/api/student?section=lectures'),
        apiRequest('/api/student?section=managed_lessons'),
        apiRequest('/api/student?section=assignments'),
      ]);
      setOverview(ov);
      setAttachments(att.attachments || []);
      setAuthorizedLectures(lec.lectures || []);
      setManagedLessons(ml.lessons || []);
      setStudentAssignments(asgn.assignments || []);
      setExamsData({ exams: ex.exams || [], attempts: ex.attempts || [] });
    } catch (err: any) {
      showToast(err.message || 'تعذر تحميل بيانات لوحة الطالب', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCoursePlayer = async (courseId: number, targetLessonId?: number) => {
    setSelectedCourseId(courseId);
    setTab('player');
    setLoadingCourse(true);
    try {
      const data = await apiRequest(`/api/student?section=course&course_id=${courseId}`);
      setCourseDetail(data);
      const units = data.units || [];
      setOpenUnitIds(units.map((u: any) => u.id));
      const allLessons = units.flatMap((u: any) => u.lessons || []);
      const found = targetLessonId ? allLessons.find((l: any) => l.id === targetLessonId) : allLessons[0];
      setActiveLesson(found || null);
    } catch (err: any) {
      showToast(err.message || 'تعذر فتح الكورس', 'error');
    } finally {
      setLoadingCourse(false);
    }
  };

  const toggleLessonComplete = async (lesson: any) => {
    try {
      await apiRequest('/api/student', {
        method: 'POST',
        body: {
          action: 'progress',
          lesson_id: lesson.id,
          completed: !lesson.completed,
          progress_percent: !lesson.completed ? 100 : 20,
        },
      });
      showToast(!lesson.completed ? 'تم تسجيل إتمام الدرس بنجاح!' : 'تم تحديث حالة الدرس', 'success');
      if (selectedCourseId) {
        await openCoursePlayer(selectedCourseId, lesson.id);
      }
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'تعذر تحديث التقدم', 'error');
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activationCode.trim()) return;
    setRedeeming(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/student', {
        method: 'POST',
        body: { action: 'redeem-code', code: activationCode.trim() },
      });
      showToast(res.message, 'success');
      setActivationCode('');
      setCodeModalCourse(null);
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'تعذر تفعيل الكود', 'error');
    } finally {
      setRedeeming(false);
    }
  };

  // Exam timer countdown
  useEffect(() => {
    if (!activeExamSession || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeExamSession, secondsLeft > 0]);

  const startExam = async (examId: number) => {
    try {
      const res = await apiRequest<{ attempt: any; exam: any; questions: any[] }>('/api/exams', {
        method: 'POST',
        body: { action: 'start', exam_id: examId },
      });
      const startedAt = new Date(res.attempt.started_at).getTime();
      const totalSec = Number(res.exam.duration_minutes || 30) * 60;
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const remaining = Math.max(10, totalSec - elapsed);

      setActiveExamSession(res);
      setExamAnswers(res.attempt.answers || {});
      setSecondsLeft(remaining);
      setTab('exams');
    } catch (err: any) {
      showToast(err.message || 'تعذر بدء الامتحان', 'error');
    }
  };

  const handleSubmitExam = async (auto = false) => {
    if (!activeExamSession || submittingExam) return;
    if (!auto && !window.confirm('هل أنت متأكد من تسليم إجابات الامتحان الآن؟')) return;

    setSubmittingExam(true);
    try {
      const res = await apiRequest('/api/exams', {
        method: 'POST',
        body: {
          action: 'submit',
          attempt_id: activeExamSession.attempt.id,
          answers: examAnswers,
        },
      });
      setActiveExamSession(null);
      setExamResultModal(res);
      showToast('تم تسليم وتصحيح الامتحان إلكترونياً بنجاح!', 'success');
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'حدث خطأ أثناء تسليم الامتحان', 'error');
    } finally {
      setSubmittingExam(false);
    }
  };

  const viewAttemptReview = async (attemptId: number) => {
    try {
      const res = await apiRequest(`/api/exams?action=attempt-review&attempt_id=${attemptId}`);
      setExamResultModal(res);
    } catch (err: any) {
      showToast(err.message || 'تعذر عرض تفاصيل النتيجة', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth', {
        method: 'PUT',
        body: { action: 'change-password', ...pwForm },
      });
      showToast(res.message, 'success');
      setPwForm({ current_password: '', new_password: '', confirm_password: '' });
    } catch (err: any) {
      showToast(err.message || 'تعذر تغيير كلمة المرور', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/student', {
        method: 'POST',
        body: { action: 'review', ...reviewForm },
      });
      showToast(res.message, 'success');
      setReviewForm({ rating: 5, comment: '' });
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'تعذر إرسال التقييم', 'error');
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const menuItems: { id: TabId; label: string; icon: any; badge?: number }[] = [
    { id: 'home', label: 'الصفحة الرئيسية', icon: Home },
    { id: 'my_courses', label: 'كورساتي', icon: GraduationCap, badge: overview?.subscribed_courses?.length || 0 },
    { id: 'courses', label: 'الكورسات المتاحة لك', icon: BookOpen, badge: overview?.courses?.length || 0 },
    { id: 'files', label: 'الملخصات وملفات PDF', icon: FileText, badge: attachments.length || 0 },
    { id: 'assignments', label: 'الواجبات والتدريبات', icon: ClipboardList, badge: studentAssignments.length || 0 },
    { id: 'exams', label: 'الامتحانات', icon: ClipboardCheck, badge: examsData.exams.length || 0 },
    { id: 'results', label: 'نتائج الامتحانات', icon: Award },
    { id: 'progress', label: 'التقدم الدراسي', icon: TrendingUp },
    { id: 'profile', label: 'الملف الشخصي', icon: User },
  ];

  const stats = overview?.stats || {
    courses_count: 0,
    total_lessons: 0,
    completed_lessons: 0,
    overall_progress: 0,
    exams_taken: 0,
    available_exams_count: 0,
    avg_exam_score: 0,
  };

  const isSubscribed = Boolean(overview?.is_subscribed);
  const courses = overview?.courses || [];
  const subscribedCourses = overview?.subscribed_courses || [];
  const announcements = overview?.announcements || [];

  const renderSubscriptionRequiredCard = (contentName: string) => (
    <div className="rounded-3xl border-2 border-dashed border-amber-500/40 bg-white dark:bg-slate-900 p-10 sm:p-12 text-center space-y-4 max-w-2xl mx-auto">
      <div className="w-16 h-16 rounded-2xl bg-amber-500/15 text-amber-500 mx-auto flex items-center justify-center">
        <Lock className="w-8 h-8" />
      </div>
      <h3 className="text-xl font-black">{contentName} متاحة للطلاب المشتركين فقط</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
        لا تظهر الفيديوهات أو الملفات أو الامتحانات إلا بعد تفعيل اشتراكك في منصة الدحيح عبر الإدارة أو باستخدام كود التفعيل.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button
          onClick={() => setTab('my_courses')}
          className="px-6 py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 text-white font-extrabold text-sm shadow-md"
        >
          تفعيل كود اشتراك في «كورساتي»
        </button>
      </div>
    </div>
  );
  const recentLessons = overview?.recent_lessons || [];

  const filteredFiles = attachments.filter((f) => {
    const matchType = fileTypeFilter === 'all' || f.file_type === fileTypeFilter;
    const q = fileSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      f.title.toLowerCase().includes(q) ||
      (f.course_title || '').toLowerCase().includes(q) ||
      (f.lesson_title || '').toLowerCase().includes(q);
    return matchType && matchSearch;
  });

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-transparent text-slate-900 dark:text-slate-100 flex">
      {/* Sidebar Overlay for Mobile */}
      {sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)} className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-xs" />
      )}

      {/* RTL Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 right-0 z-50 h-screen w-72 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <Link to="/">
            <BrandLogo size="sm" showSubtitle subtitle="بوابة الطالب" />
          </Link>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Student Quick Card */}
        <div className="p-4 mx-3 mt-4 rounded-2xl bg-gradient-to-br from-indigo-600/10 to-cyan-500/10 border border-indigo-500/20">
          <div className="font-extrabold text-sm truncate">{user?.full_name}</div>
          <div className="mt-1.5 flex items-center justify-between">
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getGradeBadge(user?.grade)}`}>
              {getGradeLabel(user?.grade)}
            </span>
            <span className="text-[11px] text-slate-500 font-semibold">{user?.phone}</span>
          </div>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {menuItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition ${
                  active
                    ? 'bg-gradient-to-l from-indigo-600 to-indigo-500 text-white shadow-md shadow-indigo-500/25'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                <span className="flex items-center gap-3">
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                      active ? 'bg-white/20 text-white' : 'bg-indigo-500/15 text-indigo-600 dark:text-cyan-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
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
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-black truncate">
              {menuItems.find((m) => m.id === tab)?.label} — الدحيح
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 transition"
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
              <p className="text-sm font-semibold text-slate-500">جاري تحميل بياناتك من منصة الدحيح...</p>
            </div>
          ) : (
            <>
              {/* 1. HOME OVERVIEW */}
              {tab === 'home' && (
                <div className="space-y-7">
                  {/* Welcome Banner */}
                  <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-l from-indigo-950 via-indigo-800 to-cyan-700 text-white shadow-xl relative overflow-hidden">
                    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="space-y-2">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
                          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          <span>{getGradeLabel(user?.grade)} • {user?.governorate}</span>
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-black">أهلاً بك يا {user?.full_name} في منصة الدحيح</h2>
                        <p className="text-sm text-indigo-100/90 max-w-xl">
                          تابع دروس الفيزياء الخاصة بك، اختبر مستواك بالامتحانات الإلكترونية، وحمّل الملخصات وملفات PDF بكل سهولة.
                        </p>
                      </div>
                      <div className="shrink-0 bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/15 flex items-center gap-4">
                        <ProgressRing percent={stats.overall_progress} size={84} stroke={8} />
                        <div>
                          <div className="text-xs text-indigo-200">نسبة الإنجاز الكلية</div>
                          <div className="text-lg font-black">
                            {stats.completed_lessons} / {stats.total_lessons} درس
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Announcement Text Banner Directly Below Welcome Banner (Body ONLY — Title is Admin-only!) */}
                  {!bannerDismissed && announcements.length > 0 && (() => {
                    const activeAnn = announcements[bannerIndex % announcements.length];
                    const barStyle =
                      activeAnn.priority === 'urgent'
                        ? 'from-rose-700 via-rose-600 to-rose-500 text-white border-rose-400/30'
                        : activeAnn.priority === 'important'
                        ? 'from-amber-600 via-amber-500 to-orange-500 text-slate-950 border-amber-300/40'
                        : 'from-indigo-900 via-indigo-700 to-cyan-700 text-white border-indigo-400/30';
                    return (
                      <div className={`rounded-2xl px-5 py-4 bg-gradient-to-l ${barStyle} border shadow-lg flex items-center justify-between gap-4`}>
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <Bell className="w-5 h-5 shrink-0 mt-0.5" />
                          <p className="text-sm sm:text-base font-bold leading-relaxed whitespace-pre-line">
                            {activeAnn.body}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {announcements.length > 1 && (
                            <button
                              onClick={() => setBannerIndex((i) => (i + 1) % announcements.length)}
                              className="px-2.5 py-1 rounded-xl bg-black/15 hover:bg-black/25 text-xs font-extrabold"
                            >
                              التالي ({(bannerIndex % announcements.length) + 1}/{announcements.length})
                            </button>
                          )}
                          <button
                            onClick={() => setBannerDismissed(true)}
                            className="p-1.5 rounded-xl hover:bg-black/15"
                            aria-label="إخفاء"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* KPI Grid */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'الكورسات المتاحة لك', value: stats.courses_count, icon: BookOpen, color: 'text-indigo-500 bg-indigo-500/10' },
                      { label: 'الدروس المكتملة', value: stats.completed_lessons, icon: CheckCircle2, color: 'text-emerald-500 bg-emerald-500/10' },
                      { label: 'الامتحانات المتاحة', value: stats.available_exams_count, icon: ClipboardCheck, color: 'text-amber-500 bg-amber-500/10' },
                      { label: 'متوسط درجاتك', value: `${stats.avg_exam_score}%`, icon: Award, color: 'text-cyan-500 bg-cyan-500/10' },
                    ].map((card) => (
                      <div key={card.label} className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                        <div className={`w-10 h-10 rounded-xl ${card.color} flex items-center justify-center mb-3`}>
                          <card.icon className="w-5 h-5" />
                        </div>
                        <div className="text-2xl font-black">{card.value}</div>
                        <div className="text-xs font-semibold text-slate-500 mt-0.5">{card.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Activation Code Quick Redeem */}
                  <form
                    onSubmit={handleRedeemCode}
                    className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-indigo-500/30 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                  >
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                        <KeyRound className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-extrabold text-sm">هل لديك كود تفعيل كورس؟</div>
                        <div className="text-xs text-slate-500">أدخل الكود الصادر من إدارة الدحيح لفتح الكورس فوراً</div>
                      </div>
                    </div>
                    <div className="flex-1 flex gap-2">
                      <input
                        dir="ltr"
                        value={activationCode}
                        onChange={(e) => setActivationCode(e.target.value)}
                        placeholder="مثال: Dah4829103"
                        className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono text-right"
                      />
                      <button
                        type="submit"
                        disabled={redeeming}
                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shrink-0 flex items-center gap-2"
                      >
                        {redeeming && <Loader2 className="w-4 h-4 animate-spin" />}
                        تفعيل الكود
                      </button>
                    </div>
                  </form>

                  <div className="space-y-6">
                    {/* Available Courses For You Preview (Full Width with Thumbnails!) */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-black">الكورسات المتاحة لك</h3>
                        <button onClick={() => setTab('courses')} className="text-xs font-bold text-indigo-500 hover:underline">
                          عرض الكل
                        </button>
                      </div>
                      {courses.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-8 text-center bg-white dark:bg-slate-900">
                          <BookOpen className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                          <p className="font-bold text-sm">لا توجد كورسات منشورة لك حالياً</p>
                          <p className="text-xs text-slate-500 mt-1">
                            ستظهر هنا جميع الكورسات التي تنشرها الإدارة لصفك الدراسي.
                          </p>
                        </div>
                      ) : (
                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {courses.slice(0, 6).map((c: any) => (
                            <div
                              key={c.id}
                              onClick={() => (c.can_access ? openCoursePlayer(c.id) : setCodeModalCourse(c))}
                              className="cursor-pointer rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition flex flex-col"
                            >
                              <div className="h-32 bg-gradient-to-br from-indigo-900 to-cyan-800 relative">
                                {c.cover_url ? (
                                  <img src={c.cover_url} alt={c.title} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-white/25 font-black text-xl">الدحيح</div>
                                )}
                                <span
                                  className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                                    c.can_access ? 'bg-emerald-600 text-white' : 'bg-slate-950/80 text-amber-300'
                                  }`}
                                >
                                  {c.can_access ? 'مشترك ✓' : c.is_free ? 'مجاني للمشتركين' : `${c.price || 0} ج.م`}
                                </span>
                              </div>
                              <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                                <h4 className="font-extrabold text-sm line-clamp-2">{c.title}</h4>
                                {c.can_access ? (
                                  <div className="space-y-1.5">
                                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                      <div className="h-full bg-gradient-to-l from-indigo-500 to-cyan-400" style={{ width: `${c.progress_percent}%` }} />
                                    </div>
                                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                                      <span>{c.completed_lessons} / {c.total_lessons} درس</span>
                                      <span className="text-indigo-500 font-bold">دخول الكورس ←</span>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                                    <span className="inline-flex items-center gap-1 text-slate-500"><KeyRound className="w-3.5 h-3.5 text-amber-500" /> اشتراك بكود</span>
                                    <span className="text-indigo-500 font-extrabold">تفعيل الكورس ←</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Authorized Lectures (server-filtered by grade, subscription & permissions) */}
                      {authorizedLectures.length > 0 && (
                        <div className="pt-2 space-y-3">
                          <h3 className="text-lg font-black">المحاضرات المتاحة لحسابك ({authorizedLectures.length})</h3>
                          <div className="grid sm:grid-cols-2 gap-4">
                            {authorizedLectures.map((lec: any) => (
                              <div
                                key={lec.id}
                                onClick={() => setActiveLectureModal(lec)}
                                className="cursor-pointer rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition flex flex-col"
                              >
                                {lec.cover_url && (
                                  <img src={lec.cover_url} alt={lec.title} className="h-32 w-full object-cover" />
                                )}
                                <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                                  <div>
                                    <div className="font-extrabold text-sm line-clamp-2">{lec.title}</div>
                                    {lec.short_description && (
                                      <p className="text-xs text-slate-500 line-clamp-2 mt-1">{lec.short_description}</p>
                                    )}
                                  </div>
                                  <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                                    <span className="text-slate-500">{lec.course_title || getGradeLabel(lec.grade)}</span>
                                    <span className="text-indigo-500 font-bold">فتح المحاضرة ←</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 1B. MY SUBSCRIBED COURSES (كورساتي التي اشترك بها الطالب) */}
              {tab === 'my_courses' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-2xl font-black">كورساتي المشترك بها</h2>
                      <p className="text-sm text-slate-500">جميع الكورسات المفعّلة في اشتراكك النشط في منصة الدحيح</p>
                    </div>
                  </div>

                  {/* Quick Redeem Code inside My Courses */}
                  <form
                    onSubmit={handleRedeemCode}
                    className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-indigo-500/30 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                  >
                    <div className="flex items-center gap-2.5 shrink-0">
                      <KeyRound className="w-5 h-5 text-indigo-500" />
                      <span className="font-extrabold text-xs">تفعيل كورس جديد بكود:</span>
                    </div>
                    <div className="flex-1 flex gap-2">
                      <input
                        dir="ltr"
                        value={activationCode}
                        onChange={(e) => setActivationCode(e.target.value)}
                        placeholder="أدخل كود التفعيل (مثال: Dah4829103)"
                        className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-right"
                      />
                      <button
                        type="submit"
                        disabled={redeeming}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shrink-0"
                      >
                        تفعيل
                      </button>
                    </div>
                  </form>

                  {subscribedCourses.length === 0 ? (
                    <div className="rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-800 p-12 text-center bg-white dark:bg-slate-900 space-y-2">
                      <GraduationCap className="w-12 h-12 text-indigo-400 mx-auto opacity-70" />
                      <h3 className="text-lg font-extrabold">لم تشترك في أي كورس بعد</h3>
                      <p className="text-sm text-slate-500 max-w-md mx-auto">
                        عند تفعيل اشتراكك عن طريق الإدارة أو باستخدام كود التفعيل أعلاه، ستظهر جميع كورساتك المشترك بها هنا مباشرة.
                      </p>
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {subscribedCourses.map((c: any) => (
                        <div
                          key={c.id}
                          className="rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-emerald-500/30 shadow-sm flex flex-col"
                        >
                          <div className="h-40 bg-gradient-to-br from-indigo-900 to-cyan-800 relative">
                            {c.cover_url ? (
                              <img src={c.cover_url} alt={c.title} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-white/25 font-black text-2xl">الدحيح</div>
                            )}
                            <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-extrabold shadow">
                              مشترك ✓
                            </span>
                            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-slate-950/75 text-white text-[11px] font-bold">
                              {getGradeLabel(c.grade)}
                            </span>
                          </div>
                          <div className="p-5 flex-1 flex flex-col space-y-3">
                            <h3 className="font-extrabold text-base">{c.title}</h3>
                            <p className="text-xs text-slate-500 line-clamp-2 flex-1">{c.description || 'كورس فيزياء متكامل'}</p>
                            <div className="text-[11px] text-slate-500">
                              صلاحية الاشتراك: <strong className="text-slate-700 dark:text-slate-200">{c.subscription_ends_at ? formatDateAr(c.subscription_ends_at) : 'مفتوح'}</strong>
                            </div>
                            <div className="space-y-1.5">
                              <div className="flex justify-between text-xs font-bold">
                                <span>التقدم: {c.completed_lessons} / {c.total_lessons} درس</span>
                                <span className="text-emerald-500">{c.progress_percent}%</span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                <div className="h-full bg-gradient-to-l from-emerald-500 to-cyan-400" style={{ width: `${c.progress_percent}%` }} />
                              </div>
                            </div>
                            <button
                              onClick={() => openCoursePlayer(c.id)}
                              className="w-full py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 hover:brightness-110 text-white font-extrabold text-sm transition"
                            >
                              دخول الكورس ومتابعة الدروس
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 2. COURSES LIST (الكورسات المتاحة لك) */}
              {tab === 'courses' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-2xl font-black">الكورسات المتاحة لك</h2>
                      <p className="text-sm text-slate-500">جميع الكورسات المنشورة لصفك الدراسي — اشترك بكود التفعيل لفتح الدروس والامتحانات فوراً</p>
                    </div>
                  </div>

                  {courses.length === 0 ? (
                    <div className="rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-800 p-12 text-center bg-white dark:bg-slate-900">
                      <BookOpen className="w-12 h-12 text-indigo-400 mx-auto mb-3 opacity-70" />
                      <h3 className="text-lg font-extrabold mb-1">لا توجد كورسات منشورة لصفك حالياً</h3>
                      <p className="text-sm text-slate-500 max-w-md mx-auto">
                        سيظهر هنا كل كورس جديد تقوم الإدارة بنشره لصفك الدراسي تلقائياً.
                      </p>
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {courses.map((c: any) => (
                        <div
                          key={c.id}
                          className="rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col"
                        >
                          <div className="h-40 bg-gradient-to-br from-indigo-900 to-cyan-800 relative">
                            {c.cover_url ? (
                              <img src={c.cover_url} alt={c.title} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-white/25 font-black text-2xl">الدحيح</div>
                            )}
                            <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-slate-950/75 text-white text-[11px] font-bold">
                              {getGradeLabel(c.grade)}
                            </span>
                            <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                              c.can_access ? 'bg-emerald-600 text-white' : 'bg-slate-950/80 text-amber-300'
                            }`}>
                              {c.can_access ? 'مشترك ✓' : c.is_free ? 'مجاني للمشتركين' : `${c.price || 0} ج.م`}
                            </span>
                          </div>
                          <div className="p-5 flex-1 flex flex-col space-y-3">
                            <h3 className="font-extrabold text-base">{c.title}</h3>
                            <p className="text-xs text-slate-500 line-clamp-2 flex-1">{c.description || 'كورس فيزياء متكامل'}</p>
                            {c.can_access ? (
                              <>
                                <div className="space-y-1.5">
                                  <div className="flex justify-between text-xs font-bold">
                                    <span>التقدم: {c.completed_lessons} / {c.total_lessons} درس</span>
                                    <span className="text-indigo-500">{c.progress_percent}%</span>
                                  </div>
                                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                    <div className="h-full bg-gradient-to-l from-indigo-500 to-cyan-400" style={{ width: `${c.progress_percent}%` }} />
                                  </div>
                                </div>
                                <button
                                  onClick={() => openCoursePlayer(c.id)}
                                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm transition"
                                >
                                  بدء / متابعة الدراسة
                                </button>
                              </>
                            ) : (
                              <button
                                onClick={() => setCodeModalCourse(c)}
                                className="w-full py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500 text-amber-600 dark:text-amber-300 hover:text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-1.5 transition"
                              >
                                <KeyRound className="w-4 h-4" />
                                اشترك بكود التفعيل
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 3. COURSE & LESSON PLAYER */}
              {tab === 'player' && (
                !isSubscribed ? (
                  renderSubscriptionRequiredCard('الدروس والفيديوهات')
                ) : (
                <div className="space-y-6">
                  {!selectedCourseId ? (
                    <div className="space-y-6">
                      {/* Multi-type Authorized Lessons (نص، صورة، فيديو، صوت، PDF) */}
                      {managedLessons.length > 0 && (
                        <div className="space-y-3">
                          <h2 className="text-xl font-black">الدروس المتاحة لك ({managedLessons.length})</h2>
                          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {managedLessons.map((ml: any) => {
                              const typeLabels: Record<string, string> = { text: 'نص', image: 'صورة', video: 'فيديو', audio: 'صوت', pdf: 'PDF' };
                              return (
                                <button
                                  key={ml.id}
                                  onClick={() => setActiveManagedLesson(ml)}
                                  className="text-right p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-indigo-500/15 text-indigo-600 dark:text-cyan-400">
                                      {typeLabels[ml.lesson_type] || 'درس'}
                                    </span>
                                    {ml.completed && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                                  </div>
                                  <div className="font-extrabold text-sm line-clamp-2">{ml.title}</div>
                                  <div className="text-xs text-slate-500 truncate">
                                    {ml.parent_type === 'lecture' ? ml.lecture_title : ml.course_title}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="space-y-4">
                        <h2 className="text-xl font-black">اختر كورساً لعرض الدروس والفيديوهات</h2>
                        {courses.length === 0 ? (
                          <div className="rounded-2xl p-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                            لا توجد كورسات مفعّلة لك حالياً.
                          </div>
                        ) : (
                          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {courses.map((c: any) => (
                              <button
                                key={c.id}
                                onClick={() => openCoursePlayer(c.id)}
                                className="text-right p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition"
                              >
                                <div className="font-extrabold mb-1">{c.title}</div>
                                <div className="text-xs text-slate-500">{c.total_lessons} درس • إنجاز {c.progress_percent}%</div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : loadingCourse ? (
                    <div className="py-20 flex justify-center">
                      <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                    </div>
                  ) : courseDetail ? (
                    <div className="grid lg:grid-cols-12 gap-6">
                      {/* Video & Lesson Details */}
                      <div className="lg:col-span-8 space-y-5">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div>
                            <button
                              onClick={() => setSelectedCourseId(null)}
                              className="text-xs font-bold text-indigo-500 hover:underline mb-1 inline-block"
                            >
                              ← تغيير الكورس
                            </button>
                            <h2 className="text-xl font-black">{courseDetail.course.title}</h2>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-indigo-500/15 text-indigo-500 text-xs font-extrabold">
                            التقدم: {courseDetail.stats.progress_percent}%
                          </span>
                        </div>

                        {activeLesson ? (
                          <>
                            <VideoPlayer url={activeLesson.video_url} title={activeLesson.title} />

                            <div className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                  <h3 className="text-lg font-extrabold">{activeLesson.title}</h3>
                                  {activeLesson.duration_minutes > 0 && (
                                    <span className="text-xs text-slate-500 inline-flex items-center gap-1 mt-1">
                                      <Clock className="w-3.5 h-3.5" />
                                      المدة: {activeLesson.duration_minutes} دقيقة
                                    </span>
                                  )}
                                </div>
                                <button
                                  onClick={() => toggleLessonComplete(activeLesson)}
                                  className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition ${
                                    activeLesson.completed
                                      ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                                      : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                                  }`}
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  {activeLesson.completed ? 'مكتمل ✓' : 'تحديد الدرس كمكتمل'}
                                </button>
                              </div>

                              {activeLesson.description && (
                                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                  {activeLesson.description}
                                </p>
                              )}

                              {/* Lesson Attachments */}
                              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                                <h4 className="font-extrabold text-sm mb-3 flex items-center gap-2">
                                  <FileText className="w-4 h-4 text-cyan-500" />
                                  ملفات PDF والملخصات والواجبات المرفقة ({activeLesson.attachments?.length || 0})
                                </h4>
                                {!activeLesson.attachments || activeLesson.attachments.length === 0 ? (
                                  <p className="text-xs text-slate-500">لا توجد مرفقات إضافية لهذا الدرس.</p>
                                ) : (
                                  <div className="grid sm:grid-cols-2 gap-3">
                                    {activeLesson.attachments.map((att: any) => (
                                      <a
                                        key={att.id}
                                        href={att.file_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition"
                                      >
                                        <div className="min-w-0">
                                          <div className="font-bold text-xs truncate">{att.title}</div>
                                          <div className="text-[11px] text-slate-500 mt-0.5">
                                            {getAttachmentTypeLabel(att.file_type)} {att.file_size ? `• ${att.file_size}` : ''}
                                          </div>
                                        </div>
                                        <ExternalLink className="w-4 h-4 text-indigo-500 shrink-0 mr-2" />
                                      </a>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="rounded-2xl p-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                            لم يتم إضافة دروس منشورة في هذا الكورس بعد.
                          </div>
                        )}
                      </div>

                      {/* Units & Lessons Accordion */}
                      <div className="lg:col-span-4 space-y-3">
                        <h3 className="font-black text-base flex items-center gap-2">
                          <Layers className="w-4 h-4 text-indigo-500" />
                          محتوى الكورس والوحدات
                        </h3>
                        {(courseDetail.units || []).length === 0 ? (
                          <div className="rounded-2xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                            لا توجد وحدات منشورة في هذا الكورس بعد.
                          </div>
                        ) : (
                          (courseDetail.units || []).map((unit: any) => {
                            const isOpen = openUnitIds.includes(unit.id);
                            return (
                              <div
                                key={unit.id}
                                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
                              >
                                <button
                                  onClick={() =>
                                    setOpenUnitIds((prev) =>
                                      prev.includes(unit.id) ? prev.filter((id) => id !== unit.id) : [...prev, unit.id]
                                    )
                                  }
                                  className="w-full px-4 py-3.5 flex items-center justify-between text-right font-extrabold text-sm hover:bg-slate-50 dark:hover:bg-slate-800/60"
                                >
                                  <span>{unit.title}</span>
                                  <ChevronDown className={`w-4 h-4 transition ${isOpen ? 'rotate-180' : ''}`} />
                                </button>
                                {isOpen && (
                                  <div className="border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                                    {(unit.lessons || []).length === 0 ? (
                                      <div className="px-4 py-3 text-xs text-slate-500">لا توجد دروس في هذه الوحدة</div>
                                    ) : (
                                      unit.lessons.map((l: any) => (
                                        <button
                                          key={l.id}
                                          onClick={() => setActiveLesson(l)}
                                          className={`w-full px-4 py-3 flex items-center justify-between text-right text-xs font-bold transition ${
                                            activeLesson?.id === l.id
                                              ? 'bg-indigo-600/15 text-indigo-600 dark:text-cyan-400'
                                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                          }`}
                                        >
                                          <span className="flex items-center gap-2 truncate">
                                            <PlayCircle className="w-4 h-4 shrink-0" />
                                            <span className="truncate">{l.title}</span>
                                          </span>
                                          {l.completed && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                                        </button>
                                      ))
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}

                        {/* Linked Course Exams */}
                        {(courseDetail.exams || []).length > 0 && (
                          <div className="pt-3 space-y-2">
                            <h4 className="font-extrabold text-sm">امتحانات الكورس</h4>
                            {courseDetail.exams.map((ex: any) => (
                              <button
                                key={ex.id}
                                onClick={() => startExam(ex.id)}
                                className="w-full p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-right flex items-center justify-between hover:bg-amber-500/20 transition"
                              >
                                <div>
                                  <div className="font-bold text-xs">{ex.title}</div>
                                  <div className="text-[11px] text-slate-500">{ex.duration_minutes} دقيقة</div>
                                </div>
                                <ChevronLeft className="w-4 h-4 text-amber-500" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
                )
              )}

              {/* 4. PDFs & SUMMARIES LIBRARY */}
              {tab === 'files' && (
                !isSubscribed ? (
                  renderSubscriptionRequiredCard('الملخصات وملفات PDF')
                ) : (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-2xl font-black">الملخصات وملفات PDF والواجبات</h2>
                      <p className="text-sm text-slate-500">جميع المرفقات التعليمية المتاحة لك من كورساتك المفعّلة</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={fileSearch}
                          onChange={(e) => setFileSearch(e.target.value)}
                          placeholder="بحث في الملفات..."
                          className="pr-9 pl-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                        />
                      </div>
                      <select
                        value={fileTypeFilter}
                        onChange={(e) => setFileTypeFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold"
                      >
                        <option value="all">جميع الأنواع</option>
                        <option value="pdf">ملفات PDF</option>
                        <option value="summary">ملخصات</option>
                        <option value="assignment">واجبات وتدريبات</option>
                        <option value="image">صور / سبورات</option>
                        <option value="link">روابط</option>
                      </select>
                    </div>
                  </div>

                  {filteredFiles.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center bg-white dark:bg-slate-900">
                      <FileText className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                      <p className="font-bold text-sm">لا توجد ملفات أو ملخصات متاحة حالياً</p>
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredFiles.map((f) => (
                        <div
                          key={f.id}
                          className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4"
                        >
                          <div>
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-500 mb-2">
                              {getAttachmentTypeLabel(f.file_type)}
                            </span>
                            <h3 className="font-extrabold text-sm">{f.title}</h3>
                            <p className="text-xs text-slate-500 mt-1">
                              {f.course_title} • {f.lesson_title}
                            </p>
                          </div>
                          <a
                            href={f.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white font-bold text-xs transition"
                          >
                            <Download className="w-4 h-4" />
                            فتح / تحميل الملف
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                )
              )}

              {/* 4B. STUDENT ASSIGNMENTS / HOMEWORK */}
              {tab === 'assignments' && (
                !isSubscribed ? (
                  renderSubscriptionRequiredCard('الواجبات والتدريبات')
                ) : (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-2xl font-black">الواجبات والتدريبات</h2>
                    <p className="text-sm text-slate-500">استعرض واجباتك المطلوبة وسلّم إجاباتك لمتابعة التصحيح وملاحظات المدرس</p>
                  </div>
                  {studentAssignments.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center bg-white dark:bg-slate-900">
                      <ClipboardList className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                      <p className="font-bold text-sm">لا توجد واجبات مطلوبة حالياً لصفك</p>
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {studentAssignments.map((a: any) => {
                        const sub = a.submission;
                        return (
                          <div key={a.id} className="rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-indigo-500">{a.parent_title || getGradeLabel(a.grade)}</span>
                                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                                  sub?.status === 'graded'
                                    ? 'bg-emerald-500/15 text-emerald-500'
                                    : sub
                                    ? 'bg-amber-500/15 text-amber-500'
                                    : 'bg-slate-500/15 text-slate-500'
                                }`}>
                                  {sub?.status === 'graded'
                                    ? `تم التصحيح: ${sub.score}/${a.max_score}`
                                    : sub
                                    ? 'تم التسليم'
                                    : 'بانتظار الحل'}
                                </span>
                              </div>
                              <h3 className="font-extrabold text-base">{a.title}</h3>
                              <div className="text-xs text-slate-500">الدرجة القصوى: <strong>{a.max_score}</strong></div>
                              {a.due_at && <div className="text-[11px] text-amber-500 font-semibold">آخر موعد: {formatDateAr(a.due_at)}</div>}
                              {sub?.teacher_feedback && (
                                <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs">
                                  ملاحظة المدرس: {sub.teacher_feedback}
                                </div>
                              )}
                            </div>
                            <button
                              onClick={() => {
                                setActiveAssignmentModal(a);
                                setAssignAnswer(sub?.answer_text || '');
                                setAssignFileUrl(sub?.solution_file_url || '');
                              }}
                              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition"
                            >
                              {sub?.status === 'graded' ? 'عرض التفاصيل والنتيجة' : sub ? 'تعديل التسليم' : 'عرض وتسليم الواجب'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                )
              )}

              {/* 5. EXAMS & INTERACTIVE EXAM RUNNER */}
              {tab === 'exams' && (
                !isSubscribed ? (
                  renderSubscriptionRequiredCard('الامتحانات الإلكترونية')
                ) : (
                <div className="space-y-6">
                  {activeExamSession ? (
                    <div className="space-y-6">
                      {/* Sticky Exam Timer Header */}
                      <div className="sticky top-20 z-20 rounded-2xl p-4 bg-indigo-950 text-white border border-indigo-500/40 shadow-xl flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="text-xs text-cyan-300 font-bold">{getExamTypeLabel(activeExamSession.exam.exam_type)}</div>
                          <h2 className="text-lg font-black">{activeExamSession.exam.title}</h2>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className={`px-4 py-2 rounded-xl font-mono text-lg font-black flex items-center gap-2 ${secondsLeft < 60 ? 'bg-rose-600 animate-pulse' : 'bg-white/10'}`}>
                            <Clock className="w-5 h-5" />
                            {formatTimer(secondsLeft)}
                          </div>
                          <button
                            onClick={() => handleSubmitExam(false)}
                            disabled={submittingExam}
                            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center gap-2"
                          >
                            {submittingExam && <Loader2 className="w-4 h-4 animate-spin" />}
                            تسليم الامتحان
                          </button>
                        </div>
                      </div>

                      {/* Questions */}
                      <div className="space-y-5">
                        {activeExamSession.questions.map((q: any, idx: number) => (
                          <div
                            key={q.id}
                            className="rounded-2xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="font-extrabold text-base leading-relaxed">
                                <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-600 text-white text-xs ml-2">
                                  {idx + 1}
                                </span>
                                {q.question_text}
                              </div>
                              <span className="text-xs font-bold text-slate-500 shrink-0">{q.marks} درجة</span>
                            </div>

                            {q.question_image_url && (
                              <img src={q.question_image_url} alt="صورة السؤال" className="max-h-72 rounded-xl border border-slate-200 dark:border-slate-700" />
                            )}

                            <div className="grid sm:grid-cols-2 gap-3">
                              {(['a', 'b', 'c', 'd'] as const).map((opt) => {
                                const picked = examAnswers[q.id] === opt;
                                const labels: Record<string, string> = { a: 'أ', b: 'ب', c: 'ج', d: 'د' };
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setExamAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                                    className={`text-right p-4 rounded-xl border text-sm font-semibold transition flex items-center gap-3 ${
                                      picked
                                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-cyan-300 ring-2 ring-indigo-500/30'
                                        : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                                    }`}
                                  >
                                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${picked ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                                      {labels[opt]}
                                    </span>
                                    <span>{q[`option_${opt}`]}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <h2 className="text-2xl font-black">الامتحانات المتاحة</h2>
                        <p className="text-sm text-slate-500">امتحانات الدروس والوحدات والشاملة بتصحيح إلكتروني فوري ومؤقت زمني</p>
                      </div>

                      {examsData.exams.length === 0 ? (
                        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center bg-white dark:bg-slate-900">
                          <ClipboardCheck className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                          <p className="font-bold text-sm">لا توجد امتحانات منشورة لصفك حالياً</p>
                        </div>
                      ) : (
                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                          {examsData.exams.map((ex) => {
                            const canTake = ex.attempts_used < ex.max_attempts || Boolean(ex.in_progress_attempt);
                            return (
                              <div
                                key={ex.id}
                                className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4"
                              >
                                <div className="space-y-2.5">
                                  <div className="flex items-center justify-between">
                                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-500">
                                      {getExamTypeLabel(ex.exam_type)}
                                    </span>
                                    <span className="text-xs font-bold text-slate-500">{ex.duration_minutes} دقيقة</span>
                                  </div>
                                  <h3 className="font-extrabold text-base">{ex.title}</h3>
                                  {ex.description && <p className="text-xs text-slate-500 line-clamp-2">{ex.description}</p>}
                                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 pt-2">
                                    <div>الأسئلة: <strong className="text-slate-900 dark:text-white">{ex.questions_count}</strong></div>
                                    <div>الدرجة الكلية: <strong className="text-slate-900 dark:text-white">{ex.total_marks}</strong></div>
                                    <div>المحاولات: <strong className="text-slate-900 dark:text-white">{ex.attempts_used} / {ex.max_attempts}</strong></div>
                                    {ex.best_percentage !== null && (
                                      <div>أفضل نتيجة: <strong className="text-emerald-500">{ex.best_percentage}%</strong></div>
                                    )}
                                  </div>
                                </div>

                                <button
                                  onClick={() => startExam(ex.id)}
                                  disabled={!canTake || ex.questions_count === 0}
                                  className="w-full py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 hover:opacity-95 text-white font-bold text-sm disabled:opacity-45 transition"
                                >
                                  {ex.in_progress_attempt
                                    ? 'استكمال الامتحان'
                                    : ex.questions_count === 0
                                    ? 'قريباً (لا توجد أسئلة بعد)'
                                    : canTake
                                    ? 'بدء الامتحان الآن'
                                    : 'تم استنفاد المحاولات'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
                )
              )}

              {/* 6. EXAM RESULTS */}
              {tab === 'results' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-2xl font-black">سجل نتائج الامتحانات</h2>
                    <p className="text-sm text-slate-500">جميع محاولاتك ودرجاتك المسجلة على الخادم</p>
                  </div>

                  {examsData.attempts.filter((a) => a.status === 'submitted').length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center bg-white dark:bg-slate-900">
                      <Award className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                      <p className="font-bold text-sm">لم تقم بتسليم أي امتحان بعد</p>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
                      <table className="w-full text-sm text-right">
                        <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                          <tr>
                            <th className="p-4">رقم الامتحان</th>
                            <th className="p-4">الدرجة</th>
                            <th className="p-4">النسبة المئوية</th>
                            <th className="p-4">التقييم</th>
                            <th className="p-4">تاريخ التسليم</th>
                            <th className="p-4">التفاصيل</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {examsData.attempts
                            .filter((a) => a.status === 'submitted')
                            .map((att) => {
                              const exObj = examsData.exams.find((e) => e.id === att.exam_id);
                              return (
                                <tr key={att.id}>
                                  <td className="p-4 font-bold">{exObj?.title || `امتحان #${att.exam_id}`}</td>
                                  <td className="p-4 font-extrabold">{att.score} / {att.total_marks}</td>
                                  <td className="p-4 font-black text-indigo-500">{att.percentage}%</td>
                                  <td className="p-4">
                                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${att.passed ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>
                                      {att.passed ? 'ناجح' : 'يحتاج مراجعة'}
                                    </span>
                                  </td>
                                  <td className="p-4 text-xs text-slate-500">{formatDateAr(att.submitted_at)}</td>
                                  <td className="p-4">
                                    <button
                                      onClick={() => viewAttemptReview(att.id)}
                                      className="text-xs font-bold text-indigo-500 hover:underline"
                                    >
                                      مراجعة النتيجة
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 7. ACADEMIC PROGRESS */}
              {tab === 'progress' && (
                <div className="space-y-6">
                  <h2 className="text-2xl font-black">التقدم الدراسي وتحليل المستوى</h2>
                  <div className="grid lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-4 rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center gap-4">
                      <ProgressRing percent={stats.overall_progress} size={150} stroke={12} label="إنجاز الدروس" />
                      <div>
                        <div className="font-extrabold text-lg">أتممت {stats.completed_lessons} من {stats.total_lessons} درس</div>
                        <div className="text-xs text-slate-500 mt-1">متوسط نتائجك في الامتحانات: {stats.avg_exam_score}%</div>
                      </div>
                    </div>

                    <div className="lg:col-span-8 rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <h3 className="font-extrabold mb-4">نسبة التقدم في كل كورس</h3>
                      <SimpleBarChart
                        data={courses.map((c: any) => ({ label: c.title, value: c.progress_percent }))}
                        unit="%"
                      />
                    </div>
                  </div>

                  <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <h3 className="font-extrabold mb-4">تطور درجاتك في الامتحانات</h3>
                    <ScoreTrendChart
                      points={examsData.attempts
                        .filter((a) => a.status === 'submitted')
                        .slice(0, 10)
                        .reverse()
                        .map((a, idx) => ({ label: `امتحان ${idx + 1}`, value: Number(a.percentage || 0) }))}
                    />
                  </div>
                </div>
              )}

              {/* 8. ANNOUNCEMENTS */}
              {tab === 'announcements' && (
                <div className="space-y-5">
                  <h2 className="text-2xl font-black">إعلانات وتنبيهات الإدارة</h2>
                  {announcements.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center bg-white dark:bg-slate-900">
                      <Bell className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                      <p className="font-bold text-sm">لا توجد إعلانات موجهة لك حالياً</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {announcements.map((ann: any) => (
                        <div
                          key={ann.id}
                          className={`rounded-2xl p-6 bg-white dark:bg-slate-900 border ${
                            ann.priority === 'urgent'
                              ? 'border-rose-500/40'
                              : ann.priority === 'important'
                              ? 'border-amber-500/40'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <h3 className="font-extrabold text-base">{ann.title}</h3>
                            <span className="text-xs text-slate-400">{formatDateAr(ann.created_at)}</span>
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">{ann.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 9. PROFILE (STRICTLY READ-ONLY) & PASSWORD CHANGE */}
              {tab === 'profile' && (
                <div className="max-w-3xl space-y-6">
                  <div className="space-y-6">
                    <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <h3 className="text-lg font-black">بيانات الطالب الشخصية</h3>
                          <p className="text-xs text-slate-500 mt-0.5">جميع البيانات الشخصية للعرض فقط ولا يمكن تعديلها من حساب الطالب</p>
                        </div>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-cyan-400 text-[11px] font-extrabold border border-indigo-500/20">
                          <ShieldCheck className="w-3.5 h-3.5" /> محمية للعرض فقط
                        </span>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3.5">
                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="text-[11px] font-bold text-slate-500 mb-1">الاسم بالكامل</div>
                          <div className="font-extrabold text-sm">{overview?.student?.full_name || user?.full_name || '—'}</div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="text-[11px] font-bold text-slate-500 mb-1">رقم هاتف الطالب</div>
                          <div className="font-extrabold text-sm font-mono">{overview?.student?.phone || user?.phone || '—'}</div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="text-[11px] font-bold text-slate-500 mb-1">رقم هاتف ولي الأمر</div>
                          <div className="font-extrabold text-sm font-mono">{overview?.student?.parent_phone || user?.parent_phone || '—'}</div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="text-[11px] font-bold text-slate-500 mb-1">المحافظة</div>
                          <div className="font-extrabold text-sm">{overview?.student?.governorate || user?.governorate || '—'}</div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="text-[11px] font-bold text-slate-500 mb-1">الصف الدراسي</div>
                          <div className="font-extrabold text-sm">{getGradeLabel(overview?.student?.grade || user?.grade)}</div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="text-[11px] font-bold text-slate-500 mb-1 flex items-center justify-between">
                            <span>البريد الإلكتروني المسجل</span>
                            {(overview?.student?.email_verified || user?.email_verified) && (
                              <span className="text-[10px] font-extrabold text-emerald-500">موثّق ✓</span>
                            )}
                          </div>
                          <div className="font-extrabold text-xs sm:text-sm font-mono flex items-center gap-1.5 truncate" dir="ltr">
                            <Mail className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                            <span className="truncate">{overview?.student?.email || user?.email || 'غير مسجل'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
                        <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          لحماية حسابك ومنع التلاعب، يُمنع تعديل البيانات الشخصية أو البريد الإلكتروني من حساب الطالب. لتصحيح أي بيان يرجى التواصل مع إدارة منصة الدحيح.
                        </span>
                      </div>
                    </div>

                    <form
                      onSubmit={handleChangePassword}
                      className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                    >
                      <div>
                        <h3 className="text-lg font-black flex items-center gap-2">
                          <Lock className="w-5 h-5 text-indigo-500" />
                          تغيير كلمة المرور
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل وتحتوي على حروف وأرقام معاً.
                        </p>
                      </div>
                      <div className="grid sm:grid-cols-3 gap-3">
                        <input
                          type="password"
                          required
                          placeholder="كلمة المرور الحالية"
                          value={pwForm.current_password}
                          onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
                          className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                        />
                        <input
                          type="password"
                          required
                          placeholder="كلمة المرور الجديدة"
                          value={pwForm.new_password}
                          onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
                          className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                        />
                        <input
                          type="password"
                          required
                          placeholder="تأكيد الجديدة"
                          value={pwForm.confirm_password}
                          onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })}
                          className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-cyan-600 hover:opacity-90 text-white font-bold text-sm"
                      >
                        تحديث كلمة المرور
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Authorized Lecture Viewer Modal */}
      {activeLectureModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-black">{activeLectureModal.title}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {getGradeLabel(activeLectureModal.grade)} {activeLectureModal.course_title ? `• ${activeLectureModal.course_title}` : ''}
                </p>
              </div>
              <button onClick={() => setActiveLectureModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            {activeLectureModal.video_url && (
              <VideoPlayer url={activeLectureModal.video_url} title={activeLectureModal.title} />
            )}
            {activeLectureModal.show_description !== false && activeLectureModal.description_html && (
              <div
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm leading-relaxed space-y-2 [&_h2]:text-base [&_h2]:font-black [&_ul]:list-disc [&_ul]:pr-5"
                dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(activeLectureModal.description_html) }}
              />
            )}
            {managedLessons.filter((ml: any) => ml.parent_type === 'lecture' && ml.lecture_id === activeLectureModal.id).length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h4 className="font-extrabold text-sm">دروس هذه المحاضرة</h4>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {managedLessons
                    .filter((ml: any) => ml.parent_type === 'lecture' && ml.lecture_id === activeLectureModal.id)
                    .map((ml: any) => (
                      <button
                        key={ml.id}
                        onClick={() => setActiveManagedLesson(ml)}
                        className="text-right p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition flex items-center justify-between gap-2 text-xs font-bold"
                      >
                        <span className="truncate">{ml.title}</span>
                        {ml.completed ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <PlayCircle className="w-4 h-4 text-indigo-500 shrink-0" />}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Multi-Type Managed Lesson Viewer Modal (نص، صورة، فيديو، صوت، PDF) */}
      {activeManagedLesson && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-black">{activeManagedLesson.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeManagedLesson.parent_type === 'lecture' ? activeManagedLesson.lecture_title : activeManagedLesson.course_title}
                </p>
              </div>
              <button onClick={() => setActiveManagedLesson(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeManagedLesson.description && (
              <p className="text-sm text-slate-600 dark:text-slate-300">{activeManagedLesson.description}</p>
            )}

            {activeManagedLesson.lesson_type === 'text' && activeManagedLesson.content_html && (
              <div
                className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm leading-relaxed space-y-2 [&_h2]:text-base [&_h2]:font-black [&_ul]:list-disc [&_ul]:pr-5"
                dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(activeManagedLesson.content_html) }}
              />
            )}
            {activeManagedLesson.lesson_type === 'image' && activeManagedLesson.media_url && (
              <div className="space-y-2">
                <img src={activeManagedLesson.media_url} alt={activeManagedLesson.title} className="w-full max-h-[500px] object-contain rounded-2xl bg-slate-950" />
                <a href={activeManagedLesson.media_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-500 hover:underline">
                  <ExternalLink className="w-3.5 h-3.5" /> فتح الصورة بالحجم الكامل
                </a>
              </div>
            )}
            {activeManagedLesson.lesson_type === 'video' && (
              <VideoPlayer url={activeManagedLesson.media_url} title={activeManagedLesson.title} />
            )}
            {activeManagedLesson.lesson_type === 'audio' && activeManagedLesson.media_url && (
              <div className="p-6 rounded-2xl bg-gradient-to-l from-violet-950 to-indigo-950 text-white space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold"><Headphones className="w-5 h-5 text-cyan-400" /> استماع للدرس الصوتي</div>
                <audio controls src={activeManagedLesson.media_url} className="w-full" />
              </div>
            )}
            {activeManagedLesson.lesson_type === 'pdf' && activeManagedLesson.media_url && (
              <div className="space-y-3">
                <iframe src={activeManagedLesson.media_url} title={activeManagedLesson.title} className="w-full h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white" />
                <a href={activeManagedLesson.media_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
                  <Download className="w-4 h-4" /> تحميل / فتح ملف PDF
                </a>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={async () => {
                  try {
                    const nextVal = !activeManagedLesson.completed;
                    await apiRequest('/api/student', {
                      method: 'POST',
                      body: { action: 'managed-lesson-progress', lesson_id: activeManagedLesson.id, completed: nextVal },
                    });
                    setActiveManagedLesson((prev: any) => ({ ...prev, completed: nextVal }));
                    setManagedLessons((prev) => prev.map((x) => (x.id === activeManagedLesson.id ? { ...x, completed: nextVal } : x)));
                    showToast(nextVal ? 'تم تسجيل إتمام الدرس بنجاح!' : 'تم تحديث حالة الدرس', 'success');
                  } catch (err: any) {
                    showToast(err.message, 'error');
                  }
                }}
                className={`px-5 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition ${
                  activeManagedLesson.completed
                    ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {activeManagedLesson.completed ? 'مكتمل ✓' : 'تحديد الدرس كمكتمل'}
              </button>
              <button onClick={() => setActiveManagedLesson(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student Assignment Submission Modal */}
      {activeAssignmentModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-black">{activeAssignmentModal.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">الدرجة القصوى: {activeAssignmentModal.max_score}</p>
              </div>
              <button onClick={() => setActiveAssignmentModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeAssignmentModal.instructions_html && (
              <div
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm leading-relaxed space-y-2 [&_ul]:list-disc [&_ul]:pr-5"
                dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(activeAssignmentModal.instructions_html) }}
              />
            )}

            {activeAssignmentModal.attachment_url && (
              <a
                href={activeAssignmentModal.attachment_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 text-xs font-extrabold"
              >
                <Download className="w-4 h-4" /> تحميل ملف الواجب
              </a>
            )}

            {activeAssignmentModal.submission?.status === 'graded' ? (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-1.5 text-sm">
                <div className="font-black text-emerald-600 dark:text-emerald-400">
                  درجتك: {activeAssignmentModal.submission.score} / {activeAssignmentModal.max_score}
                </div>
                {activeAssignmentModal.submission.teacher_feedback && (
                  <p className="text-xs">ملاحظات المدرس: {activeAssignmentModal.submission.teacher_feedback}</p>
                )}
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSubmittingHw(true);
                  try {
                    const res = await apiRequest<{ message: string }>('/api/student', {
                      method: 'POST',
                      body: {
                        action: 'submit-assignment',
                        assignment_id: activeAssignmentModal.id,
                        answer_text: assignAnswer,
                        solution_file_url: assignFileUrl,
                      },
                    });
                    showToast(res.message, 'success');
                    setActiveAssignmentModal(null);
                    loadAll();
                  } catch (err: any) {
                    showToast(err.message, 'error');
                  } finally {
                    setSubmittingHw(false);
                  }
                }}
                className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800"
              >
                <div>
                  <label className="block text-xs font-bold mb-1.5">إجابتك النصية</label>
                  <textarea
                    rows={4}
                    value={assignAnswer}
                    onChange={(e) => setAssignAnswer(e.target.value)}
                    placeholder="اكتب حلك أو خطوات الحل هنا..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">أو ارفع صورة / ملف PDF لحل الواجب (حتى 3 ميجابايت)</label>
                  <div className="flex items-center gap-3 flex-wrap">
                    <label className="cursor-pointer px-4 py-2 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 text-xs font-extrabold inline-flex items-center gap-1.5">
                      {uploadingHw ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      رفع ملف الحل
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setUploadingHw(true);
                          try {
                            const res = await uploadStudentHomeworkFile(f);
                            setAssignFileUrl(res.url);
                            showToast('تم رفع ملف الحل بنجاح', 'success');
                          } catch (err: any) {
                            showToast(err.message, 'error');
                          } finally {
                            setUploadingHw(false);
                          }
                        }}
                      />
                    </label>
                    {assignFileUrl && (
                      <a href={assignFileUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-emerald-500 hover:underline">
                        تم إرفاق ملف الحل ✓ (معاينة)
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setActiveAssignmentModal(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                    إغلاق
                  </button>
                  <button
                    type="submit"
                    disabled={submittingHw}
                    className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs inline-flex items-center gap-1.5"
                  >
                    {submittingHw && <Loader2 className="w-4 h-4 animate-spin" />}
                    تسليم الواجب
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Exam Result & Review Modal */}
      {examResultModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black">نتيجة الامتحان</h3>
              <button onClick={() => setExamResultModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl p-6 bg-gradient-to-l from-indigo-600/15 to-cyan-500/15 border border-indigo-500/30 text-center space-y-2">
              <div className="text-4xl font-black text-indigo-600 dark:text-cyan-400">
                {examResultModal.attempt.percentage}%
              </div>
              <div className="font-bold">
                الدرجة: {examResultModal.attempt.score} من {examResultModal.attempt.total_marks}
              </div>
              <span className={`inline-block px-3 py-1 rounded-full text-xs font-extrabold ${examResultModal.attempt.passed ? 'bg-emerald-500/20 text-emerald-500' : 'bg-rose-500/20 text-rose-500'}`}>
                {examResultModal.attempt.passed ? 'ممتاز — ناجح في الامتحان' : 'يحتاج مراجعة إضافية'}
              </span>
            </div>

            {examResultModal.show_answers && examResultModal.breakdown?.length > 0 ? (
              <div className="space-y-3">
                <h4 className="font-extrabold text-sm">مراجعة الإجابات الصحيحة:</h4>
                {examResultModal.breakdown.map((b: any, i: number) => (
                  <div
                    key={b.id}
                    className={`p-4 rounded-xl border text-sm space-y-1.5 ${
                      b.is_correct
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : 'bg-rose-500/10 border-rose-500/30'
                    }`}
                  >
                    <div className="font-bold">{i + 1}. {b.question_text}</div>
                    <div className="text-xs">
                      إجابتك: <strong>{b.student_answer ? b[`option_${b.student_answer}`] : 'لم تُجب'}</strong>
                    </div>
                    {!b.is_correct && (
                      <div className="text-xs text-emerald-600 dark:text-emerald-400">
                        الإجابة الصحيحة: <strong>{b[`option_${b.correct_option}`]}</strong>
                      </div>
                    )}
                    {b.explanation && <div className="text-xs text-slate-500">التفسير: {b.explanation}</div>}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>تم إخفاء نموذج الإجابات وفق إعدادات المدرس لهذا الامتحان.</span>
              </div>
            )}

            <button
              onClick={() => setExamResultModal(null)}
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Course Activation Code Modal */}
      {codeModalCourse && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRedeemCode}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-black flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-indigo-500" />
                  الاشتراك في الكورس بكود التفعيل
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{codeModalCourse.title}</p>
              </div>
              <button type="button" onClick={() => setCodeModalCourse(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {codeModalCourse.cover_url && (
              <img src={codeModalCourse.cover_url} alt={codeModalCourse.title} className="w-full h-36 object-cover rounded-2xl border border-slate-200 dark:border-slate-800" />
            )}

            <div>
              <label className="block text-xs font-bold mb-1.5">أدخل كود التفعيل</label>
              <input
                required
                dir="ltr"
                value={activationCode}
                onChange={(e) => setActivationCode(e.target.value)}
                placeholder="مثال: Dah4829103"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-center text-base font-black tracking-wider focus:border-indigo-500 outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setCodeModalCourse(null)} className="px-4 py-2.5 rounded-xl border text-xs font-bold">
                إلغاء
              </button>
              <button
                type="submit"
                disabled={redeeming || !activationCode.trim()}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 text-white font-extrabold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {redeeming && <Loader2 className="w-4 h-4 animate-spin" />}
                تفعيل الاشتراك الآن
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Floating Support Chat & FAQ Widget (العلامة العائمة لدعم المنصة) */}
      <FloatingSupportWidget />
    </div>
  );
}
