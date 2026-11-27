import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  FileText,
  Filter,
  Headphones,
  Loader2,
  Lock,
  MessageCircle,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  StickyNote,
  Ticket,
  Unlock,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest, uploadTicketAttachment } from '../lib/api';
import { formatDateAr, getGradeLabel } from '../lib/constants';
import { useToast } from './Toast';

interface SupportChatPanelProps {
  mode: 'student' | 'admin';
  onUnreadChange?: () => void;
}

const CATEGORIES = [
  { id: 'technical', label: 'مشكلة تقنية' },
  { id: 'subscription', label: 'اشتراكات وأكواد' },
  { id: 'content', label: 'الشرح والمحتوى' },
  { id: 'exam', label: 'الامتحانات والدرجات' },
  { id: 'account', label: 'الحساب وكلمة المرور' },
  { id: 'other', label: 'استفسار عام' },
];

const PRIORITIES: Record<string, { label: string; cls: string }> = {
  low: { label: 'منخفضة', cls: 'bg-slate-500/15 text-slate-500 border-slate-500/30' },
  normal: { label: 'عادية', cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30' },
  high: { label: 'مرتفعة', cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' },
  urgent: { label: 'عاجلة', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30' },
};

const TICKET_STATUSES: Record<string, { label: string; cls: string }> = {
  open: { label: 'مفتوحة', cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  in_progress: { label: 'قيد المعالجة', cls: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400' },
  waiting_student: { label: 'بانتظار الطالب', cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  resolved: { label: 'نجح / تم الحل', cls: 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400' },
  closed: { label: 'مغلقة', cls: 'bg-slate-500/15 text-slate-500' },
  failed: { label: 'فشل', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400' },
};

const ASSIGNEE_PRESETS = ['المدير الرئيسي', 'فريق الدعم الفني', 'فريق الاشتراكات', 'المتابعة الأكاديمية'];

export default function SupportChatPanel({ mode, onUnreadChange }: SupportChatPanelProps) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [closedMessage, setClosedMessage] = useState('');
  const [summary, setSummary] = useState<any>({ total: 0, open: 0, urgent: 0, unassigned: 0, resolved: 0 });
  const [conversations, setConversations] = useState<any[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  // Notifications
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [showNotifDrop, setShowNotifDrop] = useState(false);

  // Compose & attachments
  const [replyText, setReplyText] = useState('');
  const [replyAttachment, setReplyAttachment] = useState<any>(null);
  const [uploadingAtt, setUploadingAtt] = useState(false);
  const [sending, setSending] = useState(false);

  // New Ticket (Student)
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newCategory, setNewCategory] = useState('technical');
  const [newPriority, setNewPriority] = useState('normal');
  const [newFirstMsg, setNewFirstMsg] = useState('');
  const [newAttachment, setNewAttachment] = useState<any>(null);

  // Search & Multi-Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [assignedFilter, setAssignedFilter] = useState('all');

  // Admin ticket assignment, status & internal notes state
  const [togglingGlobal, setTogglingGlobal] = useState(false);
  const [ticketEdit, setTicketEdit] = useState({
    ticket_status: 'open',
    priority: 'normal',
    category: 'technical',
    assigned_to_name: '',
    internal_notes: '',
  });
  const [savingTicket, setSavingTicket] = useState(false);
  const [showNotesPanel, setShowNotesPanel] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  const fetchChat = useCallback(
    async (convId?: number | null, silent = false) => {
      if (!silent) setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (convId) qs.set('conversation_id', String(convId));
        if (mode === 'admin') {
          if (statusFilter !== 'all') qs.set('status', statusFilter);
          if (priorityFilter !== 'all') qs.set('priority', priorityFilter);
          if (categoryFilter !== 'all') qs.set('category', categoryFilter);
          if (assignedFilter !== 'all') qs.set('assigned', assignedFilter);
          if (search.trim()) qs.set('search', search.trim());
        }
        const url = `/api/chat${qs.toString() ? `?${qs.toString()}` : ''}`;
        const res = await apiRequest<any>(url);
        setChatEnabled(Boolean(res.chat_enabled));
        setClosedMessage(res.closed_message || '');
        if (res.summary) setSummary(res.summary);
        setConversations(res.conversations || []);
        setNotifications(res.notifications || []);
        setUnreadNotifs(res.unread_notifications || 0);
        if (convId) {
          setMessages(res.messages || []);
        }
      } catch (err: any) {
        if (!silent) showToast(err.message || 'تعذر تحميل التذاكر والمحادثات', 'error');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [mode, statusFilter, priorityFilter, categoryFilter, assignedFilter, search, showToast]
  );

  useEffect(() => {
    fetchChat(activeConvId);
  }, [fetchChat, activeConvId]);

  // Auto-poll every 6 seconds for live updates & notifications
  useEffect(() => {
    const interval = setInterval(() => {
      fetchChat(activeConvId, true);
    }, 6000);
    return () => clearInterval(interval);
  }, [fetchChat, activeConvId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  useEffect(() => {
    if (activeConv && mode === 'admin') {
      setTicketEdit({
        ticket_status: activeConv.ticket_status || 'open',
        priority: activeConv.priority || 'normal',
        category: activeConv.category || 'technical',
        assigned_to_name: activeConv.assigned_to_name || '',
        internal_notes: activeConv.internal_notes || '',
      });
    }
  }, [activeConv?.id, mode]);

  const selectConversation = async (id: number) => {
    setActiveConvId(id);
    setNewChatOpen(false);
    setShowNotifDrop(false);
    setLoadingMsgs(true);
    try {
      const res = await apiRequest<any>(`/api/chat?conversation_id=${id}`);
      setMessages(res.messages || []);
      setConversations(res.conversations || []);
      setNotifications(res.notifications || []);
      setUnreadNotifs(res.unread_notifications || 0);
      onUnreadChange?.();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoadingMsgs(false);
    }
  };

  const handleUploadFile = async (file: File | undefined, target: 'new' | 'reply') => {
    if (!file) return;
    setUploadingAtt(true);
    try {
      const uploaded = await uploadTicketAttachment(file);
      const attObj = {
        file_name: uploaded.file_name,
        file_url: uploaded.url,
        file_type: uploaded.file_type,
        file_size: uploaded.size,
      };
      if (target === 'new') setNewAttachment(attObj);
      else setReplyAttachment(attObj);
      showToast(`تم إرفاق الملف (${uploaded.size}) بنجاح`, 'success');
    } catch (err: any) {
      showToast(err.message || 'فشل رفع المرفق', 'error');
    } finally {
      setUploadingAtt(false);
    }
  };

  const handleStartConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFirstMsg.trim() && !newAttachment) return;
    setSending(true);
    try {
      const res = await apiRequest<{ conversation: any }>('/api/chat', {
        method: 'POST',
        body: {
          action: 'start',
          subject: newSubject.trim() || 'تذكرة دعم فني',
          category: newCategory,
          priority: newPriority,
          message: newFirstMsg.trim(),
          attachment: newAttachment,
        },
      });
      setNewSubject('');
      setNewFirstMsg('');
      setNewAttachment(null);
      setNewChatOpen(false);
      showToast(`تم فتح التذكرة ${res.conversation.ticket_code || ''} وإرسالها للإدارة`, 'success');
      await selectConversation(res.conversation.id);
    } catch (err: any) {
      showToast(err.message || 'تعذر فتح التذكرة', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || (!replyText.trim() && !replyAttachment)) return;
    setSending(true);
    try {
      await apiRequest('/api/chat', {
        method: 'POST',
        body: {
          action: 'send',
          conversation_id: activeConvId,
          message: replyText.trim(),
          attachment: replyAttachment,
        },
      });
      setReplyText('');
      setReplyAttachment(null);
      await fetchChat(activeConvId, true);
      onUnreadChange?.();
    } catch (err: any) {
      showToast(err.message || 'تعذر إرسال الرسالة', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleToggleGlobalChat = async (nextEnabled: boolean) => {
    setTogglingGlobal(true);
    try {
      const res = await apiRequest<any>('/api/chat', {
        method: 'PUT',
        body: { action: 'toggle-global', enabled: nextEnabled, closed_message: closedMessage },
      });
      setChatEnabled(Boolean(res.chat_enabled));
      showToast(res.message, 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setTogglingGlobal(false);
    }
  };

  const handleUpdateTicketMeta = async (overrides: Partial<typeof ticketEdit> = {}) => {
    if (!activeConvId) return;
    const payload = { ...ticketEdit, ...overrides };
    setTicketEdit(payload);
    setSavingTicket(true);
    try {
      const res = await apiRequest<any>('/api/chat', {
        method: 'PUT',
        body: { action: 'update-ticket', conversation_id: activeConvId, ...payload },
      });
      showToast(res.message || 'تم تحديث التذكرة', 'success');
      await fetchChat(activeConvId, true);
      onUnreadChange?.();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingTicket(false);
    }
  };

  const markAllNotifsRead = async () => {
    try {
      await apiRequest('/api/chat', { method: 'POST', body: { action: 'mark-notifications-read' } });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadNotifs(0);
    } catch {
      // ignore
    }
  };

  // Client-side filter for student mode
  const visibleConversations =
    mode === 'admin'
      ? conversations
      : conversations.filter((c) => {
          if (statusFilter !== 'all' && c.ticket_status !== statusFilter) return false;
          const q = search.trim().toLowerCase();
          if (!q) return true;
          return (c.ticket_code || '').toLowerCase().includes(q) || (c.subject || '').toLowerCase().includes(q);
        });

  const getCategoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label || 'عام';

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Notifications Bell + Global Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black flex items-center gap-2">
            <Ticket className="w-6 h-6 text-indigo-500" />
            {mode === 'admin' ? 'إدارة التذاكر ومحادثات الطلاب' : 'تذاكر الدعم الفني ومحادثات المنصة'}
          </h2>
          <p className="text-sm text-slate-500">
            {mode === 'admin'
              ? 'إدارة تذاكر الطلاب، الرد الفوري بالمرفقات، الإسناد للمسؤولين، الإشعارات، والتحكم في فتح وغلق الدعم'
              : 'افتح تذكرة دعم فني، أرفق صوراً أو ملفات PDF، وتابع الردود والإشعارات مباشرة مع فريق الدحيح'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Live Ticket Notifications Bell */}
          <div className="relative">
            <button
              onClick={() => setShowNotifDrop((v) => !v)}
              className="relative p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition"
              title="إشعارات التذاكر والمحادثات"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">
                  {unreadNotifs}
                </span>
              )}
            </button>

            {showNotifDrop && (
              <div className="absolute left-0 top-12 z-40 w-80 max-w-[90vw] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
                <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="font-extrabold text-xs">إشعارات التذاكر ({unreadNotifs} غير مقروء)</span>
                  {unreadNotifs > 0 && (
                    <button onClick={markAllNotifsRead} className="text-[11px] font-bold text-indigo-500 hover:underline">
                      تحديد الكل كمقروء
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">لا توجد إشعارات بعد</div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          if (n.conversation_id) selectConversation(n.conversation_id);
                          setShowNotifDrop(false);
                        }}
                        className={`w-full text-right p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition space-y-0.5 ${
                          !n.is_read ? 'bg-indigo-500/5' : ''
                        }`}
                      >
                        <div className="font-extrabold text-xs flex items-center justify-between gap-2">
                          <span className="truncate">{n.title}</span>
                          {!n.is_read && <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-500 line-clamp-2">{n.body}</div>
                        <div className="text-[10px] text-slate-400">{formatDateAr(n.created_at)}</div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border ${
              chatEnabled
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
            }`}
          >
            {chatEnabled ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            {chatEnabled ? 'الدعم مفتوح' : 'الدعم مغلق'}
          </span>

          {mode === 'admin' ? (
            <button
              onClick={() => handleToggleGlobalChat(!chatEnabled)}
              disabled={togglingGlobal}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white inline-flex items-center gap-1.5 transition ${
                chatEnabled ? 'bg-rose-600 hover:bg-rose-500' : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              {togglingGlobal ? <Loader2 className="w-4 h-4 animate-spin" /> : chatEnabled ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
              {chatEnabled ? 'غلق شات الدعم' : 'فتح شات الدعم'}
            </button>
          ) : (
            <button
              onClick={() => {
                setNewChatOpen(true);
                setActiveConvId(null);
              }}
              disabled={!chatEnabled}
              className="px-4 py-2 rounded-xl bg-gradient-to-l from-indigo-600 to-cyan-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-45 shadow-md"
            >
              <Plus className="w-4 h-4" />
              فتح تذكرة جديدة
            </button>
          )}
        </div>
      </div>

      {/* Admin Ticket KPI Strip & Global Closed Message */}
      {mode === 'admin' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'إجمالي التذاكر', val: summary.total || 0, cls: 'text-indigo-500' },
              { label: 'مفتوحة / قيد المعالجة', val: summary.open || 0, cls: 'text-emerald-500' },
              { label: 'تذاكر عاجلة', val: summary.urgent || 0, cls: 'text-rose-500' },
              { label: 'غير مُسندة بعد', val: summary.unassigned || 0, cls: 'text-amber-500' },
            ].map((s) => (
              <div key={s.label} className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">{s.label}</span>
                <span className={`text-xl font-black ${s.cls}`}>{s.val}</span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <span className="text-xs font-bold text-slate-500 shrink-0">رسالة الإغلاق للطلاب:</span>
            <input
              value={closedMessage}
              onChange={(e) => setClosedMessage(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
            />
            <button onClick={() => handleToggleGlobalChat(chatEnabled)} disabled={togglingGlobal} className="px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-bold shrink-0">
              حفظ الرسالة
            </button>
          </div>
        </div>
      )}

      {/* Student Closed Notice */}
      {mode === 'student' && !chatEnabled && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm font-bold flex items-center gap-3">
          <Lock className="w-5 h-5 shrink-0" />
          <span>{closedMessage || 'شات الدعم الفني مغلق حالياً من قِبل إدارة منصة الدحيح.'}</span>
        </div>
      )}

      {/* Search & Multi-Filter Bar */}
      <div className="rounded-2xl p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={mode === 'admin' ? 'بحث برقم التذكرة TKT أو اسم الطالب أو الهاتف أو الموضوع...' : 'بحث برقم التذكرة أو العنوان...'}
              className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs outline-none focus:border-indigo-500"
            />
          </div>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold">
            <option value="all">جميع الحالات</option>
            {Object.entries(TICKET_STATUSES).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>

          {mode === 'admin' && (
            <>
              <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold">
                <option value="all">جميع الأولويات</option>
                {Object.entries(PRIORITIES).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>

              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold">
                <option value="all">جميع التصنيفات</option>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </>
          )}
        </div>

        {mode === 'admin' && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-bold text-slate-500 inline-flex items-center gap-1"><Filter className="w-3.5 h-3.5" /> تصفية بالإسناد:</span>
            {['all', 'unassigned', ...ASSIGNEE_PRESETS].map((opt) => (
              <button
                key={opt}
                onClick={() => setAssignedFilter(opt)}
                className={`px-2.5 py-1 rounded-lg font-bold transition ${
                  assignedFilter === opt ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt === 'all' ? 'الكل' : opt === 'unassigned' ? 'غير مُسندة' : opt}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="grid lg:grid-cols-12 gap-5 min-h-[560px]">
        {/* Left/Right Tickets List */}
        <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-extrabold text-sm">التذاكر ({visibleConversations.length})</h3>
            <button onClick={() => fetchChat(activeConvId, true)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" title="تحديث">
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px]">
            {visibleConversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                <MessageCircle className="w-8 h-8 mx-auto opacity-40" />
                <p>لا توجد تذاكر مطابقة حالياً.</p>
              </div>
            ) : (
              visibleConversations.map((c) => {
                const unread = mode === 'admin' ? c.unread_by_admin : c.unread_by_student;
                const isSelected = activeConvId === c.id;
                const stMeta = TICKET_STATUSES[c.ticket_status] || TICKET_STATUSES.open;
                const prMeta = PRIORITIES[c.priority] || PRIORITIES.normal;
                return (
                  <button
                    key={c.id}
                    onClick={() => selectConversation(c.id)}
                    className={`w-full text-right p-4 transition space-y-1.5 ${
                      isSelected ? 'bg-indigo-600/10 border-r-4 border-indigo-600' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-black text-indigo-500">{c.ticket_code}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {unread > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">{unread}</span>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${stMeta.cls}`}>{stMeta.label}</span>
                      </div>
                    </div>

                    <div className="font-extrabold text-xs truncate">{c.subject}</div>

                    {mode === 'admin' && (
                      <div className="text-[11px] text-slate-500 truncate">
                        {c.student_name} • {c.student_phone}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${prMeta.cls}`}>{prMeta.label}</span>
                        <span className="text-[10px] text-slate-400">{getCategoryLabel(c.category)}</span>
                        {c.assigned_to_name && (
                          <span className="text-[10px] font-bold text-cyan-600 dark:text-cyan-400">← {c.assigned_to_name}</span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{formatDateAr(c.last_message_at || c.created_at)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Active Ticket Thread OR New Ticket Form */}
        <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
          {newChatOpen && mode === 'student' ? (
            <form onSubmit={handleStartConversation} className="p-6 space-y-4 flex-1 overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-indigo-500" />
                  فتح تذكرة دعم جديدة مع منصة الدحيح
                </h3>
                <button type="button" onClick={() => setNewChatOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">تصنيف التذكرة</label>
                  <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold">
                    {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">الأولوية</label>
                  <select value={newPriority} onChange={(e) => setNewPriority(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold">
                    <option value="normal">عادية</option>
                    <option value="high">مرتفعة</option>
                    <option value="urgent">عاجلة</option>
                    <option value="low">منخفضة</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">عنوان التذكرة *</label>
                <input
                  required
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="مثال: استفسار حول تفعيل كورس الباب الأول أو مشكلة تشغيل فيديو"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">تفاصيل المشكلة أو الاستفسار *</label>
                <textarea
                  required
                  rows={4}
                  value={newFirstMsg}
                  onChange={(e) => setNewFirstMsg(e.target.value)}
                  placeholder="اشرح مشكلتك بوضوح لتقديم أسرع مساعدة..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="cursor-pointer px-4 py-2 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 text-xs font-extrabold inline-flex items-center gap-1.5">
                  {uploadingAtt ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
                  إرفاق صورة أو PDF (اختياري)
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => handleUploadFile(e.target.files?.[0], 'new')} />
                </label>
                {newAttachment && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                    <span className="truncate max-w-[180px]">{newAttachment.file_name}</span>
                    <button type="button" onClick={() => setNewAttachment(null)}><X className="w-3.5 h-3.5" /></button>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" disabled={sending || !chatEnabled} className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm inline-flex items-center gap-2 disabled:opacity-50">
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  إرسال وفتح التذكرة
                </button>
                <button type="button" onClick={() => setNewChatOpen(false)} className="px-4 py-2.5 rounded-xl border text-xs font-bold">
                  إلغاء
                </button>
              </div>
            </form>
          ) : !activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-500 space-y-2">
              <Headphones className="w-12 h-12 opacity-30" />
              <p className="font-extrabold text-sm">اختر تذكرة من القائمة لعرض المحادثة والمرفقات</p>
              {mode === 'student' && chatEnabled && (
                <button onClick={() => setNewChatOpen(true)} className="mt-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
                  + فتح تذكرة دعم جديدة
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Active Ticket Header + Admin Assignment / Status Controls */}
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-black text-indigo-500">{activeConv.ticket_code}</span>
                      <span className="font-extrabold text-sm">{activeConv.subject}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {mode === 'admin'
                        ? `${activeConv.student_name} • ${activeConv.student_phone} • ${getGradeLabel(activeConv.student_grade)}`
                        : `التصنيف: ${getCategoryLabel(activeConv.category)}${activeConv.assigned_to_name ? ` • المسؤول: ${activeConv.assigned_to_name}` : ''}`}
                    </div>
                  </div>

                  {mode === 'admin' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => handleUpdateTicketMeta({ ticket_status: 'resolved' })}
                        disabled={savingTicket}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        نجح / تم الحل
                      </button>
                      <button
                        onClick={() => handleUpdateTicketMeta({ ticket_status: 'closed' })}
                        disabled={savingTicket}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-600 hover:bg-slate-500 text-white text-xs font-extrabold inline-flex items-center gap-1"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        غلق
                      </button>
                      <button
                        onClick={() => handleUpdateTicketMeta({ ticket_status: 'failed' })}
                        disabled={savingTicket}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        فشل
                      </button>
                      <button
                        onClick={() => setShowNotesPanel((v) => !v)}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <StickyNote className="w-3.5 h-3.5" />
                        ملاحظات
                      </button>
                    </div>
                  )}
                </div>

                {/* Admin Live Ticket Controls: Status, Priority, Assignment */}
                {mode === 'admin' && (
                  <div className="grid sm:grid-cols-3 gap-2 pt-1">
                    <select
                      value={ticketEdit.ticket_status}
                      onChange={(e) => handleUpdateTicketMeta({ ticket_status: e.target.value })}
                      disabled={savingTicket}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                    >
                      {Object.entries(TICKET_STATUSES).map(([k, v]) => (
                        <option key={k} value={k}>الحالة: {v.label}</option>
                      ))}
                    </select>

                    <select
                      value={ticketEdit.priority}
                      onChange={(e) => handleUpdateTicketMeta({ priority: e.target.value })}
                      disabled={savingTicket}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                    >
                      {Object.entries(PRIORITIES).map(([k, v]) => (
                        <option key={k} value={k}>الأولوية: {v.label}</option>
                      ))}
                    </select>

                    <div className="flex gap-1">
                      <select
                        value={ASSIGNEE_PRESETS.includes(ticketEdit.assigned_to_name) ? ticketEdit.assigned_to_name : ''}
                        onChange={(e) => handleUpdateTicketMeta({ assigned_to_name: e.target.value })}
                        disabled={savingTicket}
                        className="flex-1 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                      >
                        <option value="">إسناد التذكرة إلى...</option>
                        {ASSIGNEE_PRESETS.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Admin-Only Internal Notes Drawer */}
                {mode === 'admin' && showNotesPanel && (
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-2">
                    <div className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5" />
                      ملاحظات إدارية داخلية (لا تظهر للطالب) + إسناد مخصص:
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={ticketEdit.assigned_to_name}
                        onChange={(e) => setTicketEdit({ ...ticketEdit, assigned_to_name: e.target.value })}
                        placeholder="اسم المسؤول المسند إليه..."
                        className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={ticketEdit.internal_notes}
                      onChange={(e) => setTicketEdit({ ...ticketEdit, internal_notes: e.target.value })}
                      placeholder="سجّل ملاحظات المتابعة الداخلية هنا..."
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs resize-none"
                    />
                    <button
                      onClick={() => handleUpdateTicketMeta()}
                      disabled={savingTicket}
                      className="px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-black text-xs"
                    >
                      حفظ الإسناد والملاحظات
                    </button>
                  </div>
                )}
              </div>

              {/* Messages Stream with Inline Attachments */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[380px] bg-slate-50/50 dark:bg-slate-950/40">
                {loadingMsgs ? (
                  <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-indigo-500" /></div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.sender_role === mode;
                    return (
                      <div key={m.id} className={`flex ${isMine ? 'justify-start' : 'justify-end'}`}>
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm space-y-2 ${
                            isMine
                              ? 'bg-indigo-600 text-white rounded-tr-sm'
                              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-tl-sm'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-[10px] opacity-80 font-bold">
                            {m.sender_role === 'admin' ? (
                              <>
                                <ShieldCheck className="w-3 h-3" /> إدارة منصة الدحيح
                              </>
                            ) : (
                              'الطالب'
                            )}
                          </div>
                          <div className="whitespace-pre-line leading-relaxed">{m.message}</div>

                          {/* Render Attached Images / PDFs */}
                          {m.attachments && m.attachments.length > 0 && (
                            <div className="space-y-2 pt-1">
                              {m.attachments.map((att: any) =>
                                att.file_type === 'image' ? (
                                  <a key={att.id} href={att.file_url} target="_blank" rel="noopener noreferrer" className="block">
                                    <img
                                      src={att.file_url}
                                      alt={att.file_name}
                                      className="max-h-52 rounded-xl border border-white/20 object-cover"
                                    />
                                  </a>
                                ) : (
                                  <a
                                    key={att.id}
                                    href={att.file_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold ${
                                      isMine ? 'bg-white/15 text-white' : 'bg-slate-100 dark:bg-slate-900 text-indigo-500'
                                    }`}
                                  >
                                    <FileText className="w-4 h-4 shrink-0" />
                                    <span className="truncate">{att.file_name}</span>
                                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                  </a>
                                )
                              )}
                            </div>
                          )}

                          <div className="text-[10px] opacity-65 text-left">{formatDateAr(m.created_at)}</div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Reply Input with Attachment Upload */}
              {activeConv.status === 'closed' && mode === 'student' ? (
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 font-bold">
                  تم إغلاق هذه التذكرة بواسطة الإدارة.
                </div>
              ) : mode === 'student' && !chatEnabled ? (
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-rose-500 font-bold">
                  شات الدعم مغلق حالياً من قِبل الإدارة.
                </div>
              ) : (
                <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  {replyAttachment && (
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span className="truncate max-w-[200px]">{replyAttachment.file_name}</span>
                      <button type="button" onClick={() => setReplyAttachment(null)}><X className="w-3.5 h-3.5" /></button>
                    </div>
                  )}
                  <form onSubmit={handleSendReply} className="flex items-center gap-2">
                    <label className="cursor-pointer p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:text-indigo-500 transition shrink-0" title="إرفاق صورة أو PDF">
                      {uploadingAtt ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
                      <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => handleUploadFile(e.target.files?.[0], 'reply')} />
                    </label>
                    <input
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={mode === 'admin' ? 'اكتب رد الإدارة هنا...' : 'اكتب رسالتك هنا...'}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={sending || (!replyText.trim() && !replyAttachment)}
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      إرسال
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
