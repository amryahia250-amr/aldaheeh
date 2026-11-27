import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  Film,
  Headphones,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Search,
  Trash2,
  Type,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { apiRequest, uploadFileAsAdmin } from '../../lib/api';
import { getGradeLabel, getGradeBadge, formatShortDateAr } from '../../lib/constants';
import { useToast } from '../Toast';
import RichTextEditor, { sanitizeRichHtml } from '../RichTextEditor';
import VideoPlayer from '../VideoPlayer';

export type LessonTypeId = 'text' | 'image' | 'video' | 'audio' | 'pdf';

export const LESSON_TYPE_CARDS: {
  id: LessonTypeId;
  label: string;
  desc: string;
  icon: any;
  gradient: string;
  badge: string;
}[] = [
  {
    id: 'text',
    label: 'نص',
    desc: 'شرح مكتوب منسّق بالقوانين والألوان',
    icon: Type,
    gradient: 'from-indigo-600 to-blue-500',
    badge: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
  },
  {
    id: 'image',
    label: 'صورة',
    desc: 'سبورة شرح أو رسم بياني أو دائرة كهربية',
    icon: ImageIcon,
    gradient: 'from-emerald-600 to-teal-500',
    badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  },
  {
    id: 'video',
    label: 'فيديو',
    desc: 'فيديو شرح مرفوع أو رابط YouTube / Vimeo',
    icon: Video,
    gradient: 'from-cyan-600 to-sky-500',
    badge: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
  },
  {
    id: 'audio',
    label: 'صوت',
    desc: 'تسجيل صوتي للمراجعة أو الملاحظات',
    icon: Headphones,
    gradient: 'from-violet-600 to-purple-500',
    badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
  },
  {
    id: 'pdf',
    label: 'PDF',
    desc: 'مذكرة أو ملخص أو بنك أسئلة بصيغة PDF',
    icon: FileText,
    gradient: 'from-rose-600 to-amber-500',
    badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
  },
];

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  published: { label: 'منشور', cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  hidden: { label: 'مخفي', cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300' },
  draft: { label: 'مسودة', cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
};

const EMPTY_LESSON_FORM = {
  parent_type: 'course' as 'course' | 'lecture',
  course_id: '',
  unit_id: '',
  lecture_id: '',
  lesson_type: 'video' as LessonTypeId,
  title: '',
  description: '',
  content_html: '',
  media_url: '',
  media_size: '',
  duration_minutes: 0,
  status: 'published',
  is_free_preview: false,
  sort_order: 0,
};

export default function AdminManagedLessonsSection({
  courses,
  units,
  initialSubPage = 'list',
}: {
  courses: any[];
  units: any[];
  initialSubPage?: 'list' | 'add';
}) {
  const { showToast } = useToast();
  const [subPage, setSubPage] = useState<'list' | 'add'>(initialSubPage);
  const [step, setStep] = useState<1 | 2>(1);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY_LESSON_FORM });

  const [lessons, setLessons] = useState<any[]>([]);
  const [lectures, setLectures] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // List filters
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [parentFilter, setParentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [previewLesson, setPreviewLesson] = useState<any>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mlRes, lecRes] = await Promise.all([
        apiRequest<{ lessons: any[] }>('/api/admin-content?resource=managed_lessons'),
        apiRequest<{ lectures: any[] }>('/api/admin-content?resource=lectures'),
      ]);
      setLessons(mlRes.lessons || []);
      setLectures(lecRes.lectures || []);
    } catch (err: any) {
      showToast(err.message || 'تعذر تحميل الدروس', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setSubPage(initialSubPage);
    if (initialSubPage === 'add' && !editingId) {
      setStep(1);
    }
  }, [initialSubPage, editingId]);

  const startNewLesson = () => {
    setEditingId(null);
    setForm({ ...EMPTY_LESSON_FORM });
    setStep(1);
    setSubPage('add');
  };

  const startEditLesson = (l: any) => {
    setEditingId(l.id);
    setForm({
      parent_type: l.parent_type === 'lecture' ? 'lecture' : 'course',
      course_id: l.course_id ? String(l.course_id) : '',
      unit_id: l.unit_id ? String(l.unit_id) : '',
      lecture_id: l.lecture_id ? String(l.lecture_id) : '',
      lesson_type: (l.lesson_type as LessonTypeId) || 'video',
      title: l.title || '',
      description: l.description || '',
      content_html: l.content_html || '',
      media_url: l.media_url || '',
      media_size: l.media_size || '',
      duration_minutes: Number(l.duration_minutes || 0),
      status: l.status || 'published',
      is_free_preview: Boolean(l.is_free_preview),
      sort_order: Number(l.sort_order || 0),
    });
    setStep(1);
    setSubPage('add');
  };

  const goToStep2 = () => {
    if (form.parent_type === 'course' && !form.course_id) {
      showToast('يرجى اختيار كورس من الكورسات التي أنشأتها أولاً', 'error');
      return;
    }
    if (form.parent_type === 'lecture' && !form.lecture_id) {
      showToast('يرجى اختيار محاضرة من المحاضرات التي أنشأتها أولاً', 'error');
      return;
    }
    setStep(2);
  };

  const handleUploadMedia = async (file: File | undefined, folder: string) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadFileAsAdmin(file, folder);
      setForm((prev) => ({ ...prev, media_url: res.url, media_size: res.size }));
      showToast(`تم رفع الملف بنجاح (${res.size})`, 'success');
    } catch (err: any) {
      showToast(err.message || 'فشل رفع الملف', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('يرجى إدخال عنوان الدرس', 'error');
      return;
    }
    if (form.lesson_type === 'text' && !form.content_html.trim()) {
      showToast('يرجى كتابة المحتوى النصي للدرس', 'error');
      return;
    }
    if (form.lesson_type !== 'text' && !form.media_url.trim()) {
      showToast('يرجى رفع الملف أو إدخال رابط المحتوى', 'error');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/api/admin-content', {
        method: editingId ? 'PUT' : 'POST',
        body: {
          resource: 'managed_lessons',
          ...(editingId ? { id: editingId } : {}),
          ...form,
          course_id: form.parent_type === 'course' && form.course_id ? Number(form.course_id) : null,
          unit_id: form.parent_type === 'course' && form.unit_id ? Number(form.unit_id) : null,
          lecture_id: form.parent_type === 'lecture' && form.lecture_id ? Number(form.lecture_id) : null,
        },
      });
      showToast(editingId ? 'تم حفظ تعديلات الدرس بنجاح' : 'تمت إضافة الدرس ونشره بنجاح!', 'success');
      setEditingId(null);
      setForm({ ...EMPTY_LESSON_FORM });
      setStep(1);
      setSubPage('list');
      loadData();
    } catch (err: any) {
      showToast(err.message || 'تعذر حفظ الدرس', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (l: any) => {
    const nextStatus = l.status === 'published' ? 'hidden' : 'published';
    try {
      await apiRequest('/api/admin-content', {
        method: 'PUT',
        body: { resource: 'managed_lessons', id: l.id, status: nextStatus },
      });
      showToast(nextStatus === 'published' ? 'تم نشر الدرس للطلاب' : 'تم إخفاء الدرس', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const deleteLesson = async (l: any) => {
    if (!window.confirm(`هل أنت متأكد من حذف الدرس "${l.title}"؟`)) return;
    try {
      await apiRequest('/api/admin-content', {
        method: 'DELETE',
        body: { resource: 'managed_lessons', id: l.id },
      });
      showToast('تم حذف الدرس بنجاح', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const unitsForSelectedCourse = units.filter((u) => String(u.course_id) === String(form.course_id));
  const selectedCourseObj = courses.find((c) => String(c.id) === String(form.course_id));
  const selectedLectureObj = lectures.find((l) => String(l.id) === String(form.lecture_id));

  const filteredLessons = lessons.filter((l) => {
    if (typeFilter && l.lesson_type !== typeFilter) return false;
    if (parentFilter && l.parent_type !== parentFilter) return false;
    if (statusFilter && l.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (l.title || '').toLowerCase().includes(q) ||
      (l.parent_title || '').toLowerCase().includes(q) ||
      (l.unit_title || '').toLowerCase().includes(q)
    );
  });

  const getTypeMeta = (id: string) => LESSON_TYPE_CARDS.find((c) => c.id === id) || LESSON_TYPE_CARDS[2];

  const acceptAttrForType: Record<LessonTypeId, string> = {
    text: '',
    image: 'image/jpeg,image/png,image/webp,image/gif',
    video: 'video/mp4,video/webm,video/quicktime',
    audio: 'audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/x-m4a,audio/aac',
    pdf: 'application/pdf,.pdf',
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-page Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-extrabold text-indigo-500 mb-0.5">
            الدروس ← {subPage === 'add' ? 'إضافة درس' : 'كل الدروس'}
          </div>
          <h2 className="text-2xl font-black">إدارة الدروس والمحتوى التعليمي</h2>
          <p className="text-sm text-slate-500">
            إضافة دروس متعددة الأنواع (نص، صورة، فيديو، صوت، PDF) وربطها بالكورسات أو المحاضرات المنشأة
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shrink-0">
          <button
            onClick={() => setSubPage('list')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
              subPage === 'list' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Film className="w-4 h-4" />
            كل الدروس ({lessons.length})
          </button>
          <button
            onClick={startNewLesson}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
              subPage === 'add' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <FilePlus2 className="w-4 h-4" />
            {editingId && subPage === 'add' ? 'تعديل درس' : 'إضافة درس'}
          </button>
        </div>
      </div>

      {/* ==================== PAGE A: 2-STEP ADD / EDIT LESSON WIZARD ==================== */}
      {subPage === 'add' && (
        <form onSubmit={handleSaveLesson} className="space-y-6">
          {/* 2-Step Indicator */}
          <div className="rounded-3xl p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {[
                { num: 1 as const, title: 'الخطوة الأولى: اختيار الكورس أو المحاضرة', sub: 'حدد العنصر الذي سيتبعه الدرس' },
                { num: 2 as const, title: 'الخطوة الثانية: نوع الدرس والمحتوى', sub: 'نص، صورة، فيديو، صوت، أو PDF' },
              ].map((st) => {
                const active = step === st.num;
                const done = step > st.num;
                return (
                  <button
                    key={st.num}
                    type="button"
                    onClick={() => {
                      if (st.num === 1) setStep(1);
                      else goToStep2();
                    }}
                    className={`text-right p-4 rounded-2xl border transition flex items-center gap-3 ${
                      active
                        ? 'bg-indigo-600/10 border-indigo-500 ring-2 ring-indigo-500/20'
                        : done
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 opacity-75'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                        active ? 'bg-indigo-600 text-white' : done ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    >
                      {done ? <CheckCircle2 className="w-5 h-5" /> : st.num}
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs sm:text-sm truncate">{st.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{st.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 1: CHOOSE COURSE OR LECTURE */}
          {step === 1 && (
            <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="text-lg font-black">اختر الكورس أو المحاضرة التابعة لها الدرس</h3>
                  <p className="text-xs text-slate-500 mt-0.5">تظهر هنا فقط الكورسات والمحاضرات الحقيقية التي أنشأتها في منصة الدحيح</p>
                </div>

                <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, parent_type: 'course', lecture_id: '' })}
                    className={`px-4 py-2 rounded-lg text-xs font-extrabold transition ${
                      form.parent_type === 'course' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    الكورسات ({courses.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, parent_type: 'lecture', course_id: '', unit_id: '' })}
                    className={`px-4 py-2 rounded-lg text-xs font-extrabold transition ${
                      form.parent_type === 'lecture' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    المحاضرات ({lectures.length})
                  </button>
                </div>
              </div>

              {form.parent_type === 'course' ? (
                courses.length === 0 ? (
                  <div className="p-10 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-800 text-center space-y-2">
                    <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
                    <p className="font-extrabold text-sm">لا توجد كورسات منشأة بعد</p>
                    <p className="text-xs text-slate-500">قم بإنشاء كورس أولاً من قسم «الكورسات» أو بدّل الاختيار إلى «المحاضرات».</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {courses.map((c) => {
                        const picked = String(form.course_id) === String(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setForm({ ...form, course_id: String(c.id), unit_id: '' })}
                            className={`text-right p-4 rounded-2xl border transition flex items-start gap-3 ${
                              picked
                                ? 'border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/25'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-indigo-400'
                            }`}
                          >
                            <div className="w-12 h-12 rounded-xl bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center">
                              {c.cover_url ? (
                                <img src={c.cover_url} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <BookOpen className="w-5 h-5 text-cyan-400/60" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-extrabold text-sm truncate">{c.title}</div>
                              <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${getGradeBadge(c.grade)}`}>
                                {getGradeLabel(c.grade)}
                              </span>
                            </div>
                            {picked && <CheckCircle2 className="w-5 h-5 text-indigo-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>

                    {form.course_id && unitsForSelectedCourse.length > 0 && (
                      <div className="max-w-md pt-2">
                        <label className="block text-xs font-bold mb-1.5 flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-indigo-500" />
                          اختر الوحدة داخل الكورس (اختياري)
                        </label>
                        <select
                          value={form.unit_id}
                          onChange={(e) => setForm({ ...form, unit_id: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-semibold"
                        >
                          <option value="">عام على مستوى الكورس</option>
                          {unitsForSelectedCourse.map((u) => (
                            <option key={u.id} value={u.id}>{u.title}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )
              ) : lectures.length === 0 ? (
                <div className="p-10 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-800 text-center space-y-2">
                  <Film className="w-10 h-10 text-slate-400 mx-auto" />
                  <p className="font-extrabold text-sm">لا توجد محاضرات منشأة بعد</p>
                  <p className="text-xs text-slate-500">قم بإضافة محاضرة أولاً من «إدارة المحاضرات» أو بدّل الاختيار إلى «الكورسات».</p>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {lectures.map((lec) => {
                    const picked = String(form.lecture_id) === String(lec.id);
                    return (
                      <button
                        key={lec.id}
                        type="button"
                        onClick={() => setForm({ ...form, lecture_id: String(lec.id) })}
                        className={`text-right p-4 rounded-2xl border transition flex items-start gap-3 ${
                          picked
                            ? 'border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/25'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-indigo-400'
                        }`}
                      >
                        <div className="w-12 h-12 rounded-xl bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center">
                          {lec.cover_url ? (
                            <img src={lec.cover_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <Film className="w-5 h-5 text-cyan-400/60" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-extrabold text-sm truncate">{lec.title}</div>
                          <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${getGradeBadge(lec.grade)}`}>
                            {getGradeLabel(lec.grade)}
                          </span>
                        </div>
                        {picked && <CheckCircle2 className="w-5 h-5 text-indigo-500 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <button type="button" onClick={() => setSubPage('list')} className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-500">
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={goToStep2}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-lg shadow-indigo-500/25"
                >
                  التالي: اختيار نوع الدرس
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: CHOOSE LESSON TYPE (5 CARDS) & CONTENT */}
          {step === 2 && (
            <div className="space-y-5">
              {/* Selected Parent Summary Pill */}
              <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-slate-500">المحتوى المرتبط: </span>
                  <strong className="text-indigo-600 dark:text-cyan-400">
                    {form.parent_type === 'lecture'
                      ? `محاضرة: ${selectedLectureObj?.title || ''}`
                      : `كورس: ${selectedCourseObj?.title || ''}`}
                  </strong>
                </div>
                <button type="button" onClick={() => setStep(1)} className="font-bold text-indigo-500 hover:underline">
                  تغيير الاختيار
                </button>
              </div>

              {/* 5 Lesson Type Cards (نص، صورة، فيديو، صوت، PDF) */}
              <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <h3 className="text-lg font-black">اختر نوع الدرس</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                  {LESSON_TYPE_CARDS.map((card) => {
                    const active = form.lesson_type === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, lesson_type: card.id }))}
                        className={`group rounded-2xl p-4 text-center border transition-all flex flex-col items-center gap-2.5 ${
                          active
                            ? 'border-indigo-500 bg-indigo-600/10 ring-2 ring-indigo-500/30 shadow-lg'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-indigo-400'
                        }`}
                      >
                        <div
                          className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${card.gradient} text-white flex items-center justify-center shadow-md group-hover:scale-105 transition`}
                        >
                          <card.icon className="w-6 h-6" />
                        </div>
                        <div className="font-black text-sm">{card.label}</div>
                        <div className="text-[11px] text-slate-500 leading-snug">{card.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Lesson Content Fields */}
              <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold mb-1.5">عنوان الدرس *</label>
                    <input
                      required
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="مثال: شرح توصيل المقاومات على التوالي والتوازي"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm focus:border-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1.5">حالة الدرس</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-bold"
                    >
                      <option value="published">منشور للطلاب</option>
                      <option value="hidden">مخفي</option>
                      <option value="draft">مسودة</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">وصف مختصر للدرس (اختياري)</label>
                  <input
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="ملخص سريع لما سيتعلمه الطالب في هذا الدرس..."
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                  />
                </div>

                {/* Type-specific content editor / uploader */}
                {form.lesson_type === 'text' ? (
                  <div>
                    <label className="block text-xs font-bold mb-1.5">المحتوى النصي للدرس *</label>
                    <RichTextEditor
                      value={form.content_html}
                      onChange={(html) => setForm((prev) => ({ ...prev, content_html: html }))}
                      placeholder="اكتب شرح الدرس النصي بالكامل مع العناوين والقوانين والصور التوضيحية..."
                    />
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold mb-1.5">
                        {form.lesson_type === 'image' && 'ارفع صورة الدرس أو أدخل رابطها *'}
                        {form.lesson_type === 'video' && 'ارفع فيديو الشرح أو أدخل رابط YouTube / Vimeo / MP4 *'}
                        {form.lesson_type === 'audio' && 'ارفع الملف الصوتي (MP3 / WAV / OGG / M4A) أو أدخل رابطه *'}
                        {form.lesson_type === 'pdf' && 'ارفع ملف PDF أو أدخل رابطه المباشر *'}
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <input
                          required
                          dir="ltr"
                          value={form.media_url}
                          onChange={(e) => setForm({ ...form, media_url: e.target.value })}
                          placeholder="https://... أو اضغط زر الرفع المباشر"
                          className="flex-1 min-w-[220px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-right"
                        />
                        <label className="cursor-pointer px-5 py-2.5 rounded-xl bg-indigo-600/15 hover:bg-indigo-600/25 text-indigo-600 dark:text-cyan-400 font-extrabold text-xs inline-flex items-center gap-2 shrink-0 transition">
                          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                          رفع من الجهاز
                          <input
                            type="file"
                            accept={acceptAttrForType[form.lesson_type]}
                            className="hidden"
                            onChange={(e) => handleUploadMedia(e.target.files?.[0], `lessons-${form.lesson_type}`)}
                          />
                        </label>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        الحد الأقصى للرفع المباشر 4 ميجابايت؛ وللملفات والفيديوهات الأكبر استخدم رابطاً مباشراً أو YouTube/Vimeo.
                      </p>
                    </div>

                    {/* Instant Media Preview */}
                    {form.media_url && (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="text-[11px] font-bold text-slate-500">معاينة المحتوى:</div>
                        {form.lesson_type === 'image' && (
                          <img src={form.media_url} alt={form.title} className="max-h-72 rounded-xl border border-slate-200 dark:border-slate-800 mx-auto" />
                        )}
                        {form.lesson_type === 'video' && <VideoPlayer url={form.media_url} title={form.title} />}
                        {form.lesson_type === 'audio' && (
                          <audio controls src={form.media_url} className="w-full" />
                        )}
                        {form.lesson_type === 'pdf' && (
                          <a
                            href={form.media_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/15 text-rose-500 text-xs font-extrabold"
                          >
                            <FileText className="w-4 h-4" />
                            فتح ملف PDF للمعاينة {form.media_size ? `(${form.media_size})` : ''}
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {(form.lesson_type === 'video' || form.lesson_type === 'audio') && (
                    <div>
                      <label className="block text-xs font-bold mb-1">المدة (بالدقائق)</label>
                      <input
                        type="number"
                        min={0}
                        value={form.duration_minutes}
                        onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })}
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold mb-1">ترتيب الدرس</label>
                    <input
                      type="number"
                      value={form.sort_order}
                      onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.is_free_preview}
                        onChange={(e) => setForm({ ...form, is_free_preview: e.target.checked })}
                      />
                      إتاحة كمعاينة مجانية لطلاب الصف
                    </label>
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-sm inline-flex items-center gap-1.5"
                >
                  <ArrowRight className="w-4 h-4" />
                  الخطوة السابقة
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-7 py-3 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 hover:brightness-110 text-white font-black text-sm inline-flex items-center gap-2 shadow-lg shadow-indigo-500/25 disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {editingId ? 'حفظ تعديلات الدرس' : 'حفظ وإضافة الدرس'}
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* ==================== PAGE B: ALL LESSONS LIST ==================== */}
      {subPage === 'list' && (
        <div className="space-y-5">
          {/* Filters Toolbar */}
          <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث بعنوان الدرس أو الكورس أو المحاضرة..."
                  className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <button
                onClick={startNewLesson}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 text-white font-extrabold text-xs inline-flex items-center gap-1.5 shadow-md"
              >
                <Plus className="w-4 h-4" />
                إضافة درس جديد
              </button>
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                <option value="">جميع أنواع الدروس</option>
                {LESSON_TYPE_CARDS.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>

              <select
                value={parentFilter}
                onChange={(e) => setParentFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                <option value="">الكورسات والمحاضرات</option>
                <option value="course">دروس الكورسات فقط</option>
                <option value="lecture">دروس المحاضرات فقط</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                <option value="">جميع الحالات</option>
                <option value="published">منشور</option>
                <option value="hidden">مخفي</option>
                <option value="draft">مسودة</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="py-20 flex justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            </div>
          ) : filteredLessons.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
              <Film className="w-12 h-12 text-indigo-400 mx-auto opacity-70" />
              <h3 className="font-extrabold text-base">لا توجد دروس مضافة بعد</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                ابدأ بإضافة درس جديد وربطه بأحد الكورسات أو المحاضرات، واختر نوع المحتوى (نص، صورة، فيديو، صوت، أو PDF).
              </p>
              <button onClick={startNewLesson} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold">
                + إضافة أول درس
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="p-4">الدرس</th>
                    <th className="p-4">النوع</th>
                    <th className="p-4">الكورس / المحاضرة</th>
                    <th className="p-4">الحالة</th>
                    <th className="p-4">التاريخ</th>
                    <th className="p-4">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLessons.map((l) => {
                    const tMeta = getTypeMeta(l.lesson_type);
                    const sMeta = STATUS_BADGES[l.status] || STATUS_BADGES.draft;
                    return (
                      <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${tMeta.gradient} text-white flex items-center justify-center shrink-0`}>
                              <tMeta.icon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <button onClick={() => setPreviewLesson(l)} className="font-extrabold text-sm hover:text-indigo-500 text-right block truncate max-w-[240px]">
                                {l.title}
                              </button>
                              <div className="text-[11px] text-slate-500 flex items-center gap-2">
                                {l.duration_minutes > 0 && (
                                  <span className="inline-flex items-center gap-0.5"><Clock className="w-3 h-3" /> {l.duration_minutes} د</span>
                                )}
                                {l.media_size && <span>{l.media_size}</span>}
                                <span>أتمّه: {l.completed_students_count || 0} طالب</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${tMeta.badge}`}>
                            {tMeta.label}
                          </span>
                        </td>
                        <td className="p-4 text-xs">
                          <div className="font-bold">{l.parent_title}</div>
                          <div className="text-[11px] text-slate-500">
                            {l.parent_type === 'lecture' ? 'محاضرة' : 'كورس'}
                            {l.grade ? ` • ${getGradeLabel(l.grade)}` : ''}
                          </div>
                        </td>
                        <td className="p-4">
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${sMeta.cls}`}>
                            {sMeta.label}
                          </span>
                        </td>
                        <td className="p-4 text-xs text-slate-500">{formatShortDateAr(l.created_at)}</td>
                        <td className="p-4">
                          <div className="flex items-center gap-1.5">
                            <button onClick={() => setPreviewLesson(l)} title="معاينة الدرس" className="p-2 rounded-lg bg-indigo-500/10 text-indigo-500 hover:bg-indigo-500 hover:text-white transition">
                              <Eye className="w-4 h-4" />
                            </button>
                            <button onClick={() => startEditLesson(l)} title="تعديل الدرس" className="p-2 rounded-lg bg-cyan-500/10 text-cyan-500 hover:bg-cyan-500 hover:text-white transition">
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button onClick={() => toggleStatus(l)} title={l.status === 'published' ? 'إخفاء' : 'نشر'} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:text-indigo-500">
                              {l.status === 'published' ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                            <button onClick={() => deleteLesson(l)} title="حذف الدرس" className="p-2 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white transition">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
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

      {/* ==================== PREVIEW MODAL ==================== */}
      {previewLesson && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-3xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border mb-1.5 ${getTypeMeta(previewLesson.lesson_type).badge}`}>
                  درس {getTypeMeta(previewLesson.lesson_type).label}
                </span>
                <h3 className="text-xl font-black">{previewLesson.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{previewLesson.parent_title}</p>
              </div>
              <button onClick={() => setPreviewLesson(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {previewLesson.description && (
              <p className="text-sm text-slate-600 dark:text-slate-300">{previewLesson.description}</p>
            )}

            {previewLesson.lesson_type === 'text' && previewLesson.content_html && (
              <div
                className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm leading-relaxed space-y-2 [&_h2]:text-base [&_h2]:font-black [&_ul]:list-disc [&_ul]:pr-5"
                dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(previewLesson.content_html) }}
              />
            )}
            {previewLesson.lesson_type === 'image' && previewLesson.media_url && (
              <img src={previewLesson.media_url} alt={previewLesson.title} className="w-full max-h-[480px] object-contain rounded-2xl bg-slate-950" />
            )}
            {previewLesson.lesson_type === 'video' && (
              <VideoPlayer url={previewLesson.media_url} title={previewLesson.title} />
            )}
            {previewLesson.lesson_type === 'audio' && previewLesson.media_url && (
              <div className="p-6 rounded-2xl bg-gradient-to-l from-violet-950 to-indigo-950 text-white space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold"><Headphones className="w-5 h-5 text-cyan-400" /> مشغّل الدرس الصوتي</div>
                <audio controls src={previewLesson.media_url} className="w-full" />
              </div>
            )}
            {previewLesson.lesson_type === 'pdf' && previewLesson.media_url && (
              <div className="space-y-3">
                <iframe src={previewLesson.media_url} title={previewLesson.title} className="w-full h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white" />
                <a href={previewLesson.media_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
                  <ExternalLink className="w-4 h-4" /> فتح ملف PDF في نافذة جديدة
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
