import React, { useEffect, useState } from 'react';
import { ChevronDown, Headphones, HelpCircle, MessageCircle, Search, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import SupportChatPanel from './SupportChatPanel';

export default function FloatingSupportWidget() {
  const [open, setOpen] = useState(false);
  const [widgetTab, setWidgetTab] = useState<'chat' | 'faq'>('chat');
  const [unreadCount, setUnreadCount] = useState(0);
  const [faqs, setFaqs] = useState<any[]>([]);
  const [faqSearch, setFaqSearch] = useState('');
  const [openFaqId, setOpenFaqId] = useState<number | null>(null);

  const pollUnread = async () => {
    try {
      const res = await apiRequest<any>('/api/chat');
      const convUnread = (res.conversations || []).reduce((acc: number, c: any) => acc + Number(c.unread_by_student || 0), 0);
      setUnreadCount(Math.max(convUnread, Number(res.unread_notifications || 0)));
    } catch {
      // ignore background poll errors
    }
  };

  useEffect(() => {
    pollUnread();
    const t = setInterval(pollUnread, 10000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!open || widgetTab !== 'faq') return;
    (async () => {
      try {
        const res = await apiRequest<{ faqs: any[] }>('/api/chat?resource=faqs');
        setFaqs(res.faqs || []);
      } catch {
        // ignore
      }
    })();
  }, [open, widgetTab]);

  const filteredFaqs = faqs.filter((f) => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return true;
    return f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q);
  });

  return (
    <>
      {/* Floating Support Trigger Button (علامة عائمة) */}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="دعم منصة الدحيح"
        className="fixed bottom-5 left-5 z-50 h-14 px-4 rounded-full bg-gradient-to-l from-indigo-600 via-indigo-500 to-cyan-500 hover:brightness-110 text-white shadow-2xl shadow-indigo-600/40 ring-4 ring-indigo-500/20 flex items-center gap-2.5 transition-transform hover:scale-105"
      >
        <div className="relative">
          {open ? <X className="w-6 h-6" /> : <Headphones className="w-6 h-6" />}
          {!open && unreadCount > 0 && (
            <span className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-black flex items-center justify-center shadow">
              {unreadCount}
            </span>
          )}
        </div>
        <span className="font-extrabold text-xs sm:text-sm hidden sm:inline">دعم المنصة</span>
      </button>

      {/* Floating Support Modal / Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4">
          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Widget Header */}
            <div className="px-5 py-3.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white flex items-center justify-center">
                  <Headphones className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-black text-sm">مركز دعم منصة الدحيح</div>
                  <div className="text-[11px] text-slate-500">تواصل مباشرة مع الإدارة أو تصفح الأسئلة الشائعة</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    onClick={() => setWidgetTab('chat')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 ${
                      widgetTab === 'chat' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    تذاكري ومحادثاتي
                  </button>
                  <button
                    onClick={() => setWidgetTab('faq')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 ${
                      widgetTab === 'faq' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    الأسئلة الشائعة
                  </button>
                </div>

                <button
                  onClick={() => setOpen(false)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Widget Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {widgetTab === 'chat' ? (
                <SupportChatPanel mode="student" onUnreadChange={pollUnread} />
              ) : (
                <div className="space-y-4 max-w-3xl mx-auto">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={faqSearch}
                      onChange={(e) => setFaqSearch(e.target.value)}
                      placeholder="ابحث في الأسئلة الشائعة..."
                      className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                  </div>
                  {filteredFaqs.length === 0 ? (
                    <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
                      لا توجد أسئلة شائعة منشورة بعد. يمكنك فتح تذكرة مباشرة من تبويب «تذاكري ومحادثاتي».
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredFaqs.map((f) => {
                        const expanded = openFaqId === f.id;
                        return (
                          <div key={f.id} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <button
                              onClick={() => setOpenFaqId(expanded ? null : f.id)}
                              className="w-full p-4 text-right font-extrabold text-sm flex items-center justify-between gap-3"
                            >
                              <span>{f.question}</span>
                              <ChevronDown className={`w-4 h-4 shrink-0 transition ${expanded ? 'rotate-180' : ''}`} />
                            </button>
                            {expanded && (
                              <div className="px-4 pb-4 pt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 leading-relaxed whitespace-pre-line">
                                {f.answer}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
