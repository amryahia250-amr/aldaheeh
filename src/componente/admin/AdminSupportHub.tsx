import React, { useEffect, useState, useCallback } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  Headphones,
  HelpCircle,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  MessageCircle,
  Paperclip,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Ticket,
  Trash2,
  Unlock,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest, uploadTicketAttachment } from '../../lib/api';
import { formatDateAr, getGradeLabel } from '../../lib/constants';
import { useToast } from '../Toast';
import { SimpleBarChart } from '../Charts';
import SupportChatPanel from '../SupportChatPanel';

export type SupportSubTab = 'tickets' | 'inbox' | 'analytics' | 'assigned' | 'faqs';

const STATUS_TABS = [
  { id: 'all', label: 'الكل' },
  { id: 'open', label: 'مفتوح' },
  { id: 'in_progress', label: 'قيد التنفيذ' },
  { id: 'resolved', label: 'نجح / تم الحل' },
  { id: 'closed', label: 'مغلق' },
  { id: 'failed', label: 'فشل' },
];

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  open: { label: 'مفتوح', cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  in_progress: { label: 'قيد التنفيذ', cls: 'bg-violet-500/15 text-violet-600 dark:text-violet-400' },
  waiting_student: { label: 'بانتظار الطالب', cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  resolved: { label: 'نجح / تم الحل', cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  closed: { label: 'مغلق', cls: 'bg-slate-500/15 text-slate-500' },
  failed: { label: 'فشل', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400' },
};

const PRIORITY_BADGE: Record<string, { label: string; cls: string }> = {
  low: { label: 'منخفضة', cls: 'bg-slate-500/15 text-slate-500' },
  normal: { label: 'عادية', cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  high: { label: 'مرتفعة', cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  urgent: { label: 'عاجلة', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400' },
};

export default function AdminSupportHub({
  subTab,
  students,
  onUnreadChange,
}: {
  subTab: SupportSubTab;
  students: any[];
  onUnreadChange?: () => void;
}) {
  const { showToast } = useToast();

  // Tickets & Assigned state
  const [tickets, setTickets] = useState<any[]>([]);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');

  // Create Ticket Modal (Admin creates ticket for a student)
  const [createOpen, setCreateOpen] = useState(false);
  const [newTicket, setNewTicket] = useState({
    student_id: '',
    subject: '',
    category: 'technical',
    priority: 'normal',
    assigned_to_name: 'المدير الرئيسي',
    message: '',
  });
  const [saving, setSaving] = useState(false);

  // Quick Reply Drawer for any clicked ticket (allows Admin Owner to reply directly!)
  const [replyTicket, setReplyTicket] = useState<any>(null);
  const [replyMessages, setReplyMessages] = useState<any[]>([]);
  const [loadingReply, setLoadingReply] = useState(false);
  const [replyInput, setReplyInput] = useState('');
  const [replyAtt, setReplyAtt] = useState<any>(null);

  // Analytics state
  const [analyticsDays, setAnalyticsDays] = useState<7 | 14 | 30>(14);
  const [analytics, setAnalytics] = useState<any>(null);

  // FAQs state
  const [faqs, setFaqs] = useState<any[]>([]);
  const [faqSearch, setFaqSearch] = useState('');
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [faqEditId, setFaqEditId] = useState<number | null>(null);
  const [faqForm, setFaqForm] = useState({ question: '', answer: '', tags: '', is_published: true });

  const loadData = useCallback(async () => {
    if (subTab === 'inbox') return;
    setLoading(true);
    try {
      if (subTab === 'tickets' || subTab === 'assigned') {
        const qs = new URLSearchParams();
        if (statusFilter !== 'all') qs.set('status', statusFilter);
        if (search.trim()) qs.set('search', search.trim());
        if (subTab === 'assigned') qs.set('assigned', 'المدير الرئيسي');
        const res = await apiRequest<any>(`/api/chat${qs.toString() ? `?${qs.toString()}` : ''}`);
        setTickets(res.conversations || []);
        setChatEnabled(Boolean(res.chat_enabled));
      } else if (subTab === 'analytics') {
        const res = await apiRequest<any>(`/api/chat?resource=analytics&days=${analyticsDays}`);
        setAnalytics(res);
      } else if (subTab === 'faqs') {
        const res = await apiRequest<{ faqs: any[] }>('/api/chat?resource=faqs');
        setFaqs(res.faqs || []);
      }
    } catch (err: any) {
      showToast(err.message || 'تعذر تحميل بيانات الدعم', 'error');
    } finally {
      setLoading(false);
    }
  }, [subTab, statusFilter, search, analyticsDays, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openTicketReplyDrawer = async (ticket: any, silent = false) => {
    setReplyTicket(ticket);
    if (!silent) {
      setReplyMessages([]);
      setReplyInput('');
      setReplyAtt(null);
      setLoadingReply(true);
    }
    try {
      const res = await apiRequest<any>(`/api/chat?conversation_id=${ticket.id}`);
      setReplyMessages(res.messages || []);
      const fresh = (res.conversations || []).find((c: any) => c.id === ticket.id);
      if (fresh) setReplyTicket(fresh);
      onUnreadChange?.();
    } catch (err: any) {
      if (!silent) showToast(err.message || 'تعذر تحميل رسائل المحادثة', 'error');
    } finally {
      if (!silent) setLoadingReply(false);
    }
  };

  // Keep open reply modal synced every 5s
  useEffect(() => {
    if (!replyTicket?.id) return;
    const t = setInterval(() => {
      openTicketReplyDrawer(replyTicket, true);
    }, 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replyTicket?.id]);

  const handleQuickOutcome = async (ticket: any, outcome: 'resolved' | 'closed' | 'failed') => {
    const labels = { resolved: 'نجح / تم الحل', closed: 'مغلق', failed: 'فشل' };
    try {
      await apiRequest('/api/chat', {
        method: 'PUT',
        body: {
          action: 'update-ticket',
          conversation_id: ticket.id,
          ticket_status: outcome,
        },
      });
      showToast(`تم تحديث حالة التذكرة ${ticket.ticket_code} إلى: ${labels[outcome]}`, 'success');
      if (replyTicket?.id === ticket.id) {
        setReplyTicket((prev: any) => (prev ? { ...prev, ticket_status: outcome, status: 'closed' } : null));
      }
      loadData();
      onUnreadChange?.();
    } catch (err: any) {
      showToast(err.message || 'تعذر تحديث حالة التذكرة', 'error');
    }
  };

  const sendDirectReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTicket || (!replyInput.trim() && !replyAtt)) return;
    setSaving(true);
    try {
      await apiRequest('/api/chat', {
        method: 'POST',
        body: {
          action: 'send',
          conversation_id: replyTicket.id,
          message: replyInput.trim(),
          attachment: replyAtt,
        },
      });
      setReplyInput('');
      setReplyAtt(null);
      await openTicketReplyDrawer(replyTicket);
      loadData();
      showToast('تم إرسال رد الإدارة للطالب بنجاح', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailability = async () => {
    try {
      const res = await apiRequest<any>('/api/chat', {
        method: 'PUT',
        body: { action: 'toggle-global', enabled: !chatEnabled },
      });
      setChatEnabled(Boolean(res.chat_enabled));
      showToast(res.message, 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleAdminCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/chat', {
        method: 'POST',
        body: {
          action: 'admin-create-ticket',
          ...newTicket,
          student_id: Number(newTicket.student_id),
        },
      });
      showToast('تم إنشاء التذكرة وإشعار الطالب بنجاح', 'success');
      setCreateOpen(false);
      setNewTicket({ student_id: '', subject: '', category: 'technical', priority: 'normal', assigned_to_name: 'المدير الرئيسي', message: '' });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/chat', {
        method: faqEditId ? 'PUT' : 'POST',
        body: {
          action: faqEditId ? 'update-faq' : 'create-faq',
          ...(faqEditId ? { id: faqEditId } : {}),
          ...faqForm,
        },
      });
      showToast(faqEditId ? 'تم تعديل السؤال الشائع بنجاح' : 'تمت إضافة السؤال الشائع بنجاح', 'success');
      setFaqModalOpen(false);
      setFaqEditId(null);
      setFaqForm({ question: '', answer: '', tags: '', is_published: true });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  // ==================== SUB-TAB 2: INBOX (صندوق المحادثات) ====================
  if (subTab === 'inbox') {
    return <SupportChatPanel mode="admin" onUnreadChange={onUnreadChange} />;
  }

  // ==================== SUB-TAB 3: ANALYTICS (تحليلات الدعم) ====================
  if (subTab === 'analytics') {
    const m = analytics?.metrics || {};
    const trend = analytics?.trend || [];
    const maxTrend = Math.max(1, ...trend.map((t: any) => Math.max(t.created, t.resolved)));

    return (
      <div className="space-y-6">
        <div>
          <div className="text-xs font-extrabold text-indigo-500">الدعم ← تحليلات الدعم</div>
          <h2 className="text-2xl font-black">تحليلات الدعم</h2>
          <p className="text-sm text-slate-500">نظرة عامة حقيقية على أداء الدعم وتذاكر طلاب منصة الدحيح</p>
        </div>

        {loading ? (
          <div className="py-20 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-indigo-500" /></div>
        ) : (
          <>
            {/* Top 8 Metric Cards (matching Screenshot 4 layout!) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'إجمالي التذاكر', val: m.total || 0, accent: 'text-sky-500 bg-sky-500/10' },
                { label: 'مفتوح', val: m.open || 0, accent: 'text-indigo-500 bg-indigo-500/10' },
                { label: 'قيد التنفيذ', val: m.in_progress || 0, accent: 'text-amber-500 bg-amber-500/10' },
                { label: 'محلول', val: m.resolved || 0, accent: 'text-emerald-500 bg-emerald-500/10' },
                { label: 'مغلق', val: m.closed || 0, accent: 'text-slate-500 bg-slate-500/10' },
                { label: 'بحاجة للرد', val: m.waiting_reply || 0, accent: 'text-rose-500 bg-rose-500/10' },
                { label: 'غير مُسندة', val: m.unassigned || 0, accent: 'text-orange-500 bg-orange-500/10' },
                { label: 'معدل الحل', val: `${m.resolve_rate || 0}%`, accent: 'text-teal-500 bg-teal-500/10' },
              ].map((card) => (
                <div key={card.label} className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="text-2xl font-black">{card.val}</div>
                    <div className="text-xs font-bold text-slate-500 mt-0.5">{card.label}</div>
                  </div>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.accent}`}>
                    <BarChart3 className="w-5 h-5" />
                  </div>
                </div>
              ))}
            </div>

            {/* 24h & 7d Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'جديدة (24س)', val: m.new_24h || 0 },
                { label: 'محلولة (24س)', val: m.resolved_24h || 0 },
                { label: 'رسائل (24س)', val: m.messages_24h || 0 },
                { label: 'جديدة (7 أيام)', val: m.new_7d || 0 },
              ].map((s) => (
                <div key={s.label} className="px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-500">{s.label}</span>
                  <span className="text-base font-black text-indigo-500">{s.val}</span>
                </div>
              ))}
            </div>

            {/* Trend Chart Card */}
            <div className="rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-extrabold text-base">اتجاه التذاكر — آخر {analyticsDays} يوماً</h3>
                <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl">
                  {([7, 14, 30] as const).map((d) => (
                    <button
                      key={d}
                      onClick={() => setAnalyticsDays(d)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${analyticsDays === d ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}
                    >
                      {d} يوماً
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> تم إنشاؤها</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> محلولة</span>
              </div>
              <div className="h-44 flex items-end gap-1.5 pt-4 overflow-x-auto">
                {trend.map((pt: any) => (
                  <div key={pt.date} className="flex-1 min-w-[20px] flex flex-col items-center gap-1 group" title={`${pt.date}: إنشاء ${pt.created} / حل ${pt.resolved}`}>
                    <div className="w-full flex items-end justify-center gap-0.5 h-32">
                      <div className="w-2 rounded-t bg-sky-500 transition-all" style={{ height: `${Math.max(4, (pt.created / maxTrend) * 100)}%` }} />
                      <div className="w-2 rounded-t bg-emerald-500 transition-all" style={{ height: `${Math.max(4, (pt.resolved / maxTrend) * 100)}%` }} />
                    </div>
                    <span className="text-[9px] text-slate-400 truncate">{pt.date.slice(5)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Breakdown Cards */}
            <div className="grid md:grid-cols-3 gap-5">
              <div className="rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <h4 className="font-extrabold text-sm mb-4">حسب الحالة</h4>
                <SimpleBarChart data={analytics?.by_status || []} />
              </div>
              <div className="rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <h4 className="font-extrabold text-sm mb-4">حسب الأولوية</h4>
                <SimpleBarChart data={analytics?.by_priority || []} />
              </div>
              <div className="rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <h4 className="font-extrabold text-sm mb-4">حسب النوع</h4>
                <SimpleBarChart data={analytics?.by_category || []} />
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  // ==================== SUB-TAB 5: FAQs (إدارة الأسئلة الشائعة — Screenshot 7) ====================
  if (subTab === 'faqs') {
    const filteredFaqs = faqs.filter((f) => {
      const q = faqSearch.trim().toLowerCase();
      if (!q) return true;
      return f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q) || (f.tags || '').toLowerCase().includes(q);
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold text-indigo-500">الصفحة الرئيسية / جميع الأسئلة الشائعة</div>
            <h2 className="text-2xl font-black">جميع الأسئلة الشائعة</h2>
            <p className="text-sm text-slate-500">تظهر الأسئلة المنشورة تلقائياً للطلاب داخل أيقونة الدعم العائمة للمساعدة الفورية</p>
          </div>
          <button
            onClick={() => {
              setFaqEditId(null);
              setFaqForm({ question: '', answer: '', tags: '', is_published: true });
              setFaqModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            إضافة سؤال شائع
          </button>
        </div>

        <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={faqSearch}
              onChange={(e) => setFaqSearch(e.target.value)}
              placeholder="البحث في الأسئلة الشائعة..."
              className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {loading ? (
            <div className="py-16 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-indigo-500" /></div>
          ) : filteredFaqs.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500 space-y-2">
              <HelpCircle className="w-10 h-10 mx-auto opacity-40" />
              <p>لا توجد بيانات بعد. أضف أول سؤال شائع لمساعدة طلاب منصة الدحيح.</p>
            </div>
          ) : (
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs">
                <tr>
                  <th className="p-4">#</th>
                  <th className="p-4">السؤال والجواب</th>
                  <th className="p-4">العلامات</th>
                  <th className="p-4">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredFaqs.map((f, i) => (
                  <tr key={f.id}>
                    <td className="p-4 text-xs font-bold text-slate-400">{i + 1}</td>
                    <td className="p-4 space-y-1 max-w-xl">
                      <div className="font-extrabold text-sm">{f.question}</div>
                      <div className="text-xs text-slate-500 leading-relaxed">{f.answer}</div>
                    </td>
                    <td className="p-4">
                      {f.tags ? (
                        <div className="flex flex-wrap gap-1">
                          {f.tags.split(',').map((t: string) => (
                            <span key={t} className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-500 text-[10px] font-bold">
                              {t.trim()}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setFaqEditId(f.id);
                            setFaqForm({ question: f.question, answer: f.answer, tags: f.tags || '', is_published: Boolean(f.is_published) });
                            setFaqModalOpen(true);
                          }}
                          className="p-2 rounded-lg bg-cyan-500/10 text-cyan-500"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={async () => {
                            if (!window.confirm('حذف هذا السؤال الشائع؟')) return;
                            await apiRequest('/api/chat', { method: 'DELETE', body: { resource: 'faq', id: f.id } });
                            showToast('تم حذف السؤال', 'success');
                            loadData();
                          }}
                          className="p-2 rounded-lg bg-rose-500/10 text-rose-500"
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

        {/* Add/Edit FAQ Modal */}
        {faqModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <form onSubmit={handleSaveFaq} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black">{faqEditId ? 'تعديل سؤال شائع' : 'إضافة سؤال شائع'}</h3>
                <button type="button" onClick={() => setFaqModalOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">السؤال *</label>
                <input required value={faqForm.question} onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })} placeholder="مثال: كيف أفعّل كود الكورس؟" className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">الإجابة *</label>
                <textarea required rows={4} value={faqForm.answer} onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })} placeholder="اكتب الإجابة الواضحة للطالب..." className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">العلامات (مفصولة بفاصلة)</label>
                <input value={faqForm.tags} onChange={(e) => setFaqForm({ ...faqForm, tags: e.target.value })} placeholder="اشتراكات, أكواد, فيديوهات" className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setFaqModalOpen(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold">حفظ</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ==================== SUB-TAB 1 (tickets) & SUB-TAB 4 (assigned) — Screenshots 2 & 6 ====================
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-extrabold text-indigo-500">
            الصفحة الرئيسية / {subTab === 'assigned' ? 'التذاكر المسندة إليّ' : 'إدارة الدعم'}
          </div>
          <h2 className="text-2xl font-black">
            {subTab === 'assigned' ? 'التذاكر المسندة إليّ' : 'إدارة تذاكر الدعم'}
          </h2>
          <p className="text-sm text-slate-500">
            {subTab === 'assigned'
              ? 'التذاكر التي أُسندت إليك فقط، والأسئلة التي وجهها إليك الطلاب — اضغط على أي تذكرة للرد المباشر.'
              : 'استعرض تذاكر الطلاب، بدّل بين عرض الجدول واللوحة، وأجب مباشرة على الطلاب.'}
          </p>
        </div>

        {subTab === 'tickets' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleToggleAvailability}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border ${
                chatEnabled
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
              }`}
            >
              {chatEnabled ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {chatEnabled ? 'متاح للطلاب' : 'غير متاح (مغلق)'}
            </button>
            <button
              onClick={() => setCreateOpen(true)}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              إضافة تذكرة
            </button>
          </div>
        )}
      </div>

      {/* Status Pills + View Mode (جدول | لوحة) + Search */}
      <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setStatusFilter(t.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${
                  statusFilter === t.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab === 'tickets' && (
            <div className="flex items-center gap-2">
              <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setViewMode('table')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${viewMode === 'table' ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}
                >
                  <List className="w-3.5 h-3.5" /> جدول
                </button>
                <button
                  onClick={() => setViewMode('board')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${viewMode === 'board' ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" /> لوحة
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="البحث في تذاكر الدعم..."
            className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
          />
        </div>
      </div>

      {/* Table or Kanban Board */}
      {loading ? (
        <div className="py-16 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-indigo-500" /></div>
      ) : tickets.length === 0 ? (
        <div className="rounded-3xl p-12 bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
          {subTab === 'assigned' ? 'لم تُسند إليك أي تذكرة مطابقة حالياً.' : 'لم يتم العثور على تذاكر دعم.'}
        </div>
      ) : viewMode === 'board' && subTab === 'tickets' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(['open', 'in_progress', 'resolved', 'closed'] as const).map((col) => {
            const colItems = tickets.filter((t) => t.ticket_status === col);
            return (
              <div key={col} className="rounded-2xl p-3.5 bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="font-extrabold text-xs">{STATUS_BADGE[col].label}</span>
                  <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-[11px] font-black">{colItems.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colItems.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => openTicketReplyDrawer(t)}
                      className="w-full text-right p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition space-y-1.5 shadow-xs"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono font-black text-indigo-500">{t.ticket_code}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${PRIORITY_BADGE[t.priority]?.cls}`}>
                          {PRIORITY_BADGE[t.priority]?.label}
                        </span>
                      </div>
                      <div className="font-extrabold text-xs line-clamp-2">{t.subject}</div>
                      <div className="text-[11px] text-slate-500">{t.student_name}</div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs">
              <tr>
                <th className="p-4">#</th>
                <th className="p-4">معلومات التذكرة</th>
                <th className="p-4">صاحب الطلب</th>
                <th className="p-4">الأولوية</th>
                <th className="p-4">الحالة</th>
                <th className="p-4">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tickets.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="p-4 font-mono text-xs font-black text-indigo-500">{t.ticket_code}</td>
                  <td className="p-4">
                    <div className="font-extrabold text-sm">{t.subject}</div>
                    <div className="text-[11px] text-slate-400">{formatDateAr(t.last_message_at || t.created_at)}</div>
                  </td>
                  <td className="p-4 text-xs">
                    <div className="font-bold">{t.student_name}</div>
                    <div className="text-slate-500">{t.student_phone}</div>
                  </td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${PRIORITY_BADGE[t.priority]?.cls}`}>
                      {PRIORITY_BADGE[t.priority]?.label}
                    </span>
                  </td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${STATUS_BADGE[t.ticket_status]?.cls}`}>
                      {STATUS_BADGE[t.ticket_status]?.label}
                    </span>
                  </td>
                  <td className="p-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => openTicketReplyDrawer(t)}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        فتح والرد
                      </button>
                      <button
                        onClick={() => handleQuickOutcome(t, 'resolved')}
                        title="تم الحل (نجح)"
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600 text-emerald-600 dark:text-emerald-400 hover:text-white text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        نجح
                      </button>
                      <button
                        onClick={() => handleQuickOutcome(t, 'closed')}
                        title="غلق المحادثة"
                        className="px-2.5 py-1.5 rounded-xl bg-slate-500/15 hover:bg-slate-600 text-slate-600 dark:text-slate-300 hover:text-white text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        غلق
                      </button>
                      <button
                        onClick={() => handleQuickOutcome(t, 'failed')}
                        title="فشل / لم يُحل"
                        className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        فشل
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Admin Create Ticket Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleAdminCreateTicket} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">إضافة تذكرة دعم جديدة لطالب</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">اختر الطالب *</label>
              <select required value={newTicket.student_id} onChange={(e) => setNewTicket({ ...newTicket, student_id: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm">
                <option value="">اختر طالباً...</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.phone})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">عنوان التذكرة *</label>
              <input required value={newTicket.subject} onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select value={newTicket.priority} onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold">
                <option value="normal">أولوية عادية</option>
                <option value="high">مرتفعة</option>
                <option value="urgent">عاجلة</option>
              </select>
              <input value={newTicket.assigned_to_name} onChange={(e) => setNewTicket({ ...newTicket, assigned_to_name: e.target.value })} placeholder="مسندة إلى..." className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">رسالة الإدارة *</label>
              <textarea required rows={3} value={newTicket.message} onChange={(e) => setNewTicket({ ...newTicket, message: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">إلغاء</button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold">إنشاء وإرسال</button>
            </div>
          </form>
        </div>
      )}

      {/* Direct Admin Reply Modal for Any Ticket */}
      {replyTicket && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-black text-indigo-500">{replyTicket.ticket_code}</span>
                    <h3 className="font-black text-base">{replyTicket.subject}</h3>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${STATUS_BADGE[replyTicket.ticket_status]?.cls || ''}`}>
                      {STATUS_BADGE[replyTicket.ticket_status]?.label || 'مفتوح'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {replyTicket.student_name} • {replyTicket.student_phone} • {getGradeLabel(replyTicket.student_grade)}
                  </p>
                </div>
                <button onClick={() => setReplyTicket(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Quick Resolution Outcome Buttons: نجح / غلق / فشل */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-bold text-slate-500">إنهاء وتقييم المحادثة:</span>
                <button
                  type="button"
                  onClick={() => handleQuickOutcome(replyTicket, 'resolved')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  تم الحل (نجح)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickOutcome(replyTicket, 'closed')}
                  className="px-3 py-1.5 rounded-xl bg-slate-600 hover:bg-slate-500 text-white text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Lock className="w-3.5 h-3.5" />
                  غلق
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickOutcome(replyTicket, 'failed')}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  فشل
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-slate-950/40 min-h-[260px]">
              {loadingReply ? (
                <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-500" /></div>
              ) : replyMessages.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">لا توجد رسائل في هذه المحادثة بعد. اكتب أول رد بالأسفل.</div>
              ) : (
                replyMessages.map((m) => (
                  <div key={m.id} className={`flex ${m.sender_role === 'admin' ? 'justify-start' : 'justify-end'}`}>
                    <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm space-y-1.5 ${m.sender_role === 'admin' ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'}`}>
                      <div className="text-[10px] opacity-80 font-bold flex items-center gap-1">
                        {m.sender_role === 'admin' ? <><ShieldCheck className="w-3 h-3" /> مالك الإدارة</> : 'الطالب'}
                      </div>
                      <div className="whitespace-pre-line">{m.message}</div>
                      {m.attachments?.map((att: any) =>
                        att.file_type === 'image' ? (
                          <a key={att.id} href={att.file_url} target="_blank" rel="noreferrer" className="block">
                            <img src={att.file_url} alt={att.file_name} className="max-h-48 rounded-xl border border-white/20" />
                          </a>
                        ) : (
                          <a key={att.id} href={att.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs underline">
                            <FileText className="w-3.5 h-3.5" /> {att.file_name} <ExternalLink className="w-3 h-3" />
                          </a>
                        )
                      )}
                      <div className="text-[10px] opacity-65 text-left">{formatDateAr(m.created_at)}</div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={sendDirectReply} className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              {replyAtt && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs font-bold">
                  <Paperclip className="w-3.5 h-3.5" /> {replyAtt.file_name}
                  <button type="button" onClick={() => setReplyAtt(null)}><X className="w-3 h-3" /></button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="cursor-pointer p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:text-indigo-500">
                  <Paperclip className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const up = await uploadTicketAttachment(f);
                        setReplyAtt({ file_name: up.file_name, file_url: up.url, file_type: up.file_type, file_size: up.size });
                      } catch (err: any) {
                        showToast(err.message, 'error');
                      }
                    }}
                  />
                </label>
                <input
                  value={replyInput}
                  onChange={(e) => setReplyInput(e.target.value)}
                  placeholder="اكتب ردك للطالب هنا..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
                <button type="submit" disabled={saving || (!replyInput.trim() && !replyAtt)} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm inline-flex items-center gap-1.5 disabled:opacity-50">
                  <Send className="w-4 h-4" /> إرسال الرد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
