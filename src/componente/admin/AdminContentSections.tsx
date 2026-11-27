import React, { useState } from 'react';
import {
  BookOpen,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  Plus,
  Trash2,
  Upload,
  Video,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { apiRequest, uploadFileAsAdmin } from '../../lib/api';
import {
  GRADES,
  ATTACHMENT_TYPES,
  getGradeLabel,
  getGradeBadge,
  getAttachmentTypeLabel,
} from '../../lib/constants';
import { useToast } from '../Toast';

interface ContentProps {
  section: 'courses' | 'grades' | 'units' | 'lessons' | 'files';
  courses: any[];
  units: any[];
  lessons: any[];
  attachments: any[];
  settings: any;
  overviewCharts: any;
  onRefresh: () => void;
  onJumpToStudents?: (grade: string) => void;
}

export default function AdminContentSections({
  section,
  courses,
  units,
  lessons,
  attachments,
  settings,
  overviewCharts,
  onRefresh,
  onJumpToStudents,
}: ContentProps) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Course Form State
  const [courseEditId, setCourseEditId] = useState<number | null>(null);
  const [courseForm, setCourseForm] = useState({
    title: '',
    description: '',
    grade: '3rd',
    cover_url: '',
    price: 0,
    is_free: false,
    is_published: true,
    sort_order: 0,
  });

  // Unit Form State
  const [unitEditId, setUnitEditId] = useState<number | null>(null);
  const [unitCourseFilter, setUnitCourseFilter] = useState('');
  const [unitForm, setUnitForm] = useState({
    course_id: '',
    title: '',
    description: '',
    sort_order: 0,
    is_published: true,
  });

  // Lesson Form State
  const [lessonEditId, setLessonEditId] = useState<number | null>(null);
  const [lessonCourseFilter, setLessonCourseFilter] = useState('');
  const [lessonForm, setLessonForm] = useState({
    course_id: '',
    unit_id: '',
    title: '',
    description: '',
    video_url: '',
    video_type: 'youtube',
    duration_minutes: 30,
    sort_order: 0,
    is_published: true,
    is_free_preview: false,
  });

  // Attachment Form State
  const [attForm, setAttForm] = useState({
    course_id: '',
    lesson_id: '',
    title: '',
    file_type: 'pdf',
    file_url: '',
    file_size: '',
    is_published: true,
  });

  // Grades Config State
  const [gradesCfg, setGradesCfg] = useState<Record<string, { title: string; description: string; enabled: boolean }>>(() => {
    const cfg = settings?.grades_config || {};
    return {
      '1st': {
        title: cfg['1st']?.title || 'الصف الأول الثانوي',
        description: cfg['1st']?.description || 'تأسيس قوي في القياس الفيزيائي، الحركة، قوانين نيوتن، الشغل والطاقة.',
        enabled: cfg['1st']?.enabled !== false,
      },
      '2nd': {
        title: cfg['2nd']?.title || 'الصف الثاني الثانوي',
        description: cfg['2nd']?.description || 'الحركة الموجية، الضوء، خواص الموائع، وقوانين الغازات.',
        enabled: cfg['2nd']?.enabled !== false,
      },
      '3rd': {
        title: cfg['3rd']?.title || 'الصف الثالث الثانوي',
        description: cfg['3rd']?.description || 'الكهربية، المغناطيسية، التيار المتردد، والفيزياء الحديثة للثانوية العامة.',
        enabled: cfg['3rd']?.enabled !== false,
      },
    };
  });

  const handleFileUpload = async (
    file: File | undefined,
    folder: string,
    onDone: (url: string, size: string) => void
  ) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadFileAsAdmin(file, folder);
      onDone(res.url, res.size);
      showToast('تم رفع الملف بنجاح إلى التخزين الآمن', 'success');
    } catch (err: any) {
      showToast(err.message || 'فشل رفع الملف', 'error');
    } finally {
      setUploading(false);
    }
  };

  // ======= COURSES HANDLERS =======
  const saveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin-content', {
        method: courseEditId ? 'PUT' : 'POST',
        body: { resource: 'courses', ...(courseEditId ? { id: courseEditId } : {}), ...courseForm },
      });
      showToast(courseEditId ? 'تم تعديل الكورس بنجاح' : 'تم إنشاء الكورس بنجاح', 'success');
      setCourseEditId(null);
      setCourseForm({ title: '', description: '', grade: '3rd', cover_url: '', price: 0, is_free: false, is_published: true, sort_order: 0 });
      onRefresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleCoursePublish = async (c: any) => {
    try {
      await apiRequest('/api/admin-content', {
        method: 'PUT',
        body: { resource: 'courses', id: c.id, is_published: !c.is_published },
      });
      showToast(c.is_published ? 'تم إخفاء الكورس' : 'تم نشر الكورس على المنصة', 'success');
      onRefresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const deleteResource = async (resource: string, id: number, name: string) => {
    if (!window.confirm(`هل أنت متأكد من حذف "${name}"؟`)) return;
    try {
      await apiRequest('/api/admin-content', { method: 'DELETE', body: { resource, id } });
      showToast('تم الحذف بنجاح', 'success');
      onRefresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  // ======= UNITS HANDLERS =======
  const saveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin-content', {
        method: unitEditId ? 'PUT' : 'POST',
        body: {
          resource: 'units',
          ...(unitEditId ? { id: unitEditId } : {}),
          ...unitForm,
          course_id: Number(unitForm.course_id),
        },
      });
      showToast(unitEditId ? 'تم تعديل الوحدة بنجاح' : 'تم إنشاء الوحدة بنجاح', 'success');
      setUnitEditId(null);
      setUnitForm({ course_id: unitForm.course_id, title: '', description: '', sort_order: 0, is_published: true });
      onRefresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // ======= LESSONS HANDLERS =======
  const saveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin-content', {
        method: lessonEditId ? 'PUT' : 'POST',
        body: {
          resource: 'lessons',
          ...(lessonEditId ? { id: lessonEditId } : {}),
          ...lessonForm,
          course_id: Number(lessonForm.course_id),
          unit_id: Number(lessonForm.unit_id),
        },
      });
      showToast(lessonEditId ? 'تم تعديل الدرس بنجاح' : 'تم إنشاء الدرس بنجاح', 'success');
      setLessonEditId(null);
      setLessonForm({
        course_id: lessonForm.course_id,
        unit_id: lessonForm.unit_id,
        title: '',
        description: '',
        video_url: '',
        video_type: 'youtube',
        duration_minutes: 30,
        sort_order: 0,
        is_published: true,
        is_free_preview: false,
      });
      onRefresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // ======= ATTACHMENTS HANDLERS =======
  const saveAttachment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin-content', {
        method: 'POST',
        body: {
          resource: 'attachments',
          ...attForm,
          course_id: attForm.course_id ? Number(attForm.course_id) : undefined,
          lesson_id: Number(attForm.lesson_id),
        },
      });
      showToast('تم حفظ المرفق وربطه بالدرس بنجاح', 'success');
      setAttForm({ course_id: attForm.course_id, lesson_id: attForm.lesson_id, title: '', file_type: 'pdf', file_url: '', file_size: '', is_published: true });
      onRefresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // ======= GRADES CONFIG HANDLER =======
  const saveGradesConfig = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/admin-manage', {
        method: 'PUT',
        body: { resource: 'settings', grades_config: gradesCfg },
      });
      showToast('تم حفظ إعدادات الصفوف الدراسية بنجاح', 'success');
      onRefresh();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const courseNameMap = Object.fromEntries(courses.map((c) => [c.id, c.title]));
  const unitNameMap = Object.fromEntries(units.map((u) => [u.id, u.title]));
  const lessonNameMap = Object.fromEntries(lessons.map((l) => [l.id, l.title]));

  // ================= 1. COURSES =================
  if (section === 'courses') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-black">إدارة الكورسات</h2>
          <p className="text-sm text-slate-500">إنشاء وتعديل ونشر وإخفاء كورسات الفيزياء في منصة الدحيح</p>
        </div>

        <form onSubmit={saveCourse} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-base">{courseEditId ? 'تعديل الكورس' : 'إضافة كورس جديد'}</h3>
            {courseEditId && (
              <button
                type="button"
                onClick={() => {
                  setCourseEditId(null);
                  setCourseForm({ title: '', description: '', grade: '3rd', cover_url: '', price: 0, is_free: false, is_published: true, sort_order: 0 });
                }}
                className="text-xs font-bold text-rose-500"
              >
                إلغاء التعديل
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">اسم الكورس *</label>
              <input
                required
                value={courseForm.title}
                onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                placeholder="مثال: الباب الأول – التيار الكهربي وقانون أوم"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الصف الدراسي *</label>
              <select
                value={courseForm.grade}
                onChange={(e) => setCourseForm({ ...courseForm, grade: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              >
                {GRADES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">رابط غلاف الكورس أو ارفع صورة</label>
              <div className="flex gap-2">
                <input
                  value={courseForm.cover_url}
                  onChange={(e) => setCourseForm({ ...courseForm, cover_url: e.target.value })}
                  placeholder="https://... أو ارفع صورة"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
                <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 font-bold text-xs flex items-center gap-1.5 shrink-0">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  رفع غلاف
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e.target.files?.[0], 'covers', (url) => setCourseForm((f) => ({ ...f, cover_url: url })))}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">السعر (ج.م)</label>
              <input
                type="number"
                min={0}
                value={courseForm.price}
                onChange={(e) => setCourseForm({ ...courseForm, price: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold mb-1">وصف الكورس</label>
              <textarea
                rows={2}
                value={courseForm.description}
                onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                placeholder="اكتب نبذة عن محتوى الكورس وما سيتعلمه الطالب..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-5 text-xs font-bold">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={courseForm.is_free} onChange={(e) => setCourseForm({ ...courseForm, is_free: e.target.checked })} />
                كورس مجاني لطلاب الصف
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={courseForm.is_published} onChange={(e) => setCourseForm({ ...courseForm, is_published: e.target.checked })} />
                منشور ومرئي على المنصة
              </label>
            </div>
            <button type="submit" disabled={busy} className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm flex items-center gap-2">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {courseEditId ? 'حفظ التعديلات' : 'إنشاء الكورس'}
            </button>
          </div>
        </form>

        {/* Courses Grid */}
        {courses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-10 text-center bg-white dark:bg-slate-900 text-sm text-slate-500">
            لم يتم إضافة أي كورسات بعد. استخدم النموذج أعلاه لإضافة أول كورس في منصة الدحيح.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {courses.map((c) => (
              <div key={c.id} className="rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col">
                <div className="h-36 bg-slate-900 relative">
                  {c.cover_url ? (
                    <img src={c.cover_url} alt={c.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-700 font-black text-xl">الدحيح</div>
                  )}
                  <span className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-slate-950/75 ${getGradeBadge(c.grade)}`}>
                    {getGradeLabel(c.grade)}
                  </span>
                  <span className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${c.is_published ? 'bg-emerald-500 text-white' : 'bg-slate-700 text-slate-200'}`}>
                    {c.is_published ? 'منشور' : 'مخفي'}
                  </span>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h4 className="font-extrabold text-sm">{c.title}</h4>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{c.description || 'بدون وصف'}</p>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-2">
                      <span>{c.units_count || 0} وحدات</span>
                      <span>•</span>
                      <span>{c.lessons_count || 0} دروس</span>
                      <span>•</span>
                      <span>{c.is_free ? 'مجاني' : `${c.price} ج.م`}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => {
                        setCourseEditId(c.id);
                        setCourseForm({
                          title: c.title,
                          description: c.description || '',
                          grade: c.grade,
                          cover_url: c.cover_url || '',
                          price: Number(c.price || 0),
                          is_free: Boolean(c.is_free),
                          is_published: Boolean(c.is_published),
                          sort_order: Number(c.sort_order || 0),
                        });
                      }}
                      className="flex-1 py-2 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> تعديل
                    </button>
                    <button
                      onClick={() => toggleCoursePublish(c)}
                      className="py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                      title={c.is_published ? 'إخفاء' : 'نشر'}
                    >
                      {c.is_published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => deleteResource('courses', c.id, c.title)}
                      className="py-2 px-3 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-bold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ================= 2. GRADES =================
  if (section === 'grades') {
    const stuByGrade: Record<string, number> = {};
    for (const item of overviewCharts?.students_by_grade || []) stuByGrade[item.key] = item.value;

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-2xl font-black">إدارة الصفوف الدراسية</h2>
            <p className="text-sm text-slate-500">تخصيص بيانات ووصف صفوف المرحلة الثانوية ومتابعة أعداد الطلاب والكورسات</p>
          </div>
          <button
            onClick={saveGradesConfig}
            disabled={busy}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm flex items-center gap-2"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            حفظ إعدادات الصفوف
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {GRADES.map((g) => {
            const cCount = courses.filter((c) => c.grade === g.id).length;
            const sCount = stuByGrade[g.id] || 0;
            return (
              <div key={g.id} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <span className={`px-3 py-1 rounded-full text-xs font-bold border ${g.badge}`}>{g.short}</span>
                  <GraduationCap className="w-5 h-5 text-indigo-500" />
                </div>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-xl font-black text-indigo-500">{sCount}</div>
                    <div className="text-[11px] text-slate-500">طالب مسجل</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-xl font-black text-cyan-500">{cCount}</div>
                    <div className="text-[11px] text-slate-500">كورس</div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">اسم الصف الظاهر</label>
                  <input
                    value={gradesCfg[g.id]?.title || ''}
                    onChange={(e) => setGradesCfg({ ...gradesCfg, [g.id]: { ...gradesCfg[g.id], title: e.target.value } })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">وصف المنهج</label>
                  <textarea
                    rows={3}
                    value={gradesCfg[g.id]?.description || ''}
                    onChange={(e) => setGradesCfg({ ...gradesCfg, [g.id]: { ...gradesCfg[g.id], description: e.target.value } })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs resize-none"
                  />
                </div>
                {onJumpToStudents && (
                  <button
                    onClick={() => onJumpToStudents(g.id)}
                    className="w-full py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-xs font-bold transition"
                  >
                    عرض طلاب {g.short}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ================= 3. UNITS & CHAPTERS =================
  if (section === 'units') {
    const filteredUnits = unitCourseFilter ? units.filter((u) => String(u.course_id) === unitCourseFilter) : units;
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-black">إدارة الوحدات والفصول</h2>
          <p className="text-sm text-slate-500">تنظيم الوحدات والفصول وترتيبها داخل كل كورس</p>
        </div>

        <form onSubmit={saveUnit} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="font-extrabold text-base">{unitEditId ? 'تعديل الوحدة' : 'إضافة وحدة / فصل جديد'}</h3>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">الكورس *</label>
              <select
                required
                value={unitForm.course_id}
                onChange={(e) => setUnitForm({ ...unitForm, course_id: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              >
                <option value="">اختر الكورس...</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">عنوان الوحدة / الفصل *</label>
              <input
                required
                value={unitForm.title}
                onChange={(e) => setUnitForm({ ...unitForm, title: e.target.value })}
                placeholder="مثال: الفصل الأول – التيار الكهربي"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الترتيب</label>
              <input
                type="number"
                value={unitForm.sort_order}
                onChange={(e) => setUnitForm({ ...unitForm, sort_order: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
          </div>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={unitForm.is_published} onChange={(e) => setUnitForm({ ...unitForm, is_published: e.target.checked })} />
              وحدة منشورة
            </label>
            <div className="flex gap-2">
              {unitEditId && (
                <button type="button" onClick={() => setUnitEditId(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">إلغاء</button>
              )}
              <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm">
                {unitEditId ? 'حفظ التعديل' : 'إضافة الوحدة'}
              </button>
            </div>
          </div>
        </form>

        <div className="flex items-center gap-3">
          <select
            value={unitCourseFilter}
            onChange={(e) => setUnitCourseFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold"
          >
            <option value="">عرض وحدات جميع الكورسات</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>

        <div className="space-y-2.5">
          {filteredUnits.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
              لا توجد وحدات مضافة بعد.
            </div>
          ) : (
            filteredUnits.map((u) => (
              <div key={u.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <div className="font-extrabold text-sm flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-500" />
                    {u.title}
                    <span className="text-[11px] font-semibold text-slate-400">#{u.sort_order}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">الكورس: {courseNameMap[u.course_id] || u.course_id}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${u.is_published ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/15 text-slate-500'}`}>
                    {u.is_published ? 'منشورة' : 'مخفية'}
                  </span>
                  <button
                    onClick={() => {
                      setUnitEditId(u.id);
                      setUnitForm({ course_id: String(u.course_id), title: u.title, description: u.description || '', sort_order: u.sort_order || 0, is_published: Boolean(u.is_published) });
                    }}
                    className="p-2 rounded-lg bg-cyan-500/10 text-cyan-500"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button onClick={() => deleteResource('units', u.id, u.title)} className="p-2 rounded-lg bg-rose-500/10 text-rose-500">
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

  // ================= 4. LESSONS =================
  if (section === 'lessons') {
    const unitsForSelectedCourse = units.filter((u) => String(u.course_id) === String(lessonForm.course_id));
    const filteredLessons = lessonCourseFilter ? lessons.filter((l) => String(l.course_id) === lessonCourseFilter) : lessons;

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-black">إدارة الدروس</h2>
          <p className="text-sm text-slate-500">إضافة الدروس وفيديوهات الشرح وربطها بالكورسات والوحدات والتحكم في المشاهدة</p>
        </div>

        <form onSubmit={saveLesson} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="font-extrabold text-base">{lessonEditId ? 'تعديل الدرس' : 'إضافة درس جديد'}</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">الكورس *</label>
              <select
                required
                value={lessonForm.course_id}
                onChange={(e) => setLessonForm({ ...lessonForm, course_id: e.target.value, unit_id: '' })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              >
                <option value="">اختر الكورس...</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الوحدة / الفصل *</label>
              <select
                required
                value={lessonForm.unit_id}
                onChange={(e) => setLessonForm({ ...lessonForm, unit_id: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              >
                <option value="">اختر الوحدة...</option>
                {unitsForSelectedCourse.map((u) => <option key={u.id} value={u.id}>{u.title}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">عنوان الدرس *</label>
              <input
                required
                value={lessonForm.title}
                onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                placeholder="مثال: شدة التيار وفرق الجهد"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">رابط الفيديو (YouTube / Vimeo / MP4) أو ارفع فيديو</label>
              <div className="flex gap-2">
                <input
                  value={lessonForm.video_url}
                  onChange={(e) => setLessonForm({ ...lessonForm, video_url: e.target.value })}
                  placeholder="https://youtube.com/watch?v=... أو رابط مباشر"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
                <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 font-bold text-xs flex items-center gap-1.5 shrink-0">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  رفع فيديو
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    className="hidden"
                    onChange={(e) =>
                      handleFileUpload(e.target.files?.[0], 'videos', (url) =>
                        setLessonForm((f) => ({ ...f, video_url: url, video_type: 'upload' }))
                      )
                    }
                  />
                </label>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold mb-1">المدة (دقيقة)</label>
                <input
                  type="number"
                  min={0}
                  value={lessonForm.duration_minutes}
                  onChange={(e) => setLessonForm({ ...lessonForm, duration_minutes: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">الترتيب</label>
                <input
                  type="number"
                  value={lessonForm.sort_order}
                  onChange={(e) => setLessonForm({ ...lessonForm, sort_order: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold mb-1">وصف وملاحظات الدرس</label>
              <textarea
                rows={2}
                value={lessonForm.description}
                onChange={(e) => setLessonForm({ ...lessonForm, description: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3">
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={lessonForm.is_published} onChange={(e) => setLessonForm({ ...lessonForm, is_published: e.target.checked })} />
              الدرس منشور ومتاح للمشاهدة
            </label>
            <div className="flex gap-2">
              {lessonEditId && (
                <button type="button" onClick={() => setLessonEditId(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">إلغاء</button>
              )}
              <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm">
                {lessonEditId ? 'حفظ الدرس' : 'إضافة الدرس'}
              </button>
            </div>
          </div>
        </form>

        <select
          value={lessonCourseFilter}
          onChange={(e) => setLessonCourseFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold"
        >
          <option value="">دروس جميع الكورسات</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>

        <div className="space-y-2.5">
          {filteredLessons.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
              لا توجد دروس مضافة بعد.
            </div>
          ) : (
            filteredLessons.map((l) => (
              <div key={l.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-extrabold text-sm flex items-center gap-2">
                    <Video className="w-4 h-4 text-cyan-500 shrink-0" />
                    <span className="truncate">{l.title}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {courseNameMap[l.course_id] || ''} • {unitNameMap[l.unit_id] || ''} • {l.duration_minutes || 0} دقيقة
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${l.is_published ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/15 text-slate-500'}`}>
                    {l.is_published ? 'منشور' : 'مخفي'}
                  </span>
                  <button
                    onClick={() => {
                      setLessonEditId(l.id);
                      setLessonForm({
                        course_id: String(l.course_id),
                        unit_id: String(l.unit_id),
                        title: l.title,
                        description: l.description || '',
                        video_url: l.video_url || '',
                        video_type: l.video_type || 'youtube',
                        duration_minutes: l.duration_minutes || 0,
                        sort_order: l.sort_order || 0,
                        is_published: Boolean(l.is_published),
                        is_free_preview: Boolean(l.is_free_preview),
                      });
                    }}
                    className="p-2 rounded-lg bg-cyan-500/10 text-cyan-500"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button onClick={() => deleteResource('lessons', l.id, l.title)} className="p-2 rounded-lg bg-rose-500/10 text-rose-500">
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

  // ================= 5. FILES, PDFs & ATTACHMENTS =================
  const lessonsForCourse = attForm.course_id ? lessons.filter((l) => String(l.course_id) === String(attForm.course_id)) : lessons;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black">إدارة الفيديوهات والملفات والمرفقات</h2>
        <p className="text-sm text-slate-500">رفع ملفات PDF والملخصات والواجبات والصور وربطها بالدروس (متاح للإدارة فقط)</p>
      </div>

      <form onSubmit={saveAttachment} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h3 className="font-extrabold text-base">إضافة مرفق / ملف PDF / ملخص جديد</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold mb-1">الكورس</label>
            <select
              value={attForm.course_id}
              onChange={(e) => setAttForm({ ...attForm, course_id: e.target.value, lesson_id: '' })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            >
              <option value="">كل الكورسات</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">الدرس المرتبط *</label>
            <select
              required
              value={attForm.lesson_id}
              onChange={(e) => setAttForm({ ...attForm, lesson_id: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            >
              <option value="">اختر الدرس...</option>
              {lessonsForCourse.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">نوع الملف *</label>
            <select
              value={attForm.file_type}
              onChange={(e) => setAttForm({ ...attForm, file_type: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            >
              {ATTACHMENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">عنوان الملف *</label>
            <input
              required
              value={attForm.title}
              onChange={(e) => setAttForm({ ...attForm, title: e.target.value })}
              placeholder="مثال: مذكرة شرح الدرس الأول PDF"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">رابط الملف أو ارفع مباشرة *</label>
            <div className="flex gap-2">
              <input
                required
                value={attForm.file_url}
                onChange={(e) => setAttForm({ ...attForm, file_url: e.target.value })}
                placeholder="https://... أو اضغط رفع ملف"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
              <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 font-bold text-xs flex items-center gap-1.5 shrink-0">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                رفع ملف
                <input
                  type="file"
                  accept=".pdf,image/*,video/mp4,video/webm"
                  className="hidden"
                  onChange={(e) =>
                    handleFileUpload(e.target.files?.[0], 'attachments', (url, size) =>
                      setAttForm((f) => ({ ...f, file_url: url, file_size: size }))
                    )
                  }
                />
              </label>
            </div>
          </div>
        </div>
        <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm">
          حفظ المرفق
        </button>
      </form>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {attachments.length === 0 ? (
          <div className="sm:col-span-2 lg:col-span-3 p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
            لا توجد ملفات أو مرفقات مضافة بعد.
          </div>
        ) : (
          attachments.map((a) => (
            <div key={a.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-500">
                    {getAttachmentTypeLabel(a.file_type)}
                  </span>
                  {a.file_size && <span className="text-[11px] text-slate-400">{a.file_size}</span>}
                </div>
                <div className="font-extrabold text-sm">{a.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  الدرس: {lessonNameMap[a.lesson_id] || `#${a.lesson_id}`}
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <a href={a.file_url} target="_blank" rel="noreferrer" className="text-xs font-bold text-indigo-500 inline-flex items-center gap-1 hover:underline">
                  <ExternalLink className="w-3.5 h-3.5" /> معاينة
                </a>
                <button onClick={() => deleteResource('attachments', a.id, a.title)} className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500">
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
