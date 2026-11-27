import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  DollarSign,
  Edit3,
  Eye,
  FilePlus2,
  FolderSync,
  LayoutGrid,
  List,
  Loader2,
  MoreVertical,
  Plus,
  Search,
  Settings2,
  ShieldAlert,
  Sliders,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Video,
  X,
  RefreshCw,
} from 'lucide-react';
import { apiRequest, uploadFileAsAdmin } from '../../lib/api';
import { GRADES, getGradeLabel, getGradeBadge, formatDateAr, formatShortDateAr } from '../../lib/constants';
import { useToast } from '../Toast';
import RichTextEditor, { sanitizeRichHtml } from '../RichTextEditor';

const STATUS_META: Record<string, { label: string; cls: string }> = {
  published: { label: 'منشورة', cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' },
  hidden: { label: 'مخفية', cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30' },
  draft: { label: 'مسودة', cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' },
  suspended: { label: 'موقوفة', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30' },
};

const EMPTY_FORM = {
  title: '',
  short_description: '',
  description_html: '',
  cover_url: '',
  video_url: '',
  grade: '3rd',
  course_id: '',
  unit_id: '',
  price: 0,
  discount_price: '',
  is_free: false,
  availability_status: 'available',
  access_scope: 'enrolled_only',
  sale_mode: 'single_or_sub',
  status: 'published',
  watch_duration_days: '',
  available_from: '',
  available_until: '',
  show_to_students: true,
  allow_after_subscription_end: false,
  show_price: true,
  show_students_count: true,
  show_description: true,
  sort_order: 0,
};

function ToggleSwitch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
      <div>
        <div className="font-extrabold text-sm">{label}</div>
        {hint && <div className="text-xs text-slate-500 mt-0.5">{hint}</div>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative w-12 h-6 rounded-full transition-colors shrink-0 ${
          checked ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span
          className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'right-6' : 'right-0.5'
          }`}
        />
      </button>
    </div>
  );
}

export default function AdminLecturesSection({
  courses,
  units,
  students,
  initialSubPage = 'list',
}: {
  courses: any[];
  units: any[];
  students: any[];
  initialSubPage?: 'list' | 'add';
}) {
  const { showToast } = useToast();
  const [subPage, setSubPage] = useState<'list' | 'add'>(initialSubPage);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<any>({ ...EMPTY_FORM });

  const [lectures, setLectures] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // List view controls
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'price_asc' | 'price_desc' | 'students' | 'order'>('newest');
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  // Modals for the 6 Lecture Actions + Details Preview
  const [detailModal, setDetailModal] = useState<any>(null);
  const [loadingModal, setLoadingModal] = useState(false);

  // 1. Request Lecture Modal
  const [reqLecture, setReqLecture] = useState<any>(null);
  const [reqList, setReqList] = useState<any[]>([]);
  const [reqForm, setReqForm] = useState({ request_title: '', student_id: '', notes: '' });

  // 2. Add Student / Access Control Modal
  const [enrollLecture, setEnrollLecture] = useState<any>(null);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [enrollMode, setEnrollMode] = useState<'student' | 'grade'>('student');
  const [stuSearch, setStuSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [targetGrade, setTargetGrade] = useState('3rd');
  const [accessType, setAccessType] = useState('full');
  const [enrollExpires, setEnrollExpires] = useState('');
  const [enrollNotes, setEnrollNotes] = useState('');

  // 3. Re-link / Change Lecture Modal
  const [changeLecture, setChangeLecture] = useState<any>(null);
  const [changeForm, setChangeForm] = useState({ grade: '3rd', course_id: '', unit_id: '', video_url: '', sort_order: 0 });

  // 4. Change Status Modal
  const [statusLecture, setStatusLecture] = useState<any>(null);
  const [nextStatus, setNextStatus] = useState('published');

  // 6. Delete Confirmation Modal
  const [deleteLecture, setDeleteLecture] = useState<any>(null);

  const loadLectures = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ lectures: any[] }>('/api/admin-content?resource=lectures');
      setLectures(res.lectures || []);
    } catch (err: any) {
      showToast(err.message || 'تعذر تحميل قائمة المحاضرات', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadLectures();
  }, [loadLectures]);

  useEffect(() => {
    setSubPage(initialSubPage);
  }, [initialSubPage]);

  // Close action menu when clicking outside
  useEffect(() => {
    if (openMenuId === null) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuId]);

  const startNewLecture = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setWizardStep(1);
    setSubPage('add');
  };

  const startEditLecture = (lec: any) => {
    setEditingId(lec.id);
    setForm({
      title: lec.title || '',
      short_description: lec.short_description || '',
      description_html: lec.description_html || '',
      cover_url: lec.cover_url || '',
      video_url: lec.video_url || '',
      grade: lec.grade || '3rd',
      course_id: lec.course_id ? String(lec.course_id) : '',
      unit_id: lec.unit_id ? String(lec.unit_id) : '',
      price: Number(lec.price || 0),
      discount_price: lec.discount_price !== null && lec.discount_price !== undefined ? String(lec.discount_price) : '',
      is_free: Boolean(lec.is_free),
      availability_status: lec.availability_status || 'available',
      access_scope: lec.access_scope || 'enrolled_only',
      sale_mode: lec.sale_mode || 'single_or_sub',
      status: lec.status || 'published',
      watch_duration_days: lec.watch_duration_days ? String(lec.watch_duration_days) : '',
      available_from: lec.available_from ? String(lec.available_from).slice(0, 16) : '',
      available_until: lec.available_until ? String(lec.available_until).slice(0, 16) : '',
      show_to_students: lec.show_to_students !== false,
      allow_after_subscription_end: Boolean(lec.allow_after_subscription_end),
      show_price: lec.show_price !== false,
      show_students_count: lec.show_students_count !== false,
      show_description: lec.show_description !== false,
      sort_order: Number(lec.sort_order || 0),
    });
    setWizardStep(1);
    setSubPage('add');
  };

  const handleUploadAsset = async (file: File | undefined, folder: string, field: 'cover_url' | 'video_url') => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadFileAsAdmin(file, folder);
      setForm((prev: any) => ({ ...prev, [field]: res.url }));
      showToast('تم رفع الملف بنجاح', 'success');
    } catch (err: any) {
      showToast(err.message || 'فشل رفع الملف', 'error');
    } finally {
      setUploading(false);
    }
  };

  const goNextStep = () => {
    if (wizardStep === 1) {
      if (!form.title.trim()) {
        showToast('يرجى إدخال اسم المحاضرة قبل الانتقال للمرحلة التالية', 'error');
        return;
      }
      setWizardStep(2);
    } else if (wizardStep === 2) {
      if (!form.is_free && form.discount_price !== '' && Number(form.discount_price) >= Number(form.price) && Number(form.price) > 0) {
        showToast('السعر بعد الخصم يجب أن يكون أقل من السعر الأساسي', 'error');
        return;
      }
      setWizardStep(3);
    }
  };

  const handleSubmitLecture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('اسم المحاضرة مطلوب', 'error');
      setWizardStep(1);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        resource: 'lectures',
        ...(editingId ? { id: editingId } : {}),
        ...form,
        course_id: form.course_id ? Number(form.course_id) : null,
        unit_id: form.unit_id ? Number(form.unit_id) : null,
        price: form.is_free ? 0 : Number(form.price || 0),
        discount_price: form.is_free || form.discount_price === '' ? null : Number(form.discount_price),
        watch_duration_days: form.watch_duration_days ? Number(form.watch_duration_days) : null,
        available_from: form.available_from || null,
        available_until: form.available_until || null,
      };
      await apiRequest('/api/admin-content', {
        method: editingId ? 'PUT' : 'POST',
        body: payload,
      });
      showToast(editingId ? 'تم حفظ تعديلات المحاضرة بنجاح' : 'تم حفظ وإضافة المحاضرة بنجاح!', 'success');
      setEditingId(null);
      setForm({ ...EMPTY_FORM });
      setWizardStep(1);
      setSubPage('list');
      loadLectures();
    } catch (err: any) {
      showToast(err.message || 'تعذر حفظ المحاضرة', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ======= MODAL DATA LOADERS =======
  const openLectureDetails = async (lecId: number) => {
    setLoadingModal(true);
    setDetailModal(null);
    try {
      const res = await apiRequest(`/api/admin-content?resource=lectures&lecture_id=${lecId}`);
      setDetailModal(res);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoadingModal(false);
    }
  };

  const openEnrollModal = async (lec: any) => {
    setEnrollLecture(lec);
    setEnrollments([]);
    setStuSearch('');
    setSelectedStudentId(null);
    setTargetGrade(lec.grade || '3rd');
    setEnrollExpires('');
    setEnrollNotes('');
    try {
      const res = await apiRequest<any>(`/api/admin-content?resource=lectures&lecture_id=${lec.id}`);
      setEnrollments(res.enrollments || []);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleGrantEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollLecture) return;
    if (enrollMode === 'student' && !selectedStudentId) {
      showToast('يرجى اختيار طالب من نتائج البحث أولاً', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/admin-content', {
        method: 'POST',
        body: {
          resource: 'lecture_enrollments',
          lecture_id: enrollLecture.id,
          student_id: enrollMode === 'student' ? selectedStudentId : null,
          target_grade: enrollMode === 'grade' ? targetGrade : null,
          access_type: accessType,
          expires_at: enrollExpires || null,
          notes: enrollNotes,
        },
      });
      showToast(enrollMode === 'student' ? 'تمت إضافة الطالب للمحاضرة بنجاح' : 'تمت إتاحة المحاضرة لطلاب الصف بنجاح', 'success');
      await openEnrollModal(enrollLecture);
      loadLectures();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeEnrollment = async (enrId: number) => {
    try {
      await apiRequest('/api/admin-content', {
        method: 'PUT',
        body: { resource: 'lecture_enrollments', id: enrId, status: 'revoked' },
      });
      showToast('تم إلغاء صلاحية الوصول بنجاح', 'success');
      if (enrollLecture) await openEnrollModal(enrollLecture);
      loadLectures();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const openRequestsModal = async (lec: any) => {
    setReqLecture(lec);
    setReqList([]);
    setReqForm({ request_title: '', student_id: '', notes: '' });
    try {
      const res = await apiRequest<any>(`/api/admin-content?resource=lectures&lecture_id=${lec.id}`);
      setReqList(res.requests || []);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqLecture) return;
    setSaving(true);
    try {
      await apiRequest('/api/admin-content', {
        method: 'POST',
        body: {
          resource: 'lecture_requests',
          lecture_id: reqLecture.id,
          request_title: reqForm.request_title,
          student_id: reqForm.student_id ? Number(reqForm.student_id) : null,
          notes: reqForm.notes,
        },
      });
      showToast('تم تسجيل طلب المتابعة على المحاضرة بنجاح', 'success');
      await openRequestsModal(reqLecture);
      loadLectures();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveChangeLecture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeLecture) return;
    setSaving(true);
    try {
      await apiRequest('/api/admin-content', {
        method: 'PUT',
        body: {
          resource: 'lectures',
          id: changeLecture.id,
          grade: changeForm.grade,
          course_id: changeForm.course_id ? Number(changeForm.course_id) : null,
          unit_id: changeForm.unit_id ? Number(changeForm.unit_id) : null,
          video_url: changeForm.video_url || null,
          sort_order: Number(changeForm.sort_order || 0),
        },
      });
      showToast('تم تحديث ربط وبيانات المحاضرة بنجاح', 'success');
      setChangeLecture(null);
      loadLectures();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStatus = async () => {
    if (!statusLecture) return;
    setSaving(true);
    try {
      await apiRequest('/api/admin-content', {
        method: 'PUT',
        body: {
          resource: 'lectures',
          id: statusLecture.id,
          status: nextStatus,
          show_to_students: nextStatus === 'published',
        },
      });
      showToast(`تم تغيير حالة المحاضرة إلى "${STATUS_META[nextStatus]?.label}"`, 'success');
      setStatusLecture(null);
      loadLectures();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteLecture) return;
    setSaving(true);
    try {
      await apiRequest('/api/admin-content', {
        method: 'DELETE',
        body: { resource: 'lectures', id: deleteLecture.id },
      });
      showToast('تم حذف المحاضرة بأمان مع الحفاظ على سجلات الطلاب المرتبطة', 'success');
      setDeleteLecture(null);
      loadLectures();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  // Filtered & sorted lectures
  const filteredLectures = lectures
    .filter((l) => {
      if (gradeFilter && l.grade !== gradeFilter) return false;
      if (statusFilter && l.status !== statusFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        (l.title || '').toLowerCase().includes(q) ||
        (l.course_title || '').toLowerCase().includes(q) ||
        (l.unit_title || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortBy === 'price_asc') return Number(a.discount_price ?? a.price ?? 0) - Number(b.discount_price ?? b.price ?? 0);
      if (sortBy === 'price_desc') return Number(b.discount_price ?? b.price ?? 0) - Number(a.discount_price ?? a.price ?? 0);
      if (sortBy === 'students') return Number(b.enrolled_count || 0) - Number(a.enrolled_count || 0);
      if (sortBy === 'order') return Number(a.sort_order || 0) - Number(b.sort_order || 0);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const matchingStudents = students.filter((s) => {
    const q = stuSearch.trim().toLowerCase();
    if (!q) return true;
    return (s.full_name || '').toLowerCase().includes(q) || (s.phone || '').includes(q);
  });

  const availableUnitsForForm = units.filter((u) => !form.course_id || String(u.course_id) === String(form.course_id));
  const availableUnitsForChange = units.filter((u) => !changeForm.course_id || String(u.course_id) === String(changeForm.course_id));

  const renderPrice = (l: any) => {
    if (l.is_free) {
      return <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-extrabold text-xs">مجانية</span>;
    }
    const hasDisc = l.discount_price !== null && l.discount_price !== undefined && Number(l.discount_price) < Number(l.price);
    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="font-black text-indigo-600 dark:text-cyan-400">
          {hasDisc ? l.discount_price : l.price || 0} ج.م
        </span>
        {hasDisc && <span className="text-[11px] line-through text-slate-400">{l.price} ج.م</span>}
      </div>
    );
  };

  const renderActionDropdown = (lec: any) => (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpenMenuId((cur) => (cur === lec.id ? null : lec.id))}
        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 bg-slate-50 dark:bg-slate-950 transition"
        title="خيارات المحاضرة"
      >
        <MoreVertical className="w-4 h-4" />
      </button>
      {openMenuId === lec.id && (
        <div className="absolute left-0 top-11 z-40 w-56 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl py-1.5 text-xs font-bold">
          <button
            onClick={() => {
              setOpenMenuId(null);
              openRequestsModal(lec);
            }}
            className="w-full px-4 py-2.5 text-right hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5"
          >
            <ClipboardList className="w-4 h-4 text-amber-500" />
            طلب محاضرة
          </button>
          <button
            onClick={() => {
              setOpenMenuId(null);
              openEnrollModal(lec);
            }}
            className="w-full px-4 py-2.5 text-right hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5"
          >
            <UserPlus className="w-4 h-4 text-emerald-500" />
            إضافة طالب
          </button>
          <button
            onClick={() => {
              setOpenMenuId(null);
              setChangeLecture(lec);
              setChangeForm({
                grade: lec.grade || '3rd',
                course_id: lec.course_id ? String(lec.course_id) : '',
                unit_id: lec.unit_id ? String(lec.unit_id) : '',
                video_url: lec.video_url || '',
                sort_order: Number(lec.sort_order || 0),
              });
            }}
            className="w-full px-4 py-2.5 text-right hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5"
          >
            <FolderSync className="w-4 h-4 text-cyan-500" />
            تغيير المحاضرة
          </button>
          <button
            onClick={() => {
              setOpenMenuId(null);
              setStatusLecture(lec);
              setNextStatus(lec.status || 'published');
            }}
            className="w-full px-4 py-2.5 text-right hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5"
          >
            <RefreshCw className="w-4 h-4 text-violet-500" />
            تغيير حالة المحاضرة
          </button>
          <button
            onClick={() => {
              setOpenMenuId(null);
              startEditLecture(lec);
            }}
            className="w-full px-4 py-2.5 text-right hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5"
          >
            <Edit3 className="w-4 h-4 text-indigo-500" />
            تعديل البيانات والسعر
          </button>
          <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
          <button
            onClick={() => {
              setOpenMenuId(null);
              setDeleteLecture(lec);
            }}
            className="w-full px-4 py-2.5 text-right text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5"
          >
            <Trash2 className="w-4 h-4" />
            حذف المحاضرة
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Section Header + Sub-page Switcher ("كل المحاضرات" / "إضافة محاضرة") */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-extrabold text-indigo-500 mb-0.5">الدروس ← إدارة المحاضرات</div>
          <h2 className="text-2xl font-black">إدارة محاضرات منصة الدحيح</h2>
          <p className="text-sm text-slate-500">إنشاء المحاضرات على 3 مراحل، ضبط الأسعار والإعدادات المتقدمة، وإدارة صلاحيات وصول الطلاب</p>
        </div>

        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shrink-0">
          <button
            onClick={() => setSubPage('list')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
              subPage === 'list' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            كل المحاضرات ({lectures.length})
          </button>
          <button
            onClick={startNewLecture}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
              subPage === 'add' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <FilePlus2 className="w-4 h-4" />
            {editingId && subPage === 'add' ? 'تعديل محاضرة' : 'إضافة محاضرة'}
          </button>
        </div>
      </div>

      {/* ==================== PAGE A: 3-STEP ADD / EDIT LECTURE WIZARD ==================== */}
      {subPage === 'add' && (
        <form onSubmit={handleSubmitLecture} className="space-y-6">
          {/* 3-Step Visual Stepper */}
          <div className="rounded-3xl p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              {[
                { step: 1 as const, title: 'المعلومات الأساسية', sub: 'الاسم والوصف والغلاف والربط', icon: BookOpen },
                { step: 2 as const, title: 'الإعدادات والسعر', sub: 'الأسعار والخصم والإتاحة', icon: DollarSign },
                { step: 3 as const, title: 'المعلومات المتقدمة', sub: 'المدة والظهور والتحكم', icon: Sliders },
              ].map((st) => {
                const active = wizardStep === st.step;
                const done = wizardStep > st.step;
                return (
                  <button
                    key={st.step}
                    type="button"
                    onClick={() => setWizardStep(st.step)}
                    className={`text-right p-3.5 rounded-2xl border transition flex items-center gap-3 ${
                      active
                        ? 'bg-indigo-600/10 border-indigo-500 ring-2 ring-indigo-500/20'
                        : done
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : done
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {done ? <CheckCircle2 className="w-5 h-5" /> : st.step}
                    </div>
                    <div className="min-w-0 hidden sm:block">
                      <div className="font-extrabold text-xs sm:text-sm truncate">{st.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{st.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 1: BASIC INFO */}
          {wizardStep === 1 && (
            <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-lg font-black">المرحلة الأولى: المعلومات الأساسية</h3>
                <span className="text-xs font-bold text-slate-400">1 / 3</span>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="sm:col-span-2 lg:col-span-2">
                  <label className="block text-xs font-bold mb-1.5">اسم المحاضرة *</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="مثال: المحاضرة الأولى – قانون أوم للدوائر المغلقة وتطبيقاته"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">الصف الدراسي *</label>
                  <select
                    value={form.grade}
                    onChange={(e) => setForm({ ...form, grade: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-semibold"
                  >
                    {GRADES.map((g) => (
                      <option key={g.id} value={g.id}>{g.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">ربط المحاضرة بالكورس</label>
                  <select
                    value={form.course_id}
                    onChange={(e) => setForm({ ...form, course_id: e.target.value, unit_id: '' })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                  >
                    <option value="">محاضرة مستقلة (بدون كورس)</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>{c.title} ({getGradeLabel(c.grade)})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">ربط المحاضرة بالوحدة المناسبة</label>
                  <select
                    value={form.unit_id}
                    onChange={(e) => setForm({ ...form, unit_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                  >
                    <option value="">بدون وحدة محددة</option>
                    {availableUnitsForForm.map((u) => (
                      <option key={u.id} value={u.id}>{u.title}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">وصف مختصر (للبطاقة)</label>
                  <input
                    value={form.short_description}
                    onChange={(e) => setForm({ ...form, short_description: e.target.value })}
                    placeholder="سطر تعريفي موجز عن المحاضرة..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                  />
                </div>
              </div>

              {/* Cover Image + Video Upload */}
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-bold">صورة المحاضرة والغلاف</label>
                  <div className="flex gap-2">
                    <input
                      value={form.cover_url}
                      onChange={(e) => setForm({ ...form, cover_url: e.target.value })}
                      placeholder="رابط صورة الغلاف أو اضغط رفع..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                    <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 font-bold text-xs flex items-center gap-1.5 shrink-0">
                      {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      رفع غلاف
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadAsset(e.target.files?.[0], 'lecture-covers', 'cover_url')} />
                    </label>
                  </div>
                  {form.cover_url && (
                    <div className="relative h-32 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
                      <img src={form.cover_url} alt="غلاف المحاضرة" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, cover_url: '' })}
                        className="absolute top-2 left-2 p-1 rounded-lg bg-slate-950/70 text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold">فيديو المحاضرة (YouTube / Vimeo / MP4 — اختياري)</label>
                  <div className="flex gap-2">
                    <input
                      value={form.video_url}
                      onChange={(e) => setForm({ ...form, video_url: e.target.value })}
                      placeholder="رابط فيديو الشرح أو ارفع فيديو..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                    <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-bold text-xs flex items-center gap-1.5 shrink-0">
                      {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />}
                      رفع فيديو
                      <input type="file" accept="video/mp4,video/webm" className="hidden" onChange={(e) => handleUploadAsset(e.target.files?.[0], 'lecture-videos', 'video_url')} />
                    </label>
                  </div>
                </div>
              </div>

              {/* Rich Text Editor */}
              <div>
                <label className="block text-xs font-bold mb-1.5">وصف المحاضرة (محرر نصوص احترافي)</label>
                <RichTextEditor
                  value={form.description_html}
                  onChange={(html) => setForm((prev: any) => ({ ...prev, description_html: html }))}
                />
              </div>
            </div>
          )}

          {/* STEP 2: SETTINGS & PRICING */}
          {wizardStep === 2 && (
            <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-lg font-black">المرحلة الثانية: الإعدادات والسعر</h3>
                <span className="text-xs font-bold text-slate-400">2 / 3</span>
              </div>

              <ToggleSwitch
                checked={Boolean(form.is_free)}
                onChange={(val) => setForm({ ...form, is_free: val, ...(val ? { price: 0, discount_price: '' } : {}) })}
                label="جعل المحاضرة مجانية بالكامل"
                hint="عند التفعيل تُتاح المحاضرة مجاناً دون رسوم لطلاب الصف المحدد"
              />

              {!form.is_free && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold mb-1.5">سعر المحاضرة الأساسي (ج.م) *</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={form.price}
                      onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1.5">السعر بعد الخصم (ج.م — اختياري)</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={form.discount_price}
                      onChange={(e) => setForm({ ...form, discount_price: e.target.value })}
                      placeholder="اتركه فارغاً إذا لا يوجد خصم"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-bold"
                    />
                    {form.discount_price !== '' && Number(form.price) > 0 && Number(form.discount_price) < Number(form.price) && (
                      <div className="text-[11px] font-bold text-emerald-500 mt-1">
                        نسبة الخصم: {Math.round(((Number(form.price) - Number(form.discount_price)) / Number(form.price)) * 100)}%
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-bold mb-1.5">حالة إتاحة المحاضرة</label>
                  <select
                    value={form.availability_status}
                    onChange={(e) => setForm({ ...form, availability_status: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-semibold"
                  >
                    <option value="available">متاحة للاشتراك والمشاهدة</option>
                    <option value="coming_soon">قريباً (للعرض فقط)</option>
                    <option value="closed">مغلقة أمام الاشتراكات الجديدة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">الطلاب المسموح لهم بالوصول</label>
                  <select
                    value={form.access_scope}
                    onChange={(e) => setForm({ ...form, access_scope: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-semibold"
                  >
                    <option value="enrolled_only">الطلاب المضافون أو المشتركون فقط</option>
                    <option value="grade_all">جميع طلاب الصف الدراسي</option>
                    <option value="specific_students">طلاب محددون يدوياً فقط</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">نظام البيع والاشتراك</label>
                  <select
                    value={form.sale_mode}
                    onChange={(e) => setForm({ ...form, sale_mode: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-semibold"
                  >
                    <option value="single_or_sub">شراء محاضرة منفردة أو ضمن اشتراك الكورس</option>
                    <option value="single_only">شراء منفرد للمحاضرة فقط</option>
                    <option value="subscription_only">متاحة عبر اشتراك الكورس فقط</option>
                    <option value="code_only">تفعيل عبر أكواد أو الإدارة فقط</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: ADVANCED SETTINGS */}
          {wizardStep === 3 && (
            <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-lg font-black">المرحلة الثالثة: المعلومات المتقدمة</h3>
                <span className="text-xs font-bold text-slate-400">3 / 3</span>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1.5">مدة إتاحة المشاهدة (بالأيام)</label>
                  <input
                    type="number"
                    min={1}
                    value={form.watch_duration_days}
                    onChange={(e) => setForm({ ...form, watch_duration_days: e.target.value })}
                    placeholder="مفتوحة دائماً"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">بداية فترة المشاهدة المسموحة</label>
                  <input
                    type="datetime-local"
                    value={form.available_from}
                    onChange={(e) => setForm({ ...form, available_from: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">نهاية فترة المشاهدة المسموحة</label>
                  <input
                    type="datetime-local"
                    value={form.available_until}
                    onChange={(e) => setForm({ ...form, available_until: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">حالة المحاضرة</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-bold"
                  >
                    <option value="published">منشورة</option>
                    <option value="hidden">مخفية</option>
                    <option value="draft">مسودة</option>
                    <option value="suspended">موقوفة</option>
                  </select>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-3.5 pt-2">
                <ToggleSwitch
                  checked={Boolean(form.show_to_students)}
                  onChange={(val) => setForm({ ...form, show_to_students: val })}
                  label="ظهور المحاضرة للطلاب"
                  hint="إظهار المحاضرة في لوحة الطلاب المصرح لهم عند نشرها"
                />
                <ToggleSwitch
                  checked={Boolean(form.allow_after_subscription_end)}
                  onChange={(val) => setForm({ ...form, allow_after_subscription_end: val })}
                  label="السماح بالوصول بعد انتهاء الاشتراك"
                  hint="بقاء المحاضرة متاحة للطالب حتى بعد انتهاء اشتراك الكورس"
                />
                <ToggleSwitch
                  checked={Boolean(form.show_price)}
                  onChange={(val) => setForm({ ...form, show_price: val })}
                  label="إظهار السعر والخصم"
                  hint="عرض بطاقة السعر وتفاصيل الخصم على المحاضرة"
                />
                <ToggleSwitch
                  checked={Boolean(form.show_students_count)}
                  onChange={(val) => setForm({ ...form, show_students_count: val })}
                  label="إظهار عدد الطلاب المسجلين"
                  hint="عرض عداد الطلاب المشتركين في معلومات المحاضرة"
                />
                <ToggleSwitch
                  checked={Boolean(form.show_description)}
                  onChange={(val) => setForm({ ...form, show_description: val })}
                  label="إظهار الوصف والمعلومات التفصيلية"
                  hint="عرض محتوى المحرر والوصف التفصيلي للطالب"
                />
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-extrabold text-sm">ترتيب المحاضرة</div>
                    <div className="text-xs text-slate-500">رقم أصغر يظهر أولاً</div>
                  </div>
                  <input
                    type="number"
                    value={form.sort_order}
                    onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
                    className="w-24 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold text-center"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step Navigation Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              {wizardStep > 1 && (
                <button
                  type="button"
                  onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-sm inline-flex items-center gap-1.5"
                >
                  <ArrowRight className="w-4 h-4" />
                  المرحلة السابقة
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSubPage('list');
                  setEditingId(null);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-500 hover:text-rose-500"
              >
                إلغاء
              </button>
            </div>

            <div className="flex items-center gap-2">
              {wizardStep < 3 ? (
                <button
                  type="button"
                  onClick={goNextStep}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-lg shadow-indigo-500/20"
                >
                  المرحلة التالية
                  <ArrowLeft className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={saving}
                  className="px-7 py-3 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 hover:brightness-110 text-white font-black text-sm inline-flex items-center gap-2 shadow-lg shadow-indigo-500/25 disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {editingId ? 'حفظ تعديلات المحاضرة' : 'حفظ وإضافة المحاضرة'}
                </button>
              )}
            </div>
          </div>
        </form>
      )}

      {/* ==================== PAGE B: ALL LECTURES LIST ==================== */}
      {subPage === 'list' && (
        <div className="space-y-5">
          {/* Toolbar: Search, Grade Filter, Status Filter, Sort, View Toggle, + Add Button */}
          <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث باسم المحاضرة أو الكورس أو الوحدة..."
                  className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={startNewLecture}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 text-white font-extrabold text-xs inline-flex items-center gap-1.5 shadow-md shadow-indigo-500/20"
                >
                  <Plus className="w-4 h-4" />
                  إضافة محاضرة
                </button>

                <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    onClick={() => setViewMode('table')}
                    className={`p-1.5 rounded-lg ${viewMode === 'table' ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs' : 'text-slate-500'}`}
                    title="عرض الجدول"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setViewMode('cards')}
                    className={`p-1.5 rounded-lg ${viewMode === 'cards' ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs' : 'text-slate-500'}`}
                    title="عرض البطاقات"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5">
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                <option value="">جميع الصفوف الدراسية</option>
                {GRADES.map((g) => (
                  <option key={g.id} value={g.id}>{g.label}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                <option value="">جميع الحالات</option>
                <option value="published">منشورة</option>
                <option value="hidden">مخفية</option>
                <option value="draft">مسودة</option>
                <option value="suspended">موقوفة</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                <option value="newest">الترتيب: الأحدث إضافة</option>
                <option value="oldest">الترتيب: الأقدم إضافة</option>
                <option value="price_asc">السعر: من الأقل للأعلى</option>
                <option value="price_desc">السعر: من الأعلى للأقل</option>
                <option value="students">الأكثر طلاباً مسجلين</option>
                <option value="order">حسب ترتيب العرض</option>
              </select>
            </div>
          </div>

          {/* Lectures Content */}
          {loading ? (
            <div className="py-20 flex justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            </div>
          ) : filteredLectures.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
              <BookOpen className="w-12 h-12 text-indigo-400 mx-auto opacity-70" />
              <h3 className="font-extrabold text-base">لا توجد محاضرات مضافة بعد</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                اضغط على زر «+ إضافة محاضرة» لإنشاء أول محاضرة في منصة الدحيح وتحديد سعرها وإعداداتها المتقدمة.
              </p>
              <button onClick={startNewLecture} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold">
                + إضافة أول محاضرة
              </button>
            </div>
          ) : viewMode === 'table' ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="p-4">المحاضرة</th>
                    <th className="p-4">الصف الدراسي</th>
                    <th className="p-4">السعر</th>
                    <th className="p-4">الحالة</th>
                    <th className="p-4">الطلاب المسجلون</th>
                    <th className="p-4">تاريخ الإضافة</th>
                    <th className="p-4">خيارات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLectures.map((l) => {
                    const st = STATUS_META[l.status] || STATUS_META.draft;
                    return (
                      <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-14 h-11 rounded-xl bg-slate-900 overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                              {l.cover_url ? (
                                <img src={l.cover_url} alt={l.title} className="w-full h-full object-cover" />
                              ) : (
                                <BookOpen className="w-5 h-5 text-cyan-400/50" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <button
                                onClick={() => openLectureDetails(l.id)}
                                className="font-extrabold text-sm hover:text-indigo-500 text-right block truncate max-w-[240px]"
                              >
                                {l.title}
                              </button>
                              <div className="text-[11px] text-slate-500 truncate max-w-[240px]">
                                {l.course_title ? `${l.course_title}${l.unit_title ? ` • ${l.unit_title}` : ''}` : 'محاضرة مستقلة'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getGradeBadge(l.grade)}`}>
                            {getGradeLabel(l.grade)}
                          </span>
                        </td>
                        <td className="p-4 text-xs">{renderPrice(l)}</td>
                        <td className="p-4">
                          <span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="p-4">
                          <button
                            onClick={() => openEnrollModal(l)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-cyan-400 text-xs font-extrabold hover:bg-indigo-500/20"
                          >
                            <Users className="w-3.5 h-3.5" />
                            {l.enrolled_count || 0} طالب
                          </button>
                        </td>
                        <td className="p-4 text-xs text-slate-500">{formatShortDateAr(l.created_at)}</td>
                        <td className="p-4">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => openLectureDetails(l.id)}
                              title="عرض تفاصيل المحاضرة"
                              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:text-indigo-500"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {renderActionDropdown(l)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredLectures.map((l) => {
                const st = STATUS_META[l.status] || STATUS_META.draft;
                return (
                  <div
                    key={l.id}
                    className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs flex flex-col"
                  >
                    <div className="h-40 bg-slate-900 relative">
                      {l.cover_url ? (
                        <img src={l.cover_url} alt={l.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white/20 font-black text-2xl">الدحيح</div>
                      )}
                      <span className={`absolute top-3 right-3 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-slate-950/75 ${getGradeBadge(l.grade)}`}>
                        {getGradeLabel(l.grade)}
                      </span>
                      <span className={`absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border bg-slate-950/80 ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <button onClick={() => openLectureDetails(l.id)} className="font-extrabold text-sm text-right hover:text-indigo-500 line-clamp-2">
                            {l.title}
                          </button>
                          {renderActionDropdown(l)}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">{l.course_title || 'محاضرة مستقلة'}</div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                        {renderPrice(l)}
                        <div className="flex items-center gap-3 text-slate-500">
                          <span className="inline-flex items-center gap-1 font-bold">
                            <Users className="w-3.5 h-3.5 text-indigo-500" /> {l.enrolled_count || 0}
                          </span>
                          <span>{formatShortDateAr(l.created_at)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== MODAL: LECTURE DETAILS PREVIEW ==================== */}
      {(detailModal || loadingModal) && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-5 max-h-[88vh] overflow-y-auto">
            {loadingModal ? (
              <div className="py-12 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-indigo-500" /></div>
            ) : detailModal?.lecture ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-black">{detailModal.lecture.title}</h3>
                    <div className="text-xs text-slate-500 mt-1">
                      {getGradeLabel(detailModal.lecture.grade)} {detailModal.lecture.course_title ? `• ${detailModal.lecture.course_title}` : ''}
                    </div>
                  </div>
                  <button onClick={() => setDetailModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {detailModal.lecture.cover_url && (
                  <img src={detailModal.lecture.cover_url} alt="" className="w-full h-48 object-cover rounded-2xl border border-slate-200 dark:border-slate-800" />
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">السعر</div>
                    <div className="mt-1">{renderPrice(detailModal.lecture)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">الحالة</div>
                    <div className="font-extrabold mt-1">{STATUS_META[detailModal.lecture.status]?.label}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">مدة المشاهدة</div>
                    <div className="font-extrabold mt-1">
                      {detailModal.lecture.watch_duration_days ? `${detailModal.lecture.watch_duration_days} يوم` : 'مفتوحة'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">الاشتراكات المباشرة</div>
                    <div className="font-extrabold mt-1">{(detailModal.enrollments || []).filter((e: any) => e.status === 'active').length}</div>
                  </div>
                </div>

                {detailModal.lecture.description_html && (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-xs font-bold text-slate-500 mb-2">وصف المحاضرة:</div>
                    <div
                      className="text-sm leading-relaxed space-y-2 [&_h2]:text-base [&_h2]:font-black [&_ul]:list-disc [&_ul]:pr-5"
                      dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(detailModal.lecture.description_html) }}
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => {
                      const lec = detailModal.lecture;
                      setDetailModal(null);
                      startEditLecture(lec);
                    }}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                  >
                    تعديل المحاضرة
                  </button>
                  <button onClick={() => setDetailModal(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                    إغلاق
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* ==================== ACTION 1 MODAL: طلب محاضرة ==================== */}
      {reqLecture && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xl w-full p-6 space-y-5 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-amber-500" />
                  طلب محاضرة / متابعة إدارية
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{reqLecture.title}</p>
              </div>
              <button onClick={() => setReqLecture(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRequest} className="space-y-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-bold mb-1">عنوان الطلب / المتابعة *</label>
                <input
                  required
                  value={reqForm.request_title}
                  onChange={(e) => setReqForm({ ...reqForm, request_title: e.target.value })}
                  placeholder="مثال: طلب تفعيل المحاضرة بعد التحويل أو تحديث المذكرة"
                  className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">ربط بطالب (اختياري)</label>
                <select
                  value={reqForm.student_id}
                  onChange={(e) => setReqForm({ ...reqForm, student_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                >
                  <option value="">طلب إداري عام للمحاضرة</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.full_name} ({s.phone})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">ملاحظات المتابعة</label>
                <textarea
                  rows={2}
                  value={reqForm.notes}
                  onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs resize-none"
                />
              </div>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs">
                تسجيل الطلب
              </button>
            </form>

            <div className="space-y-2">
              <h4 className="font-extrabold text-xs text-slate-500">الطلبات المسجلة على هذه المحاضرة ({reqList.length})</h4>
              {reqList.length === 0 ? (
                <p className="text-xs text-slate-400">لا توجد طلبات مسجلة بعد.</p>
              ) : (
                reqList.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold">{r.request_title}</div>
                      {r.student_name && <div className="text-slate-500">{r.student_name} ({r.student_phone})</div>}
                      {r.notes && <div className="text-slate-400 mt-0.5">{r.notes}</div>}
                    </div>
                    <select
                      value={r.status}
                      onChange={async (e) => {
                        await apiRequest('/api/admin-content', {
                          method: 'PUT',
                          body: { resource: 'lecture_requests', id: r.id, status: e.target.value },
                        });
                        showToast('تم تحديث حالة الطلب', 'success');
                        openRequestsModal(reqLecture);
                      }}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold"
                    >
                      <option value="pending">قيد الانتظار</option>
                      <option value="in_progress">قيد التنفيذ</option>
                      <option value="completed">مكتمل</option>
                    </select>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== ACTION 2 MODAL: إضافة طالب / صلاحيات الوصول ==================== */}
      {enrollLecture && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-emerald-500" />
                  إضافة طلاب وإدارة صلاحيات الوصول للمحاضرة
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{enrollLecture.title}</p>
              </div>
              <button onClick={() => setEnrollLecture(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGrantEnrollment} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3.5">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEnrollMode('student')}
                  className={`flex-1 py-2 rounded-xl text-xs font-extrabold ${enrollMode === 'student' ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}
                >
                  إضافة طالب محدد
                </button>
                <button
                  type="button"
                  onClick={() => setEnrollMode('grade')}
                  className={`flex-1 py-2 rounded-xl text-xs font-extrabold ${enrollMode === 'grade' ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}
                >
                  إتاحة لجميع طلاب صف دراسي
                </button>
              </div>

              {enrollMode === 'student' ? (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={stuSearch}
                      onChange={(e) => setStuSearch(e.target.value)}
                      placeholder="ابحث عن الطالب بالاسم أو رقم الهاتف..."
                      className="w-full pr-9 pl-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                    {matchingStudents.length === 0 ? (
                      <div className="p-3 text-center text-xs text-slate-500">لا يوجد طلاب مطابقون للبحث</div>
                    ) : (
                      matchingStudents.slice(0, 15).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelectedStudentId(s.id)}
                          className={`w-full px-3 py-2 text-right text-xs flex items-center justify-between transition ${
                            selectedStudentId === s.id ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-extrabold' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span>{s.full_name} ({s.phone})</span>
                          <span className="text-[10px] text-slate-500">{getGradeLabel(s.grade)}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                <select
                  value={targetGrade}
                  onChange={(e) => setTargetGrade(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold"
                >
                  {GRADES.map((g) => (
                    <option key={g.id} value={g.id}>{g.label}</option>
                  ))}
                </select>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold mb-1">نوع صلاحية الوصول</label>
                  <select
                    value={accessType}
                    onChange={(e) => setAccessType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="full">وصول كامل للمحاضرة</option>
                    <option value="timed">وصول مؤقت بمدة محددة</option>
                    <option value="preview">وصول معاينة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">تاريخ انتهاء الصلاحية (اختياري)</label>
                  <input
                    type="datetime-local"
                    value={enrollExpires}
                    onChange={(e) => setEnrollExpires(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs inline-flex items-center gap-1.5"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                تأكيد منح الصلاحية
              </button>
            </form>

            {/* Enrolled Students List */}
            <div className="space-y-2">
              <h4 className="font-extrabold text-xs text-slate-500">
                الطلاب والصفوف المصرّح لهم ({enrollments.filter((e) => e.status === 'active').length} نشط)
              </h4>
              {enrollments.length === 0 ? (
                <p className="text-xs text-slate-400">لم تتم إضافة طلاب لهذه المحاضرة بعد.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {enrollments.map((enr) => (
                    <div key={enr.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold">
                          {enr.student_name ? `${enr.student_name} (${enr.student_phone})` : `جميع طلاب ${getGradeLabel(enr.target_grade)}`}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          الصلاحية: {enr.access_type === 'full' ? 'كامل' : enr.access_type === 'timed' ? 'مؤقت' : 'معاينة'}
                          {enr.expires_at ? ` • ينتهي: ${formatShortDateAr(enr.expires_at)}` : ' • مفتوح'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${enr.status === 'active' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>
                          {enr.status === 'active' ? 'نشط' : 'ملغي'}
                        </span>
                        {enr.status === 'active' && (
                          <button
                            onClick={() => handleRevokeEnrollment(enr.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500 hover:text-white text-[11px] font-bold transition"
                          >
                            إلغاء الصلاحية
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== ACTION 3 MODAL: تغيير المحاضرة ==================== */}
      {changeLecture && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveChangeLecture} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black flex items-center gap-2">
                <FolderSync className="w-5 h-5 text-cyan-500" />
                تغيير ربط ومحتوى المحاضرة
              </h3>
              <button type="button" onClick={() => setChangeLecture(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">{changeLecture.title}</p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">الصف الدراسي</label>
                <select value={changeForm.grade} onChange={(e) => setChangeForm({ ...changeForm, grade: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                  {GRADES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">ربط بكورس</label>
                <select value={changeForm.course_id} onChange={(e) => setChangeForm({ ...changeForm, course_id: e.target.value, unit_id: '' })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                  <option value="">محاضرة مستقلة</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">ربط بوحدة</label>
                <select value={changeForm.unit_id} onChange={(e) => setChangeForm({ ...changeForm, unit_id: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                  <option value="">بدون وحدة محددة</option>
                  {availableUnitsForChange.map((u) => <option key={u.id} value={u.id}>{u.title}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">رابط الفيديو البديل</label>
                <input value={changeForm.video_url} onChange={(e) => setChangeForm({ ...changeForm, video_url: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setChangeLecture(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">إلغاء</button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-cyan-600 text-white text-xs font-extrabold">حفظ التغيير</button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== ACTION 4 MODAL: تغيير حالة المحاضرة ==================== */}
      {statusLecture && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">تغيير حالة المحاضرة</h3>
              <button onClick={() => setStatusLecture(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">{statusLecture.title}</p>
            <div className="grid grid-cols-2 gap-2.5">
              {Object.entries(STATUS_META).map(([key, meta]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setNextStatus(key)}
                  className={`p-3 rounded-2xl border text-xs font-extrabold transition ${
                    nextStatus === key ? 'border-indigo-500 bg-indigo-500/15 ring-2 ring-indigo-500/20' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {meta.label}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setStatusLecture(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">إلغاء</button>
              <button onClick={handleSaveStatus} disabled={saving} className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold">حفظ الحالة</button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ACTION 6 MODAL: حذف المحاضرة الآمن ==================== */}
      {deleteLecture && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-500">
              <ShieldAlert className="w-7 h-7 shrink-0" />
              <h3 className="text-lg font-black">تأكيد حذف المحاضرة</h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف المحاضرة <strong>«{deleteLecture.title}»</strong>؟
            </p>
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300">
              ملاحظة أمان: يتم الحذف بشكل آمن (أرشفة داخلية) للحفاظ على سجلات الطلاب والنتائج والطلبات المرتبطة دون إفسادها.
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setDeleteLecture(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">إلغاء</button>
              <button onClick={handleConfirmDelete} disabled={saving} className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold">
                {saving ? 'جاري الحذف...' : 'تأكيد الحذف'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
