import React, { useEffect, useState, useCallback } from 'react';
import {
  Ban,
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  KeyRound,
  Loader2,
  Plus,
  Search,
  Smartphone,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  EGYPT_GOVERNORATES,
  GRADES,
  getGradeLabel,
  getGradeBadge,
  formatDateAr,
  exportRowsToExcelCSV,
} from '../../lib/constants';
import { useToast } from '../Toast';

export default function AdminStudentsSection({
  courses,
  initialGradeFilter = '',
}: {
  courses: any[];
  initialGradeFilter?: string;
}) {
  const { showToast } = useToast();
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState(initialGradeFilter);
  const [statusFilter, setStatusFilter] = useState('');

  // Edit student modal
  const [editing, setEditing] = useState<any>(null);
  const [editPassword, setEditPassword] = useState('');
  const [saving, setSaving] = useState(false);

  // Student detail modal (courses + results + assign course)
  const [detail, setDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [assignCourseId, setAssignCourseId] = useState('');

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (gradeFilter) qs.set('grade', gradeFilter);
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiRequest<{ students: any[] }>(`/api/admin-users?${qs.toString()}`);
      setStudents(res.students || []);
    } catch (err: any) {
      showToast(err.message || 'تعذر تحميل قائمة الطلاب', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, gradeFilter, statusFilter, showToast]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  useEffect(() => {
    if (initialGradeFilter !== undefined) setGradeFilter(initialGradeFilter);
  }, [initialGradeFilter]);

  const openDetail = async (studentId: number) => {
    setLoadingDetail(true);
    setDetail(null);
    try {
      const res = await apiRequest(`/api/admin-users?student_id=${studentId}`);
      setDetail(res);
    } catch (err: any) {
      showToast(err.message || 'تعذر تحميل ملف الطالب', 'error');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const body: any = {
        id: editing.id,
        full_name: editing.full_name,
        phone: editing.phone,
        parent_phone: editing.parent_phone,
        email: editing.email || '',
        governorate: editing.governorate,
        grade: editing.grade,
        is_active: editing.is_active,
        notes: editing.notes || '',
      };
      if (editPassword.trim()) body.new_password = editPassword.trim();
      await apiRequest('/api/admin-users', { method: 'PUT', body });
      showToast('تم تحديث بيانات الطالب بنجاح', 'success');
      setEditing(null);
      setEditPassword('');
      fetchStudents();
    } catch (err: any) {
      showToast(err.message || 'فشل تحديث بيانات الطالب', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (stu: any) => {
    try {
      await apiRequest('/api/admin-users', {
        method: 'PUT',
        body: { id: stu.id, is_active: !stu.is_active },
      });
      showToast(stu.is_active ? 'تم إيقاف حساب الطالب' : 'تم تفعيل حساب الطالب', 'success');
      fetchStudents();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const deleteStudent = async (stu: any) => {
    if (!window.confirm(`هل أنت متأكد من حذف حساب الطالب "${stu.full_name}" نهائياً؟`)) return;
    try {
      await apiRequest('/api/admin-users', { method: 'DELETE', body: { id: stu.id } });
      showToast('تم حذف الطالب بنجاح', 'success');
      fetchStudents();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const assignCourseToStudent = async () => {
    if (!detail?.student || !assignCourseId) return;
    try {
      await apiRequest('/api/admin-manage', {
        method: 'POST',
        body: {
          resource: 'subscriptions',
          course_id: Number(assignCourseId),
          student_id: detail.student.id,
        },
      });
      showToast('تم إتاحة الكورس للطالب بنجاح', 'success');
      setAssignCourseId('');
      openDetail(detail.student.id);
      fetchStudents();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleExportExcel = () => {
    const headers = [
      'الرقم',
      'الاسم الكامل',
      'هاتف الطالب',
      'هاتف ولي الأمر',
      'البريد الإلكتروني',
      'المحافظة',
      'الصف الدراسي',
      'الحالة',
      'الكورسات المفعلة',
      'الدروس المكتملة',
      'الامتحانات',
      'متوسط الدرجات %',
      'تاريخ التسجيل',
    ];
    const rows = students.map((s) => [
      s.id,
      s.full_name,
      s.phone,
      s.parent_phone || '',
      s.email || '',
      s.governorate || '',
      getGradeLabel(s.grade),
      s.security_locked ? 'محظور أمنياً' : s.is_active ? 'نشط' : 'موقوف',
      s.active_subscriptions,
      s.completed_lessons,
      s.exams_taken,
      s.avg_exam_score,
      formatDateAr(s.created_at),
    ]);
    exportRowsToExcelCSV(`طلاب-منصة-الدحيح-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast('تم تصدير ملف الطلاب بصيغة متوافقة مع Excel بنجاح', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black">إدارة الطلاب</h2>
          <p className="text-sm text-slate-500">عرض وبحث وتعديل وإيقاف وتخصيص كورسات طلاب منصة الدحيح ({students.length} طالب)</p>
        </div>
        <button
          onClick={handleExportExcel}
          disabled={students.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm disabled:opacity-50 transition"
        >
          <Download className="w-4 h-4" />
          تصدير Excel
        </button>
      </div>

      {/* Filters */}
      <div className="grid sm:grid-cols-12 gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="sm:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو هاتف الطالب أو ولي الأمر أو المحافظة..."
            className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <div className="sm:col-span-3">
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-semibold"
          >
            <option value="">جميع الصفوف</option>
            {GRADES.map((g) => (
              <option key={g.id} value={g.id}>{g.label}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-semibold"
          >
            <option value="">جميع الحالات</option>
            <option value="active">نشط فقط</option>
            <option value="suspended">موقوف فقط</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
          </div>
        ) : students.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Users className="w-10 h-10 text-slate-400 mx-auto" />
            <p className="font-bold text-sm">لا يوجد طلاب مطابقون للبحث حالياً</p>
            <p className="text-xs text-slate-500">سيظهر الطلاب هنا تلقائياً فور تسجيلهم عبر بوابة التسجيل.</p>
          </div>
        ) : (
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
              <tr>
                <th className="p-4">الطالب</th>
                <th className="p-4">أرقام الهواتف</th>
                <th className="p-4">الصف والمحافظة</th>
                <th className="p-4">الأداء</th>
                <th className="p-4">الحالة</th>
                <th className="p-4">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {students.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="p-4">
                    <div className="font-extrabold">{s.full_name}</div>
                    <div className="text-[11px] text-slate-500">مسجل: {formatDateAr(s.created_at)}</div>
                  </td>
                  <td className="p-4 text-xs space-y-0.5">
                    <div className="font-bold">الطالب: {s.phone}</div>
                    <div className="text-slate-500">ولي الأمر: {s.parent_phone || '—'}</div>
                    {s.email && <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">{s.email}</div>}
                  </td>
                  <td className="p-4">
                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getGradeBadge(s.grade)}`}>
                      {getGradeLabel(s.grade)}
                    </span>
                    <div className="text-xs text-slate-500 mt-1">{s.governorate || '—'}</div>
                  </td>
                  <td className="p-4 text-xs space-y-0.5">
                    <div>اشتراكات: <strong>{s.active_subscriptions}</strong> • دروس: <strong>{s.completed_lessons}</strong></div>
                    <div>امتحانات: <strong>{s.exams_taken}</strong> • متوسط: <strong className="text-indigo-500">{s.avg_exam_score}%</strong></div>
                    <div className="text-slate-500 flex items-center gap-1">
                      <Smartphone className="w-3 h-3 text-cyan-500" />
                      أجهزة نشطة: <strong>{s.active_devices || 0}</strong>
                    </div>
                  </td>
                  <td className="p-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        s.security_locked
                          ? 'bg-rose-600/20 text-rose-500'
                          : s.is_active
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-amber-500/15 text-amber-500'
                      }`}
                    >
                      {s.security_locked ? 'محظور أمنياً' : s.is_active ? 'نشط' : 'موقوف'}
                    </span>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => openDetail(s.id)}
                        title="عرض التفاصيل وتخصيص الكورسات"
                        className="p-2 rounded-lg bg-indigo-500/10 text-indigo-500 hover:bg-indigo-500 hover:text-white transition"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          setEditing({ ...s });
                          setEditPassword('');
                        }}
                        title="تعديل بيانات الطالب"
                        className="p-2 rounded-lg bg-cyan-500/10 text-cyan-500 hover:bg-cyan-500 hover:text-white transition"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={async () => {
                          if (!window.confirm(`فصل جميع الأجهزة النشطة للطالب "${s.full_name}"؟`)) return;
                          try {
                            await apiRequest('/api/admin-users', { method: 'PUT', body: { id: s.id, clear_sessions: true } });
                            showToast('تم فصل جميع أجهزة الطالب بنجاح', 'success');
                            fetchStudents();
                          } catch (err: any) {
                            showToast(err.message, 'error');
                          }
                        }}
                        title="فصل جميع أجهزة الطالب النشطة"
                        className="p-2 rounded-lg bg-violet-500/10 text-violet-500 hover:bg-violet-500 hover:text-white transition"
                      >
                        <Smartphone className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => toggleActive(s)}
                        title={s.is_active ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                        className={`p-2 rounded-lg transition ${
                          s.is_active
                            ? 'bg-amber-500/10 text-amber-500 hover:bg-amber-500 hover:text-white'
                            : 'bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-white'
                        }`}
                      >
                        {s.is_active ? <Ban className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => deleteStudent(s)}
                        title="حذف الطالب"
                        className="p-2 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Edit Student Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">تعديل بيانات الطالب</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1">الاسم الكامل</label>
                <input
                  required
                  value={editing.full_name}
                  onChange={(e) => setEditing({ ...editing, full_name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">هاتف الطالب</label>
                <input
                  required
                  value={editing.phone}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">هاتف ولي الأمر</label>
                <input
                  value={editing.parent_phone || ''}
                  onChange={(e) => setEditing({ ...editing, parent_phone: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1">البريد الإلكتروني المسجل (تعديل الإدارة فقط)</label>
                <input
                  type="email"
                  dir="ltr"
                  value={editing.email || ''}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  placeholder="student@example.com"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-right"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">الصف الدراسي</label>
                <select
                  value={editing.grade || '1st'}
                  onChange={(e) => setEditing({ ...editing, grade: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                >
                  {GRADES.map((g) => (
                    <option key={g.id} value={g.id}>{g.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">المحافظة</label>
                <select
                  value={editing.governorate || 'القاهرة'}
                  onChange={(e) => setEditing({ ...editing, governorate: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                >
                  {EGYPT_GOVERNORATES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1 flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                  تعيين كلمة مرور جديدة للطالب (اختياري)
                </label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="اتركه فارغاً للإبقاء على كلمة المرور الحالية"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1">ملاحظات الإدارة</label>
                <textarea
                  rows={2}
                  value={editing.notes || ''}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold">
                إلغاء
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold flex items-center gap-2">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                حفظ التعديلات
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Student Detail & Course Assignment Modal */}
      {(detail || loadingDetail) && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-5 max-h-[88vh] overflow-y-auto">
            {loadingDetail ? (
              <div className="py-14 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-indigo-500" /></div>
            ) : detail ? (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xl font-black">{detail.student.full_name}</h3>
                    <p className="text-xs text-slate-500">
                      {getGradeLabel(detail.student.grade)} • {detail.student.governorate} • {detail.student.phone}
                    </p>
                  </div>
                  <button onClick={() => setDetail(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Quick Grant Course */}
                <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 space-y-2.5">
                  <div className="font-extrabold text-xs flex items-center gap-1.5 text-indigo-600 dark:text-cyan-400">
                    <BookOpen className="w-4 h-4" />
                    تخصيص وإتاحة كورس لهذا الطالب مباشرة
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={assignCourseId}
                      onChange={(e) => setAssignCourseId(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      <option value="">اختر الكورس...</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>{c.title} ({getGradeLabel(c.grade)})</option>
                      ))}
                    </select>
                    <button
                      onClick={assignCourseToStudent}
                      disabled={!assignCourseId}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center gap-1 disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      إتاحة
                    </button>
                  </div>
                </div>

                {/* Subscriptions */}
                <div>
                  <h4 className="font-extrabold text-sm mb-2">اشتراكات الطالب ({detail.subscriptions?.length || 0})</h4>
                  {detail.subscriptions?.length === 0 ? (
                    <p className="text-xs text-slate-500">لا توجد اشتراكات مخصصة بعد.</p>
                  ) : (
                    <div className="space-y-2">
                      {detail.subscriptions.map((sub: any) => (
                        <div key={sub.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                          <span className="font-bold">{sub.course_title}</span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-bold">{sub.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Exam Results */}
                <div>
                  <h4 className="font-extrabold text-sm mb-2">نتائج الامتحانات ({detail.attempts?.length || 0})</h4>
                  {detail.attempts?.length === 0 ? (
                    <p className="text-xs text-slate-500">لم يخض الطالب أي امتحان بعد.</p>
                  ) : (
                    <div className="space-y-2">
                      {detail.attempts.map((a: any) => (
                        <div key={a.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold">{a.exam_title}</div>
                            <div className="text-slate-500">{formatDateAr(a.submitted_at || a.started_at)}</div>
                          </div>
                          <div className="text-left">
                            <div className="font-black text-indigo-500">{a.percentage}%</div>
                            <div className="text-[11px]">{a.score}/{a.total_marks}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
