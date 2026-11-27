import React, { useEffect, useState, useCallback } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, uploadFileAsAdmin } from '../../lib/api';
import { GRADES, EXAM_TYPES, getGradeLabel, getExamTypeLabel, formatDateAr } from '../../lib/constants';
import { useToast } from '../Toast';
import { SimpleBarChart } from '../Charts';

export default function AdminExamsSections({
  section,
  courses,
  units,
  lessons,
}: {
  section: 'exams' | 'questions' | 'results';
  courses: any[];
  units: any[];
  lessons: any[];
}) {
  const { showToast } = useToast();
  const [exams, setExams] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Exam form
  const [examEditId, setExamEditId] = useState<number | null>(null);
  const [examForm, setExamForm] = useState({
    title: '',
    description: '',
    grade: '3rd',
    course_id: '',
    unit_id: '',
    lesson_id: '',
    exam_type: 'comprehensive',
    duration_minutes: 30,
    pass_percentage: 50,
    max_attempts: 1,
    starts_at: '',
    ends_at: '',
    show_answers_after_submit: true,
    is_published: true,
  });

  // Question form
  const [selectedExamFilter, setSelectedExamFilter] = useState('');
  const [qEditId, setQEditId] = useState<number | null>(null);
  const [qForm, setQForm] = useState({
    exam_id: '',
    question_text: '',
    question_image_url: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_option: 'a',
    explanation: '',
    marks: 1,
    sort_order: 0,
  });

  // Results filter
  const [resExamFilter, setResExamFilter] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [exRes, qRes, rRes] = await Promise.all([
        apiRequest<{ exams: any[] }>('/api/exams?scope=admin&resource=exams'),
        apiRequest<{ questions: any[] }>(`/api/exams?scope=admin&resource=questions${selectedExamFilter ? `&exam_id=${selectedExamFilter}` : ''}`),
        apiRequest<{ results: any[] }>(`/api/exams?scope=admin&resource=results${resExamFilter ? `&exam_id=${resExamFilter}` : ''}`),
      ]);
      setExams(exRes.exams || []);
      setQuestions(qRes.questions || []);
      setResults(rRes.results || []);
    } catch (err: any) {
      showToast(err.message || 'تعذر تحميل بيانات الامتحانات', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedExamFilter, resExamFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const saveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/exams', {
        method: examEditId ? 'PUT' : 'POST',
        body: {
          scope: 'admin',
          resource: 'exam',
          ...(examEditId ? { id: examEditId } : {}),
          ...examForm,
          course_id: examForm.course_id ? Number(examForm.course_id) : null,
          unit_id: examForm.unit_id ? Number(examForm.unit_id) : null,
          lesson_id: examForm.lesson_id ? Number(examForm.lesson_id) : null,
          starts_at: examForm.starts_at || null,
          ends_at: examForm.ends_at || null,
        },
      });
      showToast(examEditId ? 'تم تعديل الامتحان بنجاح' : 'تم إنشاء الامتحان بنجاح', 'success');
      setExamEditId(null);
      setExamForm({
        title: '',
        description: '',
        grade: '3rd',
        course_id: '',
        unit_id: '',
        lesson_id: '',
        exam_type: 'comprehensive',
        duration_minutes: 30,
        pass_percentage: 50,
        max_attempts: 1,
        starts_at: '',
        ends_at: '',
        show_answers_after_submit: true,
        is_published: true,
      });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleExamPublish = async (ex: any) => {
    try {
      await apiRequest('/api/exams', {
        method: 'PUT',
        body: { scope: 'admin', resource: 'exam', id: ex.id, is_published: !ex.is_published },
      });
      showToast(ex.is_published ? 'تم إخفاء الامتحان' : 'تم نشر الامتحان', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const deleteExamItem = async (resource: 'exam' | 'question' | 'attempt', id: number, msg: string) => {
    if (!window.confirm(msg)) return;
    try {
      await apiRequest('/api/exams', { method: 'DELETE', body: { scope: 'admin', resource, id } });
      showToast('تم تنفيذ العملية بنجاح', 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const saveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/exams', {
        method: qEditId ? 'PUT' : 'POST',
        body: {
          scope: 'admin',
          resource: 'question',
          ...(qEditId ? { id: qEditId } : {}),
          ...qForm,
          exam_id: Number(qForm.exam_id),
        },
      });
      showToast(qEditId ? 'تم تعديل السؤال بنجاح' : 'تمت إضافة السؤال بنجاح (الإجابة الصحيحة محفوظة بأمان على الخادم)', 'success');
      setQEditId(null);
      setQForm({
        exam_id: qForm.exam_id,
        question_text: '',
        question_image_url: '',
        option_a: '',
        option_b: '',
        option_c: '',
        option_d: '',
        correct_option: 'a',
        explanation: '',
        marks: 1,
        sort_order: 0,
      });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const examNameMap = Object.fromEntries(exams.map((e) => [e.id, e.title]));

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  // ================= 1. EXAMS =================
  if (section === 'exams') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-black">إدارة الامتحانات</h2>
          <p className="text-sm text-slate-500">إنشاء وجدولة امتحانات الدروس والوحدات والامتحانات الشاملة</p>
        </div>

        <form onSubmit={saveExam} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="font-extrabold text-base">{examEditId ? 'تعديل الامتحان' : 'إنشاء امتحان جديد'}</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">عنوان الامتحان *</label>
              <input
                required
                value={examForm.title}
                onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                placeholder="مثال: امتحان شامل على الفصل الأول – الكهربية"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الصف الدراسي *</label>
              <select
                value={examForm.grade}
                onChange={(e) => setExamForm({ ...examForm, grade: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              >
                {GRADES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">نوع الامتحان</label>
              <select
                value={examForm.exam_type}
                onChange={(e) => setExamForm({ ...examForm, exam_type: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              >
                {EXAM_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">ربط بكورس (اختياري)</label>
              <select
                value={examForm.course_id}
                onChange={(e) => setExamForm({ ...examForm, course_id: e.target.value, unit_id: '', lesson_id: '' })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              >
                <option value="">عام لكل طلاب الصف</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold mb-1">المدة (د)</label>
                <input
                  type="number"
                  min={1}
                  value={examForm.duration_minutes}
                  onChange={(e) => setExamForm({ ...examForm, duration_minutes: Number(e.target.value) })}
                  className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">النجاح %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={examForm.pass_percentage}
                  onChange={(e) => setExamForm({ ...examForm, pass_percentage: Number(e.target.value) })}
                  className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">المحاولات</label>
                <input
                  type="number"
                  min={1}
                  value={examForm.max_attempts}
                  onChange={(e) => setExamForm({ ...examForm, max_attempts: Number(e.target.value) })}
                  className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">موعد البداية (اختياري)</label>
              <input
                type="datetime-local"
                value={examForm.starts_at}
                onChange={(e) => setExamForm({ ...examForm, starts_at: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">موعد النهاية (اختياري)</label>
              <input
                type="datetime-local"
                value={examForm.ends_at}
                onChange={(e) => setExamForm({ ...examForm, ends_at: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">ربط بوحدة / درس (اختياري)</label>
              <select
                value={examForm.unit_id}
                onChange={(e) => setExamForm({ ...examForm, unit_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
              >
                <option value="">بدون وحدة محددة</option>
                {units.filter((u) => !examForm.course_id || String(u.course_id) === examForm.course_id).map((u) => (
                  <option key={u.id} value={u.id}>{u.title}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-5 text-xs font-bold">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={examForm.show_answers_after_submit}
                  onChange={(e) => setExamForm({ ...examForm, show_answers_after_submit: e.target.checked })}
                />
                إظهار الإجابات الصحيحة للطالب بعد التسليم فقط
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={examForm.is_published}
                  onChange={(e) => setExamForm({ ...examForm, is_published: e.target.checked })}
                />
                منشور للطلاب
              </label>
            </div>
            <div className="flex gap-2">
              {examEditId && <button type="button" onClick={() => setExamEditId(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">إلغاء</button>}
              <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm flex items-center gap-2">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {examEditId ? 'حفظ الامتحان' : 'إنشاء الامتحان'}
              </button>
            </div>
          </div>
        </form>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {exams.length === 0 ? (
            <div className="sm:col-span-2 lg:col-span-3 p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
              لم يتم إنشاء أي امتحانات بعد.
            </div>
          ) : (
            exams.map((ex) => (
              <div key={ex.id} className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-500">
                    {getExamTypeLabel(ex.exam_type)}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${ex.is_published ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/15 text-slate-500'}`}>
                    {ex.is_published ? 'منشور' : 'مخفي'}
                  </span>
                </div>
                <h4 className="font-extrabold text-sm">{ex.title}</h4>
                <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-500">
                  <div>الصف: <strong>{getGradeLabel(ex.grade)}</strong></div>
                  <div>المدة: <strong>{ex.duration_minutes} د</strong></div>
                  <div>الأسئلة: <strong>{ex.questions_count}</strong></div>
                  <div>المحاولات: <strong>{ex.attempts_count}</strong> ({ex.avg_percentage}%)</div>
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => {
                      setExamEditId(ex.id);
                      setExamForm({
                        title: ex.title,
                        description: ex.description || '',
                        grade: ex.grade,
                        course_id: ex.course_id ? String(ex.course_id) : '',
                        unit_id: ex.unit_id ? String(ex.unit_id) : '',
                        lesson_id: ex.lesson_id ? String(ex.lesson_id) : '',
                        exam_type: ex.exam_type || 'comprehensive',
                        duration_minutes: ex.duration_minutes || 30,
                        pass_percentage: ex.pass_percentage ?? 50,
                        max_attempts: ex.max_attempts || 1,
                        starts_at: ex.starts_at ? ex.starts_at.slice(0, 16) : '',
                        ends_at: ex.ends_at ? ex.ends_at.slice(0, 16) : '',
                        show_answers_after_submit: Boolean(ex.show_answers_after_submit),
                        is_published: Boolean(ex.is_published),
                      });
                    }}
                    className="flex-1 py-2 rounded-lg bg-cyan-500/10 text-cyan-500 text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> تعديل
                  </button>
                  <button onClick={() => toggleExamPublish(ex)} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800">
                    {ex.is_published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => deleteExamItem('exam', ex.id, `حذف الامتحان "${ex.title}" وجميع أسئلته؟`)}
                    className="p-2 rounded-lg bg-rose-500/10 text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // ================= 2. QUESTION BANK =================
  if (section === 'questions') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-black">بنك الأسئلة والاختيارات</h2>
          <p className="text-sm text-slate-500">إضافة أسئلة الاختيار من متعدد وتحديد الإجابات الصحيحة (تبقى محمية على الخادم ولا تُرسل للطلاب قبل التسليم)</p>
        </div>

        <form onSubmit={saveQuestion} className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="font-extrabold text-base">{qEditId ? 'تعديل السؤال' : 'إضافة سؤال جديد'}</h3>
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">الامتحان *</label>
              <select
                required
                value={qForm.exam_id}
                onChange={(e) => setQForm({ ...qForm, exam_id: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              >
                <option value="">اختر الامتحان...</option>
                {exams.map((e) => <option key={e.id} value={e.id}>{e.title} ({getGradeLabel(e.grade)})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">درجة السؤال</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={qForm.marks}
                onChange={(e) => setQForm({ ...qForm, marks: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold mb-1">نص السؤال *</label>
              <textarea
                required
                rows={2}
                value={qForm.question_text}
                onChange={(e) => setQForm({ ...qForm, question_text: e.target.value })}
                placeholder="اكتب نص السؤال الفيزيائي بوضوح..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold mb-1">صورة توضيحية للسؤال / دائرة كهربية (اختياري)</label>
              <div className="flex gap-2">
                <input
                  value={qForm.question_image_url}
                  onChange={(e) => setQForm({ ...qForm, question_image_url: e.target.value })}
                  placeholder="رابط الصورة أو ارفع صورة..."
                  className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
                <label className="cursor-pointer px-4 py-2 rounded-xl bg-indigo-500/15 text-indigo-500 text-xs font-bold flex items-center gap-1.5">
                  <Upload className="w-4 h-4" /> رفع
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const res = await uploadFileAsAdmin(f, 'questions');
                        setQForm((prev) => ({ ...prev, question_image_url: res.url }));
                        showToast('تم رفع صورة السؤال', 'success');
                      } catch (err: any) {
                        showToast(err.message, 'error');
                      }
                    }}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الاختيار أ *</label>
              <input required value={qForm.option_a} onChange={(e) => setQForm({ ...qForm, option_a: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الاختيار ب *</label>
              <input required value={qForm.option_b} onChange={(e) => setQForm({ ...qForm, option_b: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الاختيار ج *</label>
              <input required value={qForm.option_c} onChange={(e) => setQForm({ ...qForm, option_c: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الاختيار د *</label>
              <input required value={qForm.option_d} onChange={(e) => setQForm({ ...qForm, option_d: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-emerald-600 dark:text-emerald-400">الإجابة الصحيحة *</label>
              <select
                value={qForm.correct_option}
                onChange={(e) => setQForm({ ...qForm, correct_option: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-sm font-bold"
              >
                <option value="a">الاختيار أ</option>
                <option value="b">الاختيار ب</option>
                <option value="c">الاختيار ج</option>
                <option value="d">الاختيار د</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">تفسير الحل (اختياري)</label>
              <input
                value={qForm.explanation}
                onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })}
                placeholder="يظهر للطالب بعد التسليم فقط"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm">
              {qEditId ? 'حفظ السؤال' : 'إضافة السؤال للامتحان'}
            </button>
            {qEditId && <button type="button" onClick={() => setQEditId(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">إلغاء</button>}
          </div>
        </form>

        <select
          value={selectedExamFilter}
          onChange={(e) => setSelectedExamFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold"
        >
          <option value="">عرض أسئلة جميع الامتحانات</option>
          {exams.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>

        <div className="space-y-3">
          {questions.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
              لا توجد أسئلة مضافة بعد.
            </div>
          ) : (
            questions.map((q, idx) => (
              <div key={q.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold text-indigo-500 mb-1">{examNameMap[q.exam_id] || `امتحان #${q.exam_id}`} • {q.marks} درجة</div>
                    <div className="font-extrabold text-sm">{idx + 1}. {q.question_text}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => {
                        setQEditId(q.id);
                        setQForm({
                          exam_id: String(q.exam_id),
                          question_text: q.question_text,
                          question_image_url: q.question_image_url || '',
                          option_a: q.option_a,
                          option_b: q.option_b,
                          option_c: q.option_c,
                          option_d: q.option_d,
                          correct_option: q.correct_option,
                          explanation: q.explanation || '',
                          marks: Number(q.marks || 1),
                          sort_order: Number(q.sort_order || 0),
                        });
                      }}
                      className="p-2 rounded-lg bg-cyan-500/10 text-cyan-500"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteExamItem('question', q.id, 'هل تريد حذف هذا السؤال؟')}
                      className="p-2 rounded-lg bg-rose-500/10 text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-2 text-xs pt-1">
                  {(['a', 'b', 'c', 'd'] as const).map((opt) => (
                    <div
                      key={opt}
                      className={`px-3 py-2 rounded-lg border ${
                        q.correct_option === opt
                          ? 'bg-emerald-500/15 border-emerald-500/40 font-extrabold text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      ({opt.toUpperCase()}) {q[`option_${opt}`]} {q.correct_option === opt && '✓'}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // ================= 3. RESULTS & ANALYTICS =================
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black">نتائج الامتحانات وتحليل الأداء</h2>
          <p className="text-sm text-slate-500">متابعة نتائج جميع الطلاب وإعادة ضبط المحاولات عند الحاجة</p>
        </div>
        <select
          value={resExamFilter}
          onChange={(e) => setResExamFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold"
        >
          <option value="">نتائج جميع الامتحانات</option>
          {exams.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
      </div>

      {exams.length > 0 && (
        <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-extrabold text-sm mb-4">متوسط الدرجات لكل امتحان</h3>
          <SimpleBarChart
            data={exams.slice(0, 6).map((e) => ({ label: e.title, value: e.avg_percentage || 0 }))}
            unit="%"
          />
        </div>
      )}

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        {results.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">لا توجد محاولات امتحانات مسجلة بعد.</div>
        ) : (
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
              <tr>
                <th className="p-4">الطالب</th>
                <th className="p-4">الامتحان</th>
                <th className="p-4">الدرجة</th>
                <th className="p-4">النسبة</th>
                <th className="p-4">الحالة</th>
                <th className="p-4">التاريخ</th>
                <th className="p-4">إعادة ضبط</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {results.map((r) => (
                <tr key={r.id}>
                  <td className="p-4">
                    <div className="font-bold">{r.student_name}</div>
                    <div className="text-[11px] text-slate-500">{r.student_phone}</div>
                  </td>
                  <td className="p-4 font-semibold">{r.exam_title}</td>
                  <td className="p-4 font-extrabold">{r.score} / {r.total_marks}</td>
                  <td className="p-4 font-black text-indigo-500">{r.percentage}%</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${r.status !== 'submitted' ? 'bg-amber-500/15 text-amber-500' : r.passed ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>
                      {r.status !== 'submitted' ? 'قيد الحل' : r.passed ? 'ناجح' : 'راسب'}
                    </span>
                  </td>
                  <td className="p-4 text-xs text-slate-500">{formatDateAr(r.submitted_at || r.started_at)}</td>
                  <td className="p-4">
                    <button
                      onClick={() => deleteExamItem('attempt', r.id, 'هل تريد حذف وإعادة ضبط هذه المحاولة للسماح للطالب بالإعادة؟')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-bold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> إعادة ضبط
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
