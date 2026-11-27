import React, { useEffect, useState, useCallback } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, uploadFileAsAdmin } from '../../lib/api';
import { GRADES, getGradeLabel, getGradeBadge, formatDateAr } from '../../lib/constants';
import { useToast } from '../Toast';
import RichTextEditor from '../RichTextEditor';

export default function AdminAssignmentsSection({ courses }: { courses: any[] }) {
  const { showToast } = useToast();
  const [subTab, setSubTab] = useState<'list' | 'submissions'>('list');
  const [assignments, setAssignments] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [lectures, setLectures] = useState<any[]>([]);
  const [managedLessons, setManagedLessons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState({
    parent_type: 'course',
    course_id: '',
    lecture_id: '',
    lesson_id: '',
    grade: '3rd',
    title: '',
    instructions_html: '',
    attachment_url: '',
    attachment_size: '',
    max_score: 10,
    due_at: '',
    status: 'published',
  });

  // Grading modal
  const [gradingSub, setGradingSub] = useState<any>(null);
  const [gradeScore, setGradeScore] = useState<number>(10);
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [subFilterAssign, setSubFilterAssign] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, sRes, lecRes, mlRes] = await Promise.all([
        apiRequest<{ assignments: any[] }>('/api/admin-content?resource=assignments'),
        apiRequest<{ submissions: any[] }>(`/api/admin-content?resource=assignment_submissions${subFilterAssign ? `&assignment_id=${subFilterAssign}` : ''}`),
        apiRequest<{ lectures: any[] }>('/api/admin-content?resource=lectures'),
        apiRequest<{ lessons: any[] }>('/api/admin-content?resource=managed_lessons'),
      ]);
      setAssignments(aRes.assignments || []);
      setSubmissions(sRes.submissions || []);
      setLectures(lecRes.lectures || []);
      setManagedLessons(mlRes.lessons || []);
    } catch (err: any) {
      showToast(err.message || 'تعذر تحميل الواجبات', 'error');
    } finally {
      setLoading(false);
    }
  }, [subFilterAssign, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin-content', {
        method: editId ? 'PUT' : 'POST',
        body: {
          resource: 'assignments',
          ...(editId ? { id: editId } : {}),
          ...form,
          course_id: form.parent_type === 'course' && form.course_id ? Number(form.course_id) : null,
          lecture_id: form.parent_type === 'lecture' && form.lecture_id ? Number(form.lecture_id) : null,
          lesson_id: form.parent_type === 'lesson' && form.lesson_id ? Number(form.lesson_id) : null,
          due_at: form.due_at || null,
        },
      });
      showToast(editId ? 'تم تعديل الواجب بنجاح' : 'تمت إضافة الواجب بنجاح', 'success');
      setEditId(null);
      setForm({
        parent_type: 'course',
        course_id: '',
        lecture_id: '',
        lesson_id: '',
        grade: '3rd',
        title: '',
        instructions_html: '',
        attachment_url: '',
        attachment_size: '',
        max_score: 10,
        due_at: '',
        status: 'published',
      });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingSub) return;
    setBusy(true);
    try {
      await apiRequest('/api/admin-content', {
        method: 'PUT',
        body: {
          resource: 'assignment_submissions',
          id: gradingSub.id,
          score: Number(gradeScore),
          teacher_feedback: gradeFeedback,
        },
      });
      showToast('تم حفظ التصحيح ورصد الدرجة للطالب بنجاح', 'success');
      setGradingSub(null);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const pendingCount = submissions.filter((s) => s.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-extrabold text-indigo-500 mb-0.5">الدروس ← الواجبات والتدريبات</div>
          <h2 className="text-2xl font-black">إدارة الواجبات وتصحيح تسليمات الطلاب</h2>
          <p className="text-sm text-slate-500">إنشاء واجبات مرتبطة بالكورسات أو المحاضرات أو الدروس وتصحيح إجابات الطلاب ورصد الدرجات</p>
        </div>

        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shrink-0">
          <button
            onClick={() => setSubTab('list')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
              subTab === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            الواجبات ({assignments.length})
          </button>
          <button
            onClick={() => setSubTab('submissions')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
              subTab === 'submissions' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <FileCheck2 className="w-4 h-4" />
            تسليمات الطلاب ({submissions.length})
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">{pendingCount}</span>
            )}
          </button>
        </div>
      </div>

      {subTab === 'list' ? (
        <>
          <form onSubmit={handleSave} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">{editId ? 'تعديل الواجب' : 'إضافة واجب / تدريب جديد'}</h3>
              {editId && (
                <button type="button" onClick={() => setEditId(null)} className="text-xs font-bold text-rose-500">
                  إلغاء التعديل
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1">عنوان الواجب *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="مثال: واجب الدرس الأول – مسائل على قانون أوم"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">الصف الدراسي *</label>
                <select
                  value={form.grade}
                  onChange={(e) => setForm({ ...form, grade: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-semibold"
                >
                  {GRADES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">ربط الواجب بـ</label>
                <select
                  value={form.parent_type}
                  onChange={(e) => setForm({ ...form, parent_type: e.target.value, course_id: '', lecture_id: '', lesson_id: '' })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                >
                  <option value="course">كورس</option>
                  <option value="lecture">محاضرة</option>
                  <option value="lesson">درس</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">العنصر المرتبط</label>
                {form.parent_type === 'course' && (
                  <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                    <option value="">عام لكل طلاب الصف</option>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                )}
                {form.parent_type === 'lecture' && (
                  <select value={form.lecture_id} onChange={(e) => setForm({ ...form, lecture_id: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                    <option value="">اختر المحاضرة...</option>
                    {lectures.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                  </select>
                )}
                {form.parent_type === 'lesson' && (
                  <select value={form.lesson_id} onChange={(e) => setForm({ ...form, lesson_id: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                    <option value="">اختر الدرس...</option>
                    {managedLessons.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold mb-1">الدرجة القصوى</label>
                  <input type="number" min={1} value={form.max_score} onChange={(e) => setForm({ ...form, max_score: Number(e.target.value) })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-bold" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">الحالة</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold">
                    <option value="published">منشور</option>
                    <option value="hidden">مخفي</option>
                    <option value="draft">مسودة</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">آخر موعد للتسليم (اختياري)</label>
                <input type="datetime-local" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs" />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1">ملف الواجب (PDF أو صورة — اختياري)</label>
                <div className="flex gap-2">
                  <input value={form.attachment_url} onChange={(e) => setForm({ ...form, attachment_url: e.target.value })} placeholder="رابط ملف الواجب أو ارفع ملفاً..." className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
                  <label className="cursor-pointer px-4 py-2 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 text-xs font-bold inline-flex items-center gap-1.5 shrink-0">
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    رفع ملف
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setUploading(true);
                        try {
                          const res = await uploadFileAsAdmin(f, 'assignments');
                          setForm((p) => ({ ...p, attachment_url: res.url, attachment_size: res.size }));
                          showToast('تم رفع ملف الواجب بنجاح', 'success');
                        } catch (err: any) {
                          showToast(err.message, 'error');
                        } finally {
                          setUploading(false);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">تعليمات وأسئلة الواجب</label>
              <RichTextEditor
                value={form.instructions_html}
                onChange={(html) => setForm((p) => ({ ...p, instructions_html: html }))}
                placeholder="اكتب تعليمات الواجب أو الأسئلة المطلوبة من الطالب..."
              />
            </div>

            <button type="submit" disabled={busy} className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm inline-flex items-center gap-2">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {editId ? 'حفظ التعديلات' : 'نشر الواجب'}
            </button>
          </form>

          {loading ? (
            <div className="py-16 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-indigo-500" /></div>
          ) : assignments.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
              لا توجد واجبات مضافة بعد.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {assignments.map((a) => (
                <div key={a.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getGradeBadge(a.grade)}`}>{getGradeLabel(a.grade)}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${a.status === 'published' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/15 text-slate-500'}`}>
                        {a.status === 'published' ? 'منشور' : 'مخفي'}
                      </span>
                    </div>
                    <h4 className="font-extrabold text-sm">{a.title}</h4>
                    <div className="text-xs text-slate-500">
                      {a.parent_title || 'عام للصف'} • الدرجة: <strong>{a.max_score}</strong>
                    </div>
                    <div className="text-xs text-indigo-500 font-bold">
                      التسليمات: {a.submissions_count} {a.pending_count > 0 ? `(${a.pending_count} بانتظار التصحيح)` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => {
                        setEditId(a.id);
                        setForm({
                          parent_type: a.parent_type || 'course',
                          course_id: a.course_id ? String(a.course_id) : '',
                          lecture_id: a.lecture_id ? String(a.lecture_id) : '',
                          lesson_id: a.lesson_id ? String(a.lesson_id) : '',
                          grade: a.grade,
                          title: a.title,
                          instructions_html: a.instructions_html || '',
                          attachment_url: a.attachment_url || '',
                          attachment_size: a.attachment_size || '',
                          max_score: Number(a.max_score || 10),
                          due_at: a.due_at ? String(a.due_at).slice(0, 16) : '',
                          status: a.status || 'published',
                        });
                      }}
                      className="flex-1 py-2 rounded-lg bg-cyan-500/10 text-cyan-500 text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> تعديل
                    </button>
                    <button
                      onClick={async () => {
                        await apiRequest('/api/admin-content', {
                          method: 'PUT',
                          body: { resource: 'assignments', id: a.id, status: a.status === 'published' ? 'hidden' : 'published' },
                        });
                        loadData();
                      }}
                      className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800"
                    >
                      {a.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={async () => {
                        if (!window.confirm(`حذف الواجب "${a.title}"؟`)) return;
                        await apiRequest('/api/admin-content', { method: 'DELETE', body: { resource: 'assignments', id: a.id } });
                        showToast('تم حذف الواجب', 'success');
                        loadData();
                      }}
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
      ) : (
        <div className="space-y-4">
          <select
            value={subFilterAssign}
            onChange={(e) => setSubFilterAssign(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold"
          >
            <option value="">تسليمات جميع الواجبات</option>
            {assignments.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
          </select>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            {submissions.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">لا توجد تسليمات من الطلاب بعد.</div>
            ) : (
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs">
                  <tr>
                    <th className="p-4">الطالب</th>
                    <th className="p-4">الواجب</th>
                    <th className="p-4">الحالة والدرجة</th>
                    <th className="p-4">تاريخ التسليم</th>
                    <th className="p-4">التصحيح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {submissions.map((s) => (
                    <tr key={s.id}>
                      <td className="p-4">
                        <div className="font-bold">{s.student_name}</div>
                        <div className="text-[11px] text-slate-500">{s.student_phone}</div>
                      </td>
                      <td className="p-4 font-semibold">{s.assignment_title}</td>
                      <td className="p-4">
                        {s.status === 'graded' ? (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-500 text-xs font-extrabold">
                            تم التصحيح: {s.score} / {s.max_score}
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-500 text-xs font-bold">
                            بانتظار التصحيح
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-xs text-slate-500">{formatDateAr(s.submitted_at)}</td>
                      <td className="p-4">
                        <button
                          onClick={() => {
                            setGradingSub(s);
                            setGradeScore(s.score !== null && s.score !== undefined ? Number(s.score) : Number(s.max_score || 10));
                            setGradeFeedback(s.teacher_feedback || '');
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                        >
                          مراجعة وتصحيح
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Grading Modal */}
      {gradingSub && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleGradeSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black">تصحيح واجب الطالب</h3>
                <p className="text-xs text-slate-500">{gradingSub.student_name} • {gradingSub.assignment_title}</p>
              </div>
              <button type="button" onClick={() => setGradingSub(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {gradingSub.answer_text && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm whitespace-pre-line">
                <div className="text-[11px] font-bold text-slate-500 mb-1">إجابة الطالب النصية:</div>
                {gradingSub.answer_text}
              </div>
            )}

            {gradingSub.solution_file_url && (
              <a
                href={gradingSub.solution_file_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 p-3 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 text-xs font-extrabold"
              >
                <ExternalLink className="w-4 h-4" />
                فتح ملف حل الطالب المرفق
              </a>
            )}

            <div>
              <label className="block text-xs font-bold mb-1">الدرجة (من {gradingSub.max_score}) *</label>
              <input
                type="number"
                min={0}
                max={gradingSub.max_score}
                step="0.5"
                required
                value={gradeScore}
                onChange={(e) => setGradeScore(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-black"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">ملاحظات المدرس للطالب</label>
              <textarea
                rows={3}
                value={gradeFeedback}
                onChange={(e) => setGradeFeedback(e.target.value)}
                placeholder="أحسنت يا بطل / راجع الخطوة الثانية..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setGradingSub(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">إلغاء</button>
              <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                حفظ الدرجة والملاحظات
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
