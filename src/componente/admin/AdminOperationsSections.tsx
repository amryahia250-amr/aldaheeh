import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  KeyRound,
  Loader2,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  Settings,
  ShieldCheck,
  Star,
  Ticket,
  Trash2,
  Upload,
  MessageSquare,
  Palette,
  Smartphone,
  Headphones,
  Sparkles,
} from 'lucide-react';
import { apiRequest, uploadFileAsAdmin } from '../../lib/api';
import { GRADES, getGradeLabel, formatDateAr, exportRowsToExcelCSV } from '../../lib/constants';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../Toast';
import { SimpleBarChart } from '../Charts';
import BrandLogo from '../BrandLogo';
import PhysicsBackground from '../PhysicsBackground';

export default function AdminOperationsSections({
  section,
  courses,
  students,
  settings,
  overviewCharts,
  onRefresh,
  initialSubTab = 'subs',
}: {
  section: 'announcements' | 'subscriptions' | 'reports' | 'settings' | 'admin_account';
  courses: any[];
  students: any[];
  settings: any;
  overviewCharts: any;
  onRefresh: () => void;
  initialSubTab?: 'subs' | 'codes';
}) {
  const { user, setUser } = useAuth();
  const { refreshBranding } = useTheme();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Announcements
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [annForm, setAnnForm] = useState({
    title: '',
    body: '',
    target_type: 'all',
    target_grade: '3rd',
    target_student_id: '',
    priority: 'normal',
    publish_at: '',
    expires_at: '',
    is_active: true,
  });

  // Subscriptions & Codes
  const [subTab, setSubTab] = useState<'subs' | 'codes'>(initialSubTab);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [codes, setCodes] = useState<any[]>([]);
  const [subForm, setSubForm] = useState({
    course_id: '',
    mode: 'student' as 'student' | 'grade',
    student_id: '',
    target_grade: '3rd',
    starts_at: '',
    ends_at: '',
  });
  const [codeForm, setCodeForm] = useState({
    course_id: '',
    grade: '',
    quantity: 5,
    max_uses: 1,
    duration_days: 30,
    expires_at: '',
    prefix: 'Dah',
  });

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Reports, Reviews, Support & Logs
  const [reviews, setReviews] = useState<any[]>([]);
  const [supportReqs, setSupportReqs] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);

  // Platform Settings Form
  const [setForm, setSetForm] = useState<any>({
    platform_name: 'الدحيح',
    platform_subtitle: 'منصة الدحيح التعليمية – الفيزياء للثانوية العامة',
    teacher_name: '',
    teacher_bio: '',
    teacher_image_url: '',
    logo_url: '',
    hero_image_url: '',
    primary_color: '#4f46e5',
    accent_color: '#06b6d4',
    bg_color_start: '#0f172a',
    bg_color_mid: '#1e1b4b',
    bg_color_end: '#083344',
    bg_symbols_enabled: true,
    bg_symbols_opacity: 16,
    contact_phone: '',
    whatsapp_number: '',
    contact_email: '',
    address: '',
    facebook_url: '',
    youtube_url: '',
    telegram_url: '',
    instagram_url: '',
    registration_enabled: true,
    exam_show_answers_default: true,
    notifications_enabled: true,
    max_student_devices: 2,
    device_limit_mode: 'block',
    support_chat_enabled: true,
    support_chat_closed_message: 'شات الدعم الفني مغلق حالياً من قِبل إدارة منصة الدحيح. يرجى المحاولة لاحقاً.',
  });

  // Admin Account Form
  const [adminProfile, setAdminProfile] = useState({
    full_name: user?.full_name || 'إدارة منصة الدحيح',
    phone: user?.phone || '',
  });
  const [adminPw, setAdminPw] = useState({ current_password: '', new_password: '', confirm_password: '' });

  useEffect(() => {
    if (settings) {
      setSetForm((prev: any) => ({ ...prev, ...settings }));
    }
  }, [settings]);

  const loadSectionData = useCallback(async () => {
    if (section === 'settings' || section === 'admin_account') return;
    setLoading(true);
    try {
      if (section === 'announcements') {
        const res = await apiRequest<{ announcements: any[] }>('/api/admin-manage?resource=announcements');
        setAnnouncements(res.announcements || []);
      } else if (section === 'subscriptions') {
        const [sRes, cRes] = await Promise.all([
          apiRequest<{ subscriptions: any[] }>('/api/admin-manage?resource=subscriptions'),
          apiRequest<{ codes: any[] }>('/api/admin-manage?resource=codes'),
        ]);
        setSubscriptions(sRes.subscriptions || []);
        setCodes(cRes.codes || []);
      } else if (section === 'reports') {
        const [revRes, supRes, logRes] = await Promise.all([
          apiRequest<{ reviews: any[] }>('/api/admin-manage?resource=reviews'),
          apiRequest<{ requests: any[] }>('/api/admin-manage?resource=support'),
          apiRequest<{ logs: any[] }>('/api/admin-manage?resource=logs'),
        ]);
        setReviews(revRes.reviews || []);
        setSupportReqs(supRes.requests || []);
        setLogs(logRes.logs || []);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [section, showToast]);

  useEffect(() => {
    loadSectionData();
  }, [loadSectionData]);

  // =================== ANNOUNCEMENTS ===================
  if (section === 'announcements') {
    const createAnnouncement = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      try {
        await apiRequest('/api/admin-manage', {
          method: 'POST',
          body: {
            resource: 'announcements',
            ...annForm,
            target_grade: annForm.target_type === 'grade' ? annForm.target_grade : null,
            target_student_id: annForm.target_type === 'student' ? Number(annForm.target_student_id) : null,
            publish_at: annForm.publish_at || null,
            expires_at: annForm.expires_at || null,
          },
        });
        showToast('تم نشر الإعلان بنجاح', 'success');
        setAnnForm({ title: '', body: '', target_type: 'all', target_grade: '3rd', target_student_id: '', priority: 'normal', publish_at: '', expires_at: '', is_active: true });
        loadSectionData();
      } catch (err: any) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
    };

    const toggleAnn = async (a: any) => {
      await apiRequest('/api/admin-manage', { method: 'PUT', body: { resource: 'announcements', id: a.id, is_active: !a.is_active } });
      showToast(a.is_active ? 'تم إيقاف الإعلان' : 'تم تفعيل الإعلان', 'success');
      loadSectionData();
    };

    const deleteAnn = async (id: number) => {
      if (!window.confirm('حذف هذا الإعلان؟')) return;
      await apiRequest('/api/admin-manage', { method: 'DELETE', body: { resource: 'announcements', id } });
      showToast('تم حذف الإعلان', 'success');
      loadSectionData();
    };

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-black">إدارة الإعلانات</h2>
          <p className="text-sm text-slate-500">إرسال إعلانات وتنبيهات موجهة لجميع الطلاب أو صف معين أو طالب محدد</p>
        </div>

        <form onSubmit={createAnnouncement} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">عنوان الإعلان *</label>
              <input
                required
                value={annForm.title}
                onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                placeholder="مثال: موعد الامتحان الشامل الأسبوع القادم"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الأهمية</label>
              <select
                value={annForm.priority}
                onChange={(e) => setAnnForm({ ...annForm, priority: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              >
                <option value="normal">عادي</option>
                <option value="important">مهم</option>
                <option value="urgent">عاجل</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">توجيه الإعلان إلى</label>
              <select
                value={annForm.target_type}
                onChange={(e) => setAnnForm({ ...annForm, target_type: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              >
                <option value="all">جميع الطلاب</option>
                <option value="grade">صف دراسي محدد</option>
                <option value="student">طالب محدد</option>
              </select>
            </div>
            {annForm.target_type === 'grade' && (
              <div>
                <label className="block text-xs font-bold mb-1">اختر الصف</label>
                <select
                  value={annForm.target_grade}
                  onChange={(e) => setAnnForm({ ...annForm, target_grade: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                >
                  {GRADES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                </select>
              </div>
            )}
            {annForm.target_type === 'student' && (
              <div>
                <label className="block text-xs font-bold mb-1">اختر الطالب</label>
                <select
                  required
                  value={annForm.target_student_id}
                  onChange={(e) => setAnnForm({ ...annForm, target_student_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                >
                  <option value="">اختر طالباً...</option>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.phone})</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold mb-1">تاريخ النشر (اختياري)</label>
              <input
                type="datetime-local"
                value={annForm.publish_at}
                onChange={(e) => setAnnForm({ ...annForm, publish_at: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold mb-1">نص الإعلان *</label>
              <textarea
                required
                rows={3}
                value={annForm.body}
                onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none"
              />
            </div>
          </div>
          <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm">
            نشر الإعلان
          </button>
        </form>

        <div className="space-y-3">
          {loading ? (
            <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-500" /></div>
          ) : announcements.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
              لا توجد إعلانات مضافة بعد.
            </div>
          ) : (
            announcements.map((a) => (
              <div key={a.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm">{a.title}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-500">
                      {a.target_type === 'all' ? 'الجميع' : a.target_type === 'grade' ? getGradeLabel(a.target_grade) : `طالب #${a.target_student_id}`}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${a.is_active ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/15 text-slate-500'}`}>
                      {a.is_active ? 'نشط' : 'متوقف'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{a.body}</p>
                  <div className="text-[11px] text-slate-400">{formatDateAr(a.created_at)}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button onClick={() => toggleAnn(a)} className="p-2 rounded-lg bg-amber-500/10 text-amber-500">
                    {a.is_active ? <PauseCircle className="w-4 h-4" /> : <PlayCircle className="w-4 h-4" />}
                  </button>
                  <button onClick={() => deleteAnn(a.id)} className="p-2 rounded-lg bg-rose-500/10 text-rose-500">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // =================== SUBSCRIPTIONS & CODES ===================
  if (section === 'subscriptions') {
    const addSub = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      try {
        await apiRequest('/api/admin-manage', {
          method: 'POST',
          body: {
            resource: 'subscriptions',
            course_id: Number(subForm.course_id),
            student_id: subForm.mode === 'student' ? Number(subForm.student_id) : null,
            target_grade: subForm.mode === 'grade' ? subForm.target_grade : null,
            starts_at: subForm.starts_at || null,
            ends_at: subForm.ends_at || null,
          },
        });
        showToast('تمت إتاحة الكورس بنجاح', 'success');
        loadSectionData();
      } catch (err: any) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
    };

    const generateCodes = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      try {
        await apiRequest('/api/admin-manage', {
          method: 'POST',
          body: { resource: 'codes', ...codeForm, course_id: Number(codeForm.course_id) },
        });
        showToast('تم توليد أكواد التفعيل بنجاح', 'success');
        loadSectionData();
      } catch (err: any) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
    };

    const updateSubStatus = async (id: number, status: string) => {
      await apiRequest('/api/admin-manage', { method: 'PUT', body: { resource: 'subscriptions', id, status } });
      showToast('تم تحديث حالة الاشتراك', 'success');
      loadSectionData();
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black">إدارة الاشتراكات والصلاحيات وأكواد التفعيل</h2>
            <p className="text-sm text-slate-500">التحكم الدقيق في إتاحة الكورسات للطلاب والصفوف وإنشاء أكواد التفعيل</p>
          </div>
          <div className="flex gap-2 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            <button onClick={() => setSubTab('subs')} className={`px-4 py-2 rounded-lg text-xs font-bold ${subTab === 'subs' ? 'bg-indigo-600 text-white' : ''}`}>
              الاشتراكات والإتاحة ({subscriptions.length})
            </button>
            <button onClick={() => setSubTab('codes')} className={`px-4 py-2 rounded-lg text-xs font-bold ${subTab === 'codes' ? 'bg-indigo-600 text-white' : ''}`}>
              أكواد التفعيل ({codes.length})
            </button>
          </div>
        </div>

        {subTab === 'subs' ? (
          <>
            <form onSubmit={addSub} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="font-extrabold text-base">إتاحة كورس لطالب أو لصف دراسي كامل</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">الكورس *</label>
                  <select required value={subForm.course_id} onChange={(e) => setSubForm({ ...subForm, course_id: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                    <option value="">اختر الكورس...</option>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">نوع الإتاحة</label>
                  <select value={subForm.mode} onChange={(e) => setSubForm({ ...subForm, mode: e.target.value as any })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                    <option value="student">طالب محدد</option>
                    <option value="grade">صف دراسي كامل</option>
                  </select>
                </div>
                {subForm.mode === 'student' ? (
                  <div>
                    <label className="block text-xs font-bold mb-1">الطالب *</label>
                    <select required value={subForm.student_id} onChange={(e) => setSubForm({ ...subForm, student_id: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                      <option value="">اختر طالباً...</option>
                      {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.phone})</option>)}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold mb-1">الصف الدراسي *</label>
                    <select value={subForm.target_grade} onChange={(e) => setSubForm({ ...subForm, target_grade: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                      {GRADES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold mb-1">تاريخ الانتهاء (اختياري)</label>
                  <input type="datetime-local" value={subForm.ends_at} onChange={(e) => setSubForm({ ...subForm, ends_at: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs" />
                </div>
              </div>
              <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm">تفعيل الإتاحة</button>
            </form>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              {subscriptions.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">لا توجد اشتراكات مسجلة بعد.</div>
              ) : (
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs">
                    <tr>
                      <th className="p-3.5">الكورس</th>
                      <th className="p-3.5">المستفيد</th>
                      <th className="p-3.5">الحالة</th>
                      <th className="p-3.5">الانتهاء</th>
                      <th className="p-3.5">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {subscriptions.map((sub) => (
                      <tr key={sub.id}>
                        <td className="p-3.5 font-bold">{sub.course_title}</td>
                        <td className="p-3.5 text-xs">
                          {sub.student_name ? `${sub.student_name} (${sub.student_phone})` : `صف: ${getGradeLabel(sub.target_grade)}`}
                        </td>
                        <td className="p-3.5">
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${sub.status === 'active' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
                            {sub.status === 'active' ? 'نشط' : 'متوقف'}
                          </span>
                        </td>
                        <td className="p-3.5 text-xs text-slate-500">{sub.ends_at ? formatDateAr(sub.ends_at) : 'مفتوح'}</td>
                        <td className="p-3.5 flex gap-1.5">
                          <button onClick={() => updateSubStatus(sub.id, sub.status === 'active' ? 'paused' : 'active')} className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-500 text-xs font-bold">
                            {sub.status === 'active' ? 'إيقاف' : 'تفعيل'}
                          </button>
                          <button
                            onClick={async () => {
                              await apiRequest('/api/admin-manage', { method: 'DELETE', body: { resource: 'subscriptions', id: sub.id } });
                              showToast('تم إلغاء الاشتراك', 'success');
                              loadSectionData();
                            }}
                            className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        ) : (
          <>
            <form onSubmit={generateCodes} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-extrabold text-base flex items-center gap-2"><Ticket className="w-5 h-5 text-indigo-500" /> إنشاء أكواد تفعيل جديدة</h3>
                {codes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      exportRowsToExcelCSV(
                        `أكواد-تفعيل-الدحيح-${new Date().toISOString().slice(0, 10)}.csv`,
                        ['الكود', 'الكورس', 'الصف', 'الاستخدام', 'الحد الأقصى', 'المدة (أيام)', 'الحالة', 'تاريخ الإنشاء'],
                        codes.map((c) => [
                          c.code,
                          c.course_title,
                          c.grade ? getGradeLabel(c.grade) : 'جميع الصفوف',
                          c.used_count || 0,
                          c.max_uses || 1,
                          c.duration_days || 'مفتوح',
                          c.is_active ? 'مفعل' : 'متوقف',
                          formatDateAr(c.created_at),
                        ])
                      );
                      showToast('تم تصدير الأكواد بصيغة Excel بنجاح', 'success');
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> تصدير الأكواد Excel
                  </button>
                )}
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3.5">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-bold mb-1">الكورس *</label>
                  <select required value={codeForm.course_id} onChange={(e) => setCodeForm({ ...codeForm, course_id: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                    <option value="">اختر الكورس...</option>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">الصف المسموح</label>
                  <select value={codeForm.grade} onChange={(e) => setCodeForm({ ...codeForm, grade: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold">
                    <option value="">كل الصفوف</option>
                    {GRADES.map((g) => <option key={g.id} value={g.id}>{g.short}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">عدد الأكواد</label>
                  <input type="number" min={1} max={50} value={codeForm.quantity} onChange={(e) => setCodeForm({ ...codeForm, quantity: Number(e.target.value) })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">مرات الاستخدام</label>
                  <input type="number" min={1} max={100} value={codeForm.max_uses} onChange={(e) => setCodeForm({ ...codeForm, max_uses: Number(e.target.value) })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">المدة بالأيام</label>
                  <input type="number" min={1} value={codeForm.duration_days} onChange={(e) => setCodeForm({ ...codeForm, duration_days: Number(e.target.value) })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-bold mb-1">البادئة (3 حروف إنجليزية: الأول كبير والثانيان صغيران)</label>
                  <input
                    dir="ltr"
                    maxLength={3}
                    value={codeForm.prefix}
                    onChange={(e) => setCodeForm({ ...codeForm, prefix: e.target.value.replace(/[^A-Za-z]/g, '').slice(0, 3) })}
                    placeholder="Dah"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono text-right"
                  />
                  <div className="text-[10px] text-slate-400 mt-1">صيغة الكود الناتج: 3 حروف + 7 أرقام بدون شرطة (مثال: Dah4829103)</div>
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-bold mb-1">تاريخ انتهاء صلاحية الكود (اختياري)</label>
                  <input type="datetime-local" value={codeForm.expires_at} onChange={(e) => setCodeForm({ ...codeForm, expires_at: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs" />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button type="submit" disabled={busy} className="px-6 py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 text-white font-extrabold text-sm inline-flex items-center gap-2">
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  إنشاء أكواد التفعيل
                </button>
                {codes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(codes.filter((c) => c.is_active).map((c) => c.code).join('\n'));
                      showToast('تم نسخ جميع الأكواد المفعّلة', 'info');
                    }}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> نسخ كل الأكواد
                  </button>
                )}
              </div>
            </form>

            {codes.length === 0 ? (
              <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
                لا توجد أكواد تفعيل منشأة بعد. اختر الكورس واضغط «إنشاء أكواد التفعيل».
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {codes.map((c) => (
                  <div key={c.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-sm text-indigo-600 dark:text-cyan-400">{c.code}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${c.is_active ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>
                          {c.is_active ? 'مفعل' : 'متوقف'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {c.course_title} • استخدام {c.used_count}/{c.max_uses} {c.duration_days ? `• ${c.duration_days} يوم` : ''}
                      </div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(c.code);
                          showToast('تم نسخ الكود', 'info');
                        }}
                        title="نسخ الكود"
                        className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={async () => {
                          await apiRequest('/api/admin-manage', { method: 'PUT', body: { resource: 'codes', id: c.id, is_active: !c.is_active } });
                          showToast(c.is_active ? 'تم إيقاف الكود' : 'تم تفعيل الكود', 'success');
                          loadSectionData();
                        }}
                        title={c.is_active ? 'إيقاف الكود' : 'تفعيل الكود'}
                        className="p-2 rounded-lg bg-amber-500/10 text-amber-500"
                      >
                        {c.is_active ? <PauseCircle className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={async () => {
                          await apiRequest('/api/admin-manage', { method: 'DELETE', body: { resource: 'codes', id: c.id } });
                          loadSectionData();
                        }}
                        title="حذف الكود"
                        className="p-2 rounded-lg bg-rose-500/10 text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // =================== REPORTS, REVIEWS, SUPPORT, LOGS & BACKUP ===================
  if (section === 'reports') {
    const downloadBackup = async () => {
      setBusy(true);
      try {
        const snapshot = await apiRequest('/api/admin-manage?resource=backup');
        const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `edahih-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('تم تحميل النسخة الاحتياطية الكاملة لقاعدة البيانات بنجاح', 'success');
        loadSectionData();
      } catch (err: any) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black">التقارير والإحصائيات وسجل النشاط والنسخ الاحتياطي</h2>
            <p className="text-sm text-slate-500">تحليلات المنصة، اعتماد تقييمات الطلاب، طلبات استعادة كلمات المرور والدعم، والنسخ الاحتياطي</p>
          </div>
          <button
            onClick={downloadBackup}
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
            تحميل نسخة احتياطية JSON
          </button>
        </div>

        {/* Charts */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h3 className="font-extrabold text-sm mb-4">توزيع الطلاب حسب الصف الدراسي</h3>
            <SimpleBarChart data={overviewCharts?.students_by_grade || []} unit=" طالب" />
          </div>
          <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h3 className="font-extrabold text-sm mb-4">توزيع الكورسات حسب الصف الدراسي</h3>
            <SimpleBarChart data={overviewCharts?.courses_by_grade || []} unit=" كورس" />
          </div>
        </div>

        {/* Support & Password Reset Requests */}
        <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="font-extrabold text-base flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-cyan-500" />
            طلبات الدعم الفني واستعادة كلمة المرور ({supportReqs.length})
          </h3>
          {supportReqs.length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد طلبات دعم أو استعادة كلمة مرور حالياً.</p>
          ) : (
            <div className="space-y-3">
              {supportReqs.map((req) => (
                <div key={req.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${req.request_type === 'password_reset' ? 'bg-amber-500/15 text-amber-500' : 'bg-indigo-500/15 text-indigo-500'}`}>
                        {req.request_type === 'password_reset' ? 'استعادة كلمة مرور' : 'دعم فني'}
                      </span>
                      <span className="font-bold text-sm">{req.full_name || 'زائر'} ({req.phone})</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{req.message}</p>
                    {req.reset_code && (
                      <div className="text-xs font-mono font-black text-emerald-500">كود إعادة التعيين الصادر: {req.reset_code}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {req.request_type === 'password_reset' && req.status === 'pending' && (
                      <button
                        onClick={async () => {
                          await apiRequest('/api/admin-manage', {
                            method: 'PUT',
                            body: { resource: 'support', id: req.id, generate_reset_code: true },
                          });
                          showToast('تم إصدار كود إعادة التعيين بنجاح', 'success');
                          loadSectionData();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-black"
                      >
                        إصدار كود تعيين
                      </button>
                    )}
                    {req.status === 'pending' && (
                      <button
                        onClick={async () => {
                          await apiRequest('/api/admin-manage', { method: 'PUT', body: { resource: 'support', id: req.id, status: 'resolved' } });
                          showToast('تم إغلاق الطلب كمُعالج', 'success');
                          loadSectionData();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs font-bold"
                      >
                        تم الحل
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Student Reviews Approval */}
        <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="font-extrabold text-base flex items-center gap-2">
            <Star className="w-5 h-5 text-amber-400" />
            مراجعة واعتماد آراء الطلاب للصفحة الرئيسية ({reviews.length})
          </h3>
          {reviews.length === 0 ? (
            <p className="text-xs text-slate-500">لم يرسل الطلاب أي تقييمات بعد.</p>
          ) : (
            <div className="space-y-3">
              {reviews.map((r) => (
                <div key={r.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm">{r.student_name} • {r.rating}/5 نجوم</div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{r.comment}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={async () => {
                        await apiRequest('/api/admin-manage', { method: 'PUT', body: { resource: 'reviews', id: r.id, is_approved: !r.is_approved } });
                        showToast(r.is_approved ? 'تم إخفاء التقييم' : 'تم اعتماد التقييم ونشره بالرئيسية', 'success');
                        loadSectionData();
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${r.is_approved ? 'bg-amber-500/15 text-amber-500' : 'bg-emerald-600 text-white'}`}
                    >
                      {r.is_approved ? 'إخفاء' : 'اعتماد ونشر'}
                    </button>
                    <button
                      onClick={async () => {
                        await apiRequest('/api/admin-manage', { method: 'DELETE', body: { resource: 'reviews', id: r.id } });
                        loadSectionData();
                      }}
                      className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Admin Activity Log */}
        <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="font-extrabold text-base flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-500" />
            سجل النشاط الإداري (آخر العمليات)
          </h3>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد عمليات مسجلة بعد.</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {logs.map((l) => (
                <div key={l.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-extrabold text-indigo-500">{l.action}</span>
                    <span className="text-slate-600 dark:text-slate-300 mr-2">{l.details}</span>
                  </div>
                  <span className="text-slate-400 shrink-0">{formatDateAr(l.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =================== PLATFORM SETTINGS ===================
  if (section === 'settings') {
    const saveSettings = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      try {
        await apiRequest('/api/admin-manage', {
          method: 'PUT',
          body: { resource: 'settings', ...setForm },
        });
        await refreshBranding();
        showToast('تم حفظ إعدادات منصة الدحيح وتطبيق الألوان والشعار بنجاح', 'success');
        onRefresh();
      } catch (err: any) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
    };

    return (
      <form onSubmit={saveSettings} className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-2xl font-black">إعدادات منصة الدحيح والهوية البصرية</h2>
            <p className="text-sm text-slate-500">التحكم في بيانات المدرس والشعار والصور ومعلومات التواصل والتسجيل</p>
          </div>
          <button type="submit" disabled={busy} className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm flex items-center gap-2">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            حفظ جميع الإعدادات
          </button>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-extrabold text-base">الهوية والمدرس</h3>
            <div>
              <label className="block text-xs font-bold mb-1">اسم المنصة</label>
              <input value={setForm.platform_name || ''} onChange={(e) => setSetForm({ ...setForm, platform_name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الوصف الفرعي</label>
              <input value={setForm.platform_subtitle || ''} onChange={(e) => setSetForm({ ...setForm, platform_subtitle: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">اسم المدرس</label>
              <input value={setForm.teacher_name || ''} onChange={(e) => setSetForm({ ...setForm, teacher_name: e.target.value })} placeholder="أ. / م. ..." className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">النبذة التعريفية للمدرس والمنصة</label>
              <textarea rows={3} value={setForm.teacher_bio || ''} onChange={(e) => setSetForm({ ...setForm, teacher_bio: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none" />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">صورة المدرس (تظهر في الصفحة الرئيسية)</label>
              <div className="flex gap-2">
                <input
                  value={setForm.teacher_image_url || ''}
                  onChange={(e) => setSetForm({ ...setForm, teacher_image_url: e.target.value })}
                  placeholder="رابط صورة المدرس أو ارفع صورة..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
                <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 text-xs font-bold flex items-center gap-1 shrink-0">
                  <Upload className="w-4 h-4" /> رفع صورة
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const res = await uploadFileAsAdmin(f, 'branding');
                        setSetForm((p: any) => ({ ...p, teacher_image_url: res.url }));
                        showToast('تم رفع صورة المدرس بنجاح — اضغط حفظ لتطبيقها', 'success');
                      } catch (err: any) {
                        showToast(err.message, 'error');
                      }
                    }}
                  />
                </label>
                {setForm.teacher_image_url && (
                  <button
                    type="button"
                    onClick={() => setSetForm((p: any) => ({ ...p, teacher_image_url: '' }))}
                    className="px-2.5 py-2 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-bold"
                  >
                    حذف
                  </button>
                )}
              </div>
              {setForm.teacher_image_url && (
                <img
                  src={setForm.teacher_image_url}
                  alt="معاينة صورة المدرس"
                  className="mt-2 h-28 w-28 rounded-2xl object-cover border border-slate-200 dark:border-slate-700"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">رابط الشعار أو رفع شعار</label>
              <div className="flex gap-2">
                <input value={setForm.logo_url || ''} onChange={(e) => setSetForm({ ...setForm, logo_url: e.target.value })} placeholder="رابط الشعار أو ارفع صورة" className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
                <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-indigo-500/15 text-indigo-500 text-xs font-bold flex items-center gap-1 shrink-0">
                  <Upload className="w-4 h-4" /> رفع
                  <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const res = await uploadFileAsAdmin(f, 'branding');
                      setSetForm((p: any) => ({ ...p, logo_url: res.url }));
                      showToast('تم رفع الشعار بنجاح — اضغط حفظ لتطبيقه', 'success');
                    } catch (err: any) {
                      showToast(err.message, 'error');
                    }
                  }} />
                </label>
                {setForm.logo_url && (
                  <button
                    type="button"
                    onClick={() => setSetForm((p: any) => ({ ...p, logo_url: '' }))}
                    className="px-2.5 py-2 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-bold"
                  >
                    حذف
                  </button>
                )}
              </div>
            </div>

            {/* Colors & Live Logo Preview */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-extrabold text-sm flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-indigo-500" />
                  التحكم في ألوان وشعار المنصة
                </h4>
                <div className="flex items-center gap-1.5">
                  {[
                    { p: '#4f46e5', a: '#06b6d4', name: 'فيزياء كوني' },
                    { p: '#2563eb', a: '#10b981', name: 'أزرق زمردي' },
                    { p: '#7c3aed', a: '#ec4899', name: 'بنفسجي طيفي' },
                    { p: '#0f766e', a: '#f59e0b', name: 'ليزري ذهبي' },
                  ].map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      title={preset.name}
                      onClick={() => setSetForm({ ...setForm, primary_color: preset.p, accent_color: preset.a })}
                      className="w-6 h-6 rounded-full border-2 border-white dark:border-slate-800 shadow-xs"
                      style={{ backgroundImage: `linear-gradient(135deg, ${preset.p}, ${preset.a})` }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">اللون الأساسي</label>
                  <div className="flex items-center gap-2 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700">
                    <input
                      type="color"
                      value={setForm.primary_color || '#4f46e5'}
                      onChange={(e) => setSetForm({ ...setForm, primary_color: e.target.value })}
                      className="w-9 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                    />
                    <input
                      dir="ltr"
                      value={setForm.primary_color || '#4f46e5'}
                      onChange={(e) => setSetForm({ ...setForm, primary_color: e.target.value })}
                      className="w-full bg-transparent text-xs font-mono outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">اللون الثانوي</label>
                  <div className="flex items-center gap-2 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700">
                    <input
                      type="color"
                      value={setForm.accent_color || '#06b6d4'}
                      onChange={(e) => setSetForm({ ...setForm, accent_color: e.target.value })}
                      className="w-9 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                    />
                    <input
                      dir="ltr"
                      value={setForm.accent_color || '#06b6d4'}
                      onChange={(e) => setSetForm({ ...setForm, accent_color: e.target.value })}
                      className="w-full bg-transparent text-xs font-mono outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <BrandLogo
                  logoUrl={setForm.logo_url}
                  size="sm"
                  showSubtitle
                  subtitle={setForm.platform_subtitle || 'معاينة فورية للشعار والألوان'}
                  primaryColor={setForm.primary_color}
                  accentColor={setForm.accent_color}
                />
                <span className="text-[11px] font-bold text-slate-500">معاينة حية</span>
              </div>
            </div>

            {/* Platform Gradient Background + Physics Symbols Settings */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold text-sm flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-cyan-500" />
                  خلفية المنصة (ألوان متدرجة + رموز الفيزياء)
                </h4>
                <div className="flex items-center gap-1.5">
                  {[
                    { name: 'الفضاء الكمي', s: '#0f172a', m: '#1e1b4b', e: '#083344' },
                    { name: 'المجال المغناطيسي', s: '#0c1445', m: '#3b0764', e: '#0f172a' },
                    { name: 'الطيف الليزري', s: '#042f2e', m: '#0f172a', e: '#1e3a8a' },
                    { name: 'الأشعة الكهرومغناطيسية', s: '#1e1b4b', m: '#4c1d95', e: '#155e75' },
                  ].map((g) => (
                    <button
                      key={g.name}
                      type="button"
                      title={g.name}
                      onClick={() =>
                        setSetForm({ ...setForm, bg_color_start: g.s, bg_color_mid: g.m, bg_color_end: g.e })
                      }
                      className="w-6 h-6 rounded-full border-2 border-white dark:border-slate-800 shadow-xs"
                      style={{ backgroundImage: `linear-gradient(135deg, ${g.s}, ${g.m}, ${g.e})` }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { key: 'bg_color_start', label: 'لون البداية', def: '#0f172a' },
                  { key: 'bg_color_mid', label: 'اللون الأوسط', def: '#1e1b4b' },
                  { key: 'bg_color_end', label: 'لون النهاية', def: '#083344' },
                ].map((c) => (
                  <div key={c.key}>
                    <label className="block text-[11px] font-bold mb-1">{c.label}</label>
                    <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700">
                      <input
                        type="color"
                        value={setForm[c.key] || c.def}
                        onChange={(e) => setSetForm({ ...setForm, [c.key]: e.target.value })}
                        className="w-7 h-7 rounded-md cursor-pointer bg-transparent border-0 shrink-0"
                      />
                      <input
                        dir="ltr"
                        value={setForm[c.key] || c.def}
                        onChange={(e) => setSetForm({ ...setForm, [c.key]: e.target.value })}
                        className="w-full bg-transparent text-[11px] font-mono outline-none min-w-0"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={setForm.bg_symbols_enabled !== false}
                    onChange={(e) => setSetForm({ ...setForm, bg_symbols_enabled: e.target.checked })}
                  />
                  إظهار رموز ومعادلات الفيزياء (ذرات، موجات، E=mc²، V=IR)
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">وضوح الرموز: {setForm.bg_symbols_opacity ?? 16}%</span>
                  <input
                    type="range"
                    min={6}
                    max={35}
                    value={setForm.bg_symbols_opacity ?? 16}
                    onChange={(e) => setSetForm({ ...setForm, bg_symbols_opacity: Number(e.target.value) })}
                    className="w-24 accent-indigo-600"
                  />
                </div>
              </div>

              {/* Live Contained Preview of Gradient + Physics Symbols */}
              <PhysicsBackground
                contained
                previewColors={{
                  start: setForm.bg_color_start || '#0f172a',
                  mid: setForm.bg_color_mid || '#1e1b4b',
                  end: setForm.bg_color_end || '#083344',
                }}
                previewSymbols={setForm.bg_symbols_enabled !== false}
                previewOpacity={setForm.bg_symbols_opacity ?? 16}
              />
            </div>
          </div>

          <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-extrabold text-base">التواصل والشبكات الاجتماعية والنظام</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">رقم الهاتف</label>
                <input value={setForm.contact_phone || ''} onChange={(e) => setSetForm({ ...setForm, contact_phone: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">واتساب</label>
                <input value={setForm.whatsapp_number || ''} onChange={(e) => setSetForm({ ...setForm, whatsapp_number: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">البريد الإلكتروني</label>
                <input value={setForm.contact_email || ''} onChange={(e) => setSetForm({ ...setForm, contact_email: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">العنوان</label>
                <input value={setForm.address || ''} onChange={(e) => setSetForm({ ...setForm, address: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">رابط فيسبوك</label>
                <input value={setForm.facebook_url || ''} onChange={(e) => setSetForm({ ...setForm, facebook_url: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">رابط يوتيوب</label>
                <input value={setForm.youtube_url || ''} onChange={(e) => setSetForm({ ...setForm, youtube_url: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">رابط تيليجرام</label>
                <input value={setForm.telegram_url || ''} onChange={(e) => setSetForm({ ...setForm, telegram_url: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">رابط إنستجرام</label>
                <input value={setForm.instagram_url || ''} onChange={(e) => setSetForm({ ...setForm, instagram_url: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h4 className="font-extrabold text-sm flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-cyan-500" />
                التحكم في عدد أجهزة الطلاب
              </h4>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">الحد الأقصى للأجهزة لكل طالب</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={setForm.max_student_devices ?? 2}
                    onChange={(e) => setSetForm({ ...setForm, max_student_devices: Math.max(1, Number(e.target.value) || 1) })}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">عند تجاوز الحد المسموح</label>
                  <select
                    value={setForm.device_limit_mode || 'block'}
                    onChange={(e) => setSetForm({ ...setForm, device_limit_mode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="block">منع تسجيل الدخول الجديد</option>
                    <option value="evict_oldest">فصل أقدم جهاز تلقائياً</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <h4 className="font-extrabold text-sm flex items-center gap-1.5">
                <Headphones className="w-4 h-4 text-emerald-500" />
                التحكم في شات الدعم الفني
              </h4>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(setForm.support_chat_enabled)}
                  onChange={(e) => setSetForm({ ...setForm, support_chat_enabled: e.target.checked })}
                />
                فتح شات المراسلة المباشرة مع دعم المنصة للطلاب
              </label>
              <div>
                <label className="block text-[11px] font-bold mb-1 text-slate-500">رسالة الإغلاق عند غلق الشات</label>
                <input
                  value={setForm.support_chat_closed_message || ''}
                  onChange={(e) => setSetForm({ ...setForm, support_chat_closed_message: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs font-bold">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={Boolean(setForm.registration_enabled)} onChange={(e) => setSetForm({ ...setForm, registration_enabled: e.target.checked })} />
                السماح بتسجيل حسابات طلاب جدد
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={Boolean(setForm.exam_show_answers_default)} onChange={(e) => setSetForm({ ...setForm, exam_show_answers_default: e.target.checked })} />
                إظهار الإجابات الصحيحة بعد التسليم كإعداد افتراضي للامتحانات
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={Boolean(setForm.notifications_enabled)} onChange={(e) => setSetForm({ ...setForm, notifications_enabled: e.target.checked })} />
                تفعيل إشعارات وإعلانات المنصة
              </label>
            </div>
          </div>
        </div>
      </form>
    );
  }

  // =================== ADMIN ACCOUNT SETTINGS ===================
  const saveAdminProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ user: any; message: string }>('/api/auth', {
        method: 'PUT',
        body: { action: 'update-profile', ...adminProfile },
      });
      setUser(res.user);
      showToast(res.message, 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const changeAdminPw = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth', {
        method: 'PUT',
        body: { action: 'change-password', ...adminPw },
      });
      showToast(res.message, 'success');
      setAdminPw({ current_password: '', new_password: '', confirm_password: '' });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-2xl font-black">إعدادات حساب الإدارة الرئيسي</h2>
        <p className="text-sm text-slate-500">إدارة بيانات المالك الوحيد وتغيير كلمة المرور المشفرة بأمان</p>
      </div>

      <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-3">
        <ShieldCheck className="w-5 h-5 shrink-0" />
        <span>حساب الإدارة معزول تماماً عن قائمة الطلاب، ومحمي بصلاحيات RBAC مفروضة على الخادم وكلمة مرور مشفرة بـ Scrypt Hash.</span>
      </div>

      <form onSubmit={saveAdminProfile} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h3 className="font-extrabold text-base">بيانات حساب المدير</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold mb-1">اسم المدير</label>
            <input required value={adminProfile.full_name} onChange={(e) => setAdminProfile({ ...adminProfile, full_name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">رقم هاتف الدخول للإدارة</label>
            <input required value={adminProfile.phone} onChange={(e) => setAdminProfile({ ...adminProfile, phone: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
          </div>
        </div>
        <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm">حفظ البيانات</button>
      </form>

      <form onSubmit={changeAdminPw} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h3 className="font-extrabold text-base flex items-center gap-2"><Lock className="w-5 h-5 text-amber-500" /> تغيير كلمة مرور الإدارة</h3>
        <div className="grid sm:grid-cols-3 gap-3.5">
          <input type="password" required placeholder="كلمة المرور الحالية" value={adminPw.current_password} onChange={(e) => setAdminPw({ ...adminPw, current_password: e.target.value })} className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
          <input type="password" required placeholder="كلمة المرور الجديدة" value={adminPw.new_password} onChange={(e) => setAdminPw({ ...adminPw, new_password: e.target.value })} className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
          <input type="password" required placeholder="تأكيد الجديدة" value={adminPw.confirm_password} onChange={(e) => setAdminPw({ ...adminPw, confirm_password: e.target.value })} className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
        </div>
        <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm">تحديث كلمة مرور الإدارة</button>
      </form>
    </div>
  );
}
