import React, { useEffect, useState, useCallback } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Lock,
  Mail,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatDateAr, getGradeLabel } from '../../lib/constants';
import { useToast } from '../Toast';

const EVENT_LABELS: Record<string, { label: string; color: string }> = {
  otp_sent: { label: 'إرسال كود تحقق', color: 'text-cyan-500 bg-cyan-500/10' },
  otp_failed: { label: 'محاولة كود خاطئة', color: 'text-amber-500 bg-amber-500/10' },
  otp_verified: { label: 'نجاح التحقق بالكود', color: 'text-emerald-500 bg-emerald-500/10' },
  account_locked: { label: 'حظر أمني للحساب', color: 'text-rose-500 bg-rose-500/15' },
  account_unlocked: { label: 'رفع الحظر بواسطة الإدارة', color: 'text-emerald-500 bg-emerald-500/15' },
  password_reset_success: { label: 'تغيير كلمة المرور', color: 'text-indigo-500 bg-indigo-500/10' },
  profile_edit_blocked: { label: 'محاولة تعديل بيانات مرفوضة', color: 'text-rose-500 bg-rose-500/10' },
  email_verified: { label: 'توثيق البريد الإلكتروني', color: 'text-emerald-500 bg-emerald-500/10' },
};

export default function AdminLockedAccountsSection({ onRefreshOverview }: { onRefreshOverview: () => void }) {
  const { showToast } = useToast();
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'locked' | 'all'>('locked');

  // Detail & audit logs modal
  const [selected, setSelected] = useState<any>(null);

  // Unlock modal
  const [unlockTarget, setUnlockTarget] = useState<any>(null);
  const [unlockReason, setUnlockReason] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const loadLocked = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ accounts: any[] }>('/api/admin-manage?resource=locked-accounts');
      setAccounts(res.accounts || []);
    } catch (err: any) {
      showToast(err.message || 'تعذر تحميل الحسابات المحظورة أمنياً', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadLocked();
  }, [loadLocked]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockTarget) return;
    if (unlockReason.trim().length < 3) {
      showToast('يرجى إدخال سبب رفع الحظر بعد التحقق من هوية الطالب', 'error');
      return;
    }

    setUnlocking(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin-manage', {
        method: 'PUT',
        body: {
          resource: 'unlock-account',
          user_id: unlockTarget.user_id,
          unlock_reason: unlockReason.trim(),
        },
      });
      showToast(res.message, 'success');
      setUnlockTarget(null);
      setUnlockReason('');
      setSelected(null);
      await loadLocked();
      onRefreshOverview();
    } catch (err: any) {
      showToast(err.message || 'تعذر رفع الحظر', 'error');
    } finally {
      setUnlocking(false);
    }
  };

  const filtered = accounts.filter((a) => {
    if (filter === 'locked' && !a.security_locked) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (a.full_name || '').toLowerCase().includes(q) ||
      (a.phone || '').includes(q) ||
      (a.email || '').toLowerCase().includes(q)
    );
  });

  const activeLockedCount = accounts.filter((a) => a.security_locked).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-rose-500" />
            الحسابات المحظورة أمنياً
          </h2>
          <p className="text-sm text-slate-500">
            مراجعة الحسابات المعلقة بسبب محاولات تحقق خاطئة متكررة والتحقق من هوية الطالب قبل رفع الحظر
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilter('locked')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
              filter === 'locked'
                ? 'bg-rose-600 text-white shadow-md shadow-rose-500/25'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
            }`}
          >
            المحظورة حالياً ({activeLockedCount})
          </button>
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
              filter === 'all'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
            }`}
          >
            السجل الكامل ({accounts.length})
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="relative max-w-lg">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم الطالب أو رقم الهاتف أو البريد الإلكتروني..."
            className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Accounts Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <ShieldCheck className="w-11 h-11 text-emerald-500 mx-auto opacity-80" />
            <p className="font-extrabold text-sm">
              {filter === 'locked' ? 'لا توجد حسابات محظورة أمنياً حالياً' : 'لا توجد سجلات حظر أمني'}
            </p>
            <p className="text-xs text-slate-500">
              عندما يُدخل أي طالب كود التحقق بشكل خاطئ 3 مرات متتالية سيظهر حسابه هنا فوراً للمراجعة.
            </p>
          </div>
        ) : (
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
              <tr>
                <th className="p-4">الطالب والهاتف</th>
                <th className="p-4">البريد المسجل</th>
                <th className="p-4">سبب الحظر</th>
                <th className="p-4">المحاولات الخاطئة</th>
                <th className="p-4">تاريخ الحظر</th>
                <th className="p-4">الحالة</th>
                <th className="p-4">إجراءات الإدارة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((acc) => (
                <tr key={acc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="p-4">
                    <div className="font-extrabold">{acc.full_name}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3" /> {acc.phone} • {getGradeLabel(acc.grade)}
                    </div>
                  </td>
                  <td className="p-4 text-xs font-mono" dir="ltr">
                    {acc.email || '—'}
                  </td>
                  <td className="p-4 text-xs max-w-xs">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">{acc.lock_reason || '—'}</div>
                    {!acc.security_locked && acc.unlock_reason && (
                      <div className="text-[11px] text-emerald-500 mt-1">سبب فك الحظر: {acc.unlock_reason}</div>
                    )}
                  </td>
                  <td className="p-4 text-center">
                    <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500 font-black text-xs">
                      {acc.failed_otp_count || 3} محاولات
                    </span>
                  </td>
                  <td className="p-4 text-xs text-slate-500">{formatDateAr(acc.locked_at)}</td>
                  <td className="p-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold ${
                        acc.security_locked
                          ? 'bg-rose-500/15 text-rose-500'
                          : 'bg-emerald-500/15 text-emerald-500'
                      }`}
                    >
                      {acc.security_locked ? (
                        <>
                          <Lock className="w-3 h-3" /> محظور أمنياً
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3 h-3" /> تم رفع الحظر
                        </>
                      )}
                    </span>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setSelected(acc)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-500 hover:bg-indigo-500 hover:text-white text-xs font-bold inline-flex items-center gap-1 transition"
                      >
                        <Eye className="w-3.5 h-3.5" /> السجل والتفاصيل
                      </button>
                      {acc.security_locked && (
                        <button
                          onClick={() => {
                            setUnlockTarget(acc);
                            setUnlockReason('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 transition"
                        >
                          <Unlock className="w-3.5 h-3.5" /> رفع الحظر
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Security Audit Log & Account Details Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-5 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black">تفاصيل الحظر وسجل محاولات التحقق</h3>
                <p className="text-xs text-slate-500 mt-0.5">{selected.full_name} • {selected.phone}</p>
              </div>
              <button onClick={() => setSelected(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500 mb-0.5">البريد الإلكتروني المسجل</div>
                <div className="font-bold font-mono flex items-center gap-1.5"><Mail className="w-3.5 h-3.5 text-cyan-500" /> {selected.email}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500 mb-0.5">هاتف ولي الأمر (للتأكد من الهوية)</div>
                <div className="font-bold">{selected.parent_phone || '—'} • {selected.governorate || ''}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 sm:col-span-2">
                <div className="font-bold text-rose-600 dark:text-rose-400">سبب الحظر: {selected.lock_reason || '—'}</div>
                <div className="text-[11px] text-slate-500 mt-1">
                  وقت الحظر: {formatDateAr(selected.locked_at)} • عدد المحاولات الخاطئة: {selected.failed_otp_count}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="font-extrabold text-sm flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-500" />
                سجل محاولات التحقق والأحداث الأمنية ({selected.logs?.length || 0})
              </h4>
              {!selected.logs || selected.logs.length === 0 ? (
                <p className="text-xs text-slate-500">لا توجد أحداث مسجلة.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {selected.logs.map((log: any) => {
                    const meta = EVENT_LABELS[log.event_type] || { label: log.event_type, color: 'text-slate-500 bg-slate-500/10' };
                    return (
                      <div key={log.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2 text-xs">
                        <div className="space-y-1">
                          <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold ${meta.color}`}>
                            {meta.label}
                          </span>
                          <div className="text-slate-700 dark:text-slate-300">{log.details}</div>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">{formatDateAr(log.created_at)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button onClick={() => setSelected(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                إغلاق
              </button>
              {selected.security_locked && (
                <button
                  onClick={() => {
                    setUnlockTarget(selected);
                    setUnlockReason('');
                  }}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Unlock className="w-4 h-4" />
                  رفع الحظر وإعادة التفعيل
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unlock Account Modal */}
      {unlockTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleUnlock}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <Unlock className="w-5 h-5" />
                رفع الحظر الأمني وإعادة التفعيل
              </h3>
              <button type="button" onClick={() => setUnlockTarget(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4" /> تأكيد هوية صاحب الحساب
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                الطالب: <strong>{unlockTarget.full_name}</strong> ({unlockTarget.phone}) — البريد: <span dir="ltr">{unlockTarget.email}</span>
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">سبب رفع الحظر (يُسجل في سجل الأمان) *</label>
              <textarea
                required
                rows={3}
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="مثال: تم التواصل مع الطالب وولي الأمر والتحقق من الهوية..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setUnlockTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                إلغاء
              </button>
              <button
                type="submit"
                disabled={unlocking}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-2"
              >
                {unlocking && <Loader2 className="w-4 h-4 animate-spin" />}
                تأكيد رفع الحظر
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
