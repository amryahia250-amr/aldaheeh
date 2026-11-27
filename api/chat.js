import supabase from './db-client.js';
import { setCors, requireAuth, logAdminAction } from './_security.js';

const VALID_CATEGORIES = ['technical', 'subscription', 'content', 'exam', 'account', 'other'];
const VALID_PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const VALID_TICKET_STATUSES = ['open', 'in_progress', 'waiting_student', 'resolved', 'closed', 'failed'];

async function getChatPolicy() {
  const { data } = await supabase
    .from('platform_policies')
    .select('id, support_chat_enabled, support_chat_closed_message')
    .limit(1)
    .maybeSingle();

  return {
    id: data?.id || null,
    enabled: data ? Boolean(data.support_chat_enabled) : true,
    closed_message:
      data?.support_chat_closed_message ||
      'شات الدعم الفني مغلق حالياً من قِبل إدارة منصة الدحيح. يرجى المحاولة لاحقاً.',
  };
}

async function createTicketNotification({ recipientRole, recipientUserId = null, conversationId, title, body }) {
  try {
    await supabase.from('ticket_notifications').insert({
      recipient_role: recipientRole,
      recipient_user_id: recipientUserId,
      conversation_id: conversationId,
      title,
      body: String(body || '').slice(0, 300),
      is_read: false,
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Ticket notification failed:', err.message);
  }
}

async function ensureMetadata(convId, defaults = {}) {
  const { data: existing } = await supabase
    .from('ticket_metadata')
    .select('*')
    .eq('conversation_id', convId)
    .maybeSingle();

  if (existing) return existing;

  const nowIso = new Date().toISOString();
  const { data: created } = await supabase
    .from('ticket_metadata')
    .insert({
      conversation_id: convId,
      ticket_code: `TKT-${1000 + Number(convId)}`,
      category: VALID_CATEGORIES.includes(defaults.category) ? defaults.category : 'technical',
      priority: VALID_PRIORITIES.includes(defaults.priority) ? defaults.priority : 'normal',
      ticket_status: VALID_TICKET_STATUSES.includes(defaults.ticket_status) ? defaults.ticket_status : 'open',
      assigned_to_name: defaults.assigned_to_name || null,
      assigned_at: defaults.assigned_to_name ? nowIso : null,
      internal_notes: '',
      updated_at: nowIso,
    })
    .select('*')
    .single();
  return created;
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const user = await requireAuth(req, res);
    if (!user) return;

    const policy = await getChatPolicy();

    // =================== GET TICKETS, CONVERSATIONS, MESSAGES, ATTACHMENTS, FAQs & ANALYTICS ===================
    if (req.method === 'GET') {
      const resource = req.query.resource || '';

      // FAQs (published for students, all for admin)
      if (resource === 'faqs') {
        let q = supabase.from('faqs').select('*').order('sort_order', { ascending: true }).order('id', { ascending: false });
        if (user.role !== 'admin') q = q.eq('is_published', true);
        const { data, error } = await q;
        if (error) throw error;
        return res.status(200).json({ faqs: data || [] });
      }

      // Support Analytics (Admin ONLY — matches Screenshot 4!)
      if (resource === 'analytics') {
        if (user.role !== 'admin') {
          return res.status(403).json({ error: 'تحليلات الدعم متاحة للإدارة فقط.' });
        }
        const days = [7, 14, 30].includes(Number(req.query.days)) ? Number(req.query.days) : 14;
        const [convsRes, metaRes, msgsRes] = await Promise.all([
          supabase.from('support_conversations').select('*'),
          supabase.from('ticket_metadata').select('*'),
          supabase.from('support_messages').select('id, conversation_id, sender_role, created_at'),
        ]);
        const convs = convsRes.data || [];
        const metaMap = Object.fromEntries((metaRes.data || []).map((m) => [m.conversation_id, m]));
        const msgs = msgsRes.data || [];

        const now = Date.now();
        const dayMs = 24 * 60 * 60 * 1000;
        const t24 = now - dayMs;
        const t7d = now - 7 * dayMs;

        const enriched = convs.map((c) => {
          const m = metaMap[c.id];
          return {
            ...c,
            ticket_status: m?.ticket_status || (c.status === 'closed' ? 'closed' : 'open'),
            priority: m?.priority || 'normal',
            category: m?.category || 'technical',
            assigned_to_name: m?.assigned_to_name || '',
            updated_at: m?.updated_at || c.last_message_at || c.created_at,
          };
        });

        const total = enriched.length;
        const openCount = enriched.filter((t) => t.ticket_status === 'open').length;
        const inProgressCount = enriched.filter((t) => t.ticket_status === 'in_progress').length;
        const resolvedCount = enriched.filter((t) => t.ticket_status === 'resolved').length;
        const closedCount = enriched.filter((t) => t.ticket_status === 'closed').length;
        const waitingReplyCount = enriched.filter((t) => Number(t.unread_by_admin || 0) > 0 && !['resolved', 'closed'].includes(t.ticket_status)).length;
        const unassignedCount = enriched.filter((t) => !t.assigned_to_name && !['resolved', 'closed'].includes(t.ticket_status)).length;
        const resolveRate = total > 0 ? Math.round(((resolvedCount + closedCount) / total) * 100) : 0;

        const new24h = enriched.filter((t) => new Date(t.created_at).getTime() >= t24).length;
        const resolved24h = enriched.filter((t) => ['resolved', 'closed'].includes(t.ticket_status) && new Date(t.updated_at).getTime() >= t24).length;
        const messages24h = msgs.filter((m) => new Date(m.created_at).getTime() >= t24).length;
        const new7d = enriched.filter((t) => new Date(t.created_at).getTime() >= t7d).length;

        // Daily trend over last N days
        const trend = [];
        for (let i = days - 1; i >= 0; i--) {
          const d = new Date(now - i * dayMs);
          const key = d.toISOString().slice(0, 10);
          const createdOnDay = enriched.filter((t) => String(t.created_at || '').slice(0, 10) === key).length;
          const resolvedOnDay = enriched.filter((t) => ['resolved', 'closed'].includes(t.ticket_status) && String(t.updated_at || '').slice(0, 10) === key).length;
          trend.push({ date: key, created: createdOnDay, resolved: resolvedOnDay });
        }

        const byStatus = [
          { label: 'مفتوح', value: openCount },
          { label: 'قيد التنفيذ', value: inProgressCount },
          { label: 'بانتظار الطالب', value: enriched.filter((t) => t.ticket_status === 'waiting_student').length },
          { label: 'نجح / تم الحل', value: resolvedCount },
          { label: 'مغلق', value: closedCount },
          { label: 'فشل', value: enriched.filter((t) => t.ticket_status === 'failed').length },
        ];
        const byPriority = [
          { label: 'عاجلة', value: enriched.filter((t) => t.priority === 'urgent').length },
          { label: 'مرتفعة', value: enriched.filter((t) => t.priority === 'high').length },
          { label: 'عادية', value: enriched.filter((t) => t.priority === 'normal').length },
          { label: 'منخفضة', value: enriched.filter((t) => t.priority === 'low').length },
        ];
        const catNames = {
          technical: 'مشكلة تقنية',
          subscription: 'اشتراكات وأكواد',
          content: 'الشرح والمحتوى',
          exam: 'الامتحانات',
          account: 'الحساب',
          other: 'أخرى',
        };
        const byCategory = Object.entries(catNames).map(([k, label]) => ({
          label,
          value: enriched.filter((t) => t.category === k).length,
        }));

        return res.status(200).json({
          metrics: {
            total,
            open: openCount,
            in_progress: inProgressCount,
            resolved: resolvedCount,
            closed: closedCount,
            waiting_reply: waitingReplyCount,
            unassigned: unassignedCount,
            resolve_rate: resolveRate,
            new_24h: new24h,
            resolved_24h: resolved24h,
            messages_24h: messages24h,
            new_7d: new7d,
          },
          trend,
          by_status: byStatus,
          by_priority: byPriority,
          by_category: byCategory,
        });
      }

      const convId = req.query.conversation_id ? Number(req.query.conversation_id) : null;

      if (user.role === 'student') {
        const [convsRes, metaRes, notifRes] = await Promise.all([
          supabase.from('support_conversations').select('*').eq('student_id', user.id).order('last_message_at', { ascending: false }),
          supabase.from('ticket_metadata').select('conversation_id, ticket_code, category, priority, ticket_status, assigned_to_name, updated_at'),
          supabase.from('ticket_notifications').select('*').eq('recipient_role', 'student').eq('recipient_user_id', user.id).order('created_at', { ascending: false }).limit(25),
        ]);
        if (convsRes.error) throw convsRes.error;

        const metaMap = Object.fromEntries((metaRes.data || []).map((m) => [m.conversation_id, m]));
        const conversations = (convsRes.data || []).map((c) => {
          const meta = metaMap[c.id];
          return {
            ...c,
            ticket_code: meta?.ticket_code || `TKT-${1000 + c.id}`,
            category: meta?.category || 'technical',
            priority: meta?.priority || 'normal',
            ticket_status: meta?.ticket_status || (c.status === 'closed' ? 'closed' : 'open'),
            assigned_to_name: meta?.assigned_to_name || null,
            // Security: internal_notes is NEVER returned to students!
          };
        });

        let messages = [];
        let attachments = [];
        if (convId) {
          const owned = conversations.find((c) => c.id === convId);
          if (!owned) return res.status(403).json({ error: 'غير مصرح لك بعرض هذه التذكرة' });

          const [msgsRes, attRes] = await Promise.all([
            supabase.from('support_messages').select('*').eq('conversation_id', convId).order('created_at', { ascending: true }),
            supabase.from('ticket_attachments').select('*').eq('conversation_id', convId).order('created_at', { ascending: true }),
          ]);
          if (msgsRes.error) throw msgsRes.error;

          attachments = attRes.data || [];
          const attByMsg = {};
          for (const a of attachments) {
            if (!attByMsg[a.message_id]) attByMsg[a.message_id] = [];
            attByMsg[a.message_id].push(a);
          }
          messages = (msgsRes.data || []).map((m) => ({
            ...m,
            attachments: attByMsg[m.id] || [],
          }));

          if (owned.unread_by_student > 0) {
            await supabase.from('support_conversations').update({ unread_by_student: 0 }).eq('id', convId);
          }
          await supabase
            .from('ticket_notifications')
            .update({ is_read: true })
            .eq('recipient_role', 'student')
            .eq('recipient_user_id', user.id)
            .eq('conversation_id', convId)
            .eq('is_read', false);
        }

        const notifications = notifRes.data || [];
        return res.status(200).json({
          chat_enabled: policy.enabled,
          closed_message: policy.closed_message,
          conversations,
          messages,
          attachments,
          notifications,
          unread_notifications: notifications.filter((n) => !n.is_read).length,
        });
      }

      // ADMIN VIEW: all tickets + metadata + internal notes + server-side search & filters + notifications
      if (user.role === 'admin') {
        const [convsRes, metaRes, stuRes, notifRes, attCountRes] = await Promise.all([
          supabase.from('support_conversations').select('*').order('last_message_at', { ascending: false }),
          supabase.from('ticket_metadata').select('*'),
          supabase.from('users').select('id, full_name, phone, grade').eq('role', 'student'),
          supabase.from('ticket_notifications').select('*').eq('recipient_role', 'admin').order('created_at', { ascending: false }).limit(30),
          supabase.from('ticket_attachments').select('id, conversation_id'),
        ]);
        if (convsRes.error) throw convsRes.error;

        const metaMap = Object.fromEntries((metaRes.data || []).map((m) => [m.conversation_id, m]));
        const stuMap = Object.fromEntries((stuRes.data || []).map((s) => [s.id, s]));
        const attCount = {};
        for (const a of attCountRes.data || []) {
          attCount[a.conversation_id] = (attCount[a.conversation_id] || 0) + 1;
        }

        let conversations = (convsRes.data || []).map((c) => {
          const meta = metaMap[c.id];
          return {
            ...c,
            ticket_code: meta?.ticket_code || `TKT-${1000 + c.id}`,
            category: meta?.category || 'technical',
            priority: meta?.priority || 'normal',
            ticket_status: meta?.ticket_status || (c.status === 'closed' ? 'closed' : 'open'),
            assigned_to_name: meta?.assigned_to_name || '',
            assigned_at: meta?.assigned_at || null,
            internal_notes: meta?.internal_notes || '',
            attachments_count: attCount[c.id] || 0,
            student_name: stuMap[c.student_id]?.full_name || 'طالب محذوف',
            student_phone: stuMap[c.student_id]?.phone || '',
            student_grade: stuMap[c.student_id]?.grade || '',
          };
        });

        // Summary stats before filtering
        const summary = {
          total: conversations.length,
          open: conversations.filter((c) => ['open', 'in_progress', 'waiting_student'].includes(c.ticket_status)).length,
          urgent: conversations.filter((c) => c.priority === 'urgent' && !['resolved', 'closed'].includes(c.ticket_status)).length,
          unassigned: conversations.filter((c) => !c.assigned_to_name && !['resolved', 'closed'].includes(c.ticket_status)).length,
          resolved: conversations.filter((c) => ['resolved', 'closed'].includes(c.ticket_status)).length,
        };

        // Server-side filters
        const statusF = String(req.query.status || '').trim();
        const priorityF = String(req.query.priority || '').trim();
        const categoryF = String(req.query.category || '').trim();
        const assignedF = String(req.query.assigned || '').trim();
        const searchF = String(req.query.search || '').trim().toLowerCase();

        if (statusF && statusF !== 'all') {
          conversations = conversations.filter((c) => c.ticket_status === statusF);
        }
        if (priorityF && priorityF !== 'all') {
          conversations = conversations.filter((c) => c.priority === priorityF);
        }
        if (categoryF && categoryF !== 'all') {
          conversations = conversations.filter((c) => c.category === categoryF);
        }
        if (assignedF === 'unassigned') {
          conversations = conversations.filter((c) => !c.assigned_to_name);
        } else if (assignedF && assignedF !== 'all') {
          conversations = conversations.filter((c) => c.assigned_to_name === assignedF);
        }
        if (searchF) {
          conversations = conversations.filter(
            (c) =>
              c.ticket_code.toLowerCase().includes(searchF) ||
              (c.subject || '').toLowerCase().includes(searchF) ||
              (c.student_name || '').toLowerCase().includes(searchF) ||
              (c.student_phone || '').includes(searchF)
          );
        }

        let messages = [];
        let attachments = [];
        if (convId) {
          const [msgsRes, attRes] = await Promise.all([
            supabase.from('support_messages').select('*').eq('conversation_id', convId).order('created_at', { ascending: true }),
            supabase.from('ticket_attachments').select('*').eq('conversation_id', convId).order('created_at', { ascending: true }),
          ]);
          if (msgsRes.error) throw msgsRes.error;

          attachments = attRes.data || [];
          const attByMsg = {};
          for (const a of attachments) {
            if (!attByMsg[a.message_id]) attByMsg[a.message_id] = [];
            attByMsg[a.message_id].push(a);
          }
          messages = (msgsRes.data || []).map((m) => ({
            ...m,
            attachments: attByMsg[m.id] || [],
          }));

          await Promise.all([
            supabase.from('support_conversations').update({ unread_by_admin: 0 }).eq('id', convId),
            supabase
              .from('ticket_notifications')
              .update({ is_read: true })
              .eq('recipient_role', 'admin')
              .eq('conversation_id', convId)
              .eq('is_read', false),
          ]);
        }

        const notifications = notifRes.data || [];
        return res.status(200).json({
          chat_enabled: policy.enabled,
          closed_message: policy.closed_message,
          summary,
          conversations,
          messages,
          attachments,
          notifications,
          unread_notifications: notifications.filter((n) => !n.is_read).length,
        });
      }
    }

    // =================== POST: START TICKET / SEND MESSAGE + ATTACHMENTS / MARK NOTIFS READ ===================
    if (req.method === 'POST') {
      const { action } = req.body || {};

      if (action === 'mark-notifications-read') {
        let q = supabase.from('ticket_notifications').update({ is_read: true }).eq('recipient_role', user.role);
        if (user.role === 'student') q = q.eq('recipient_user_id', user.id);
        await q;
        return res.status(200).json({ ok: true });
      }

      if (user.role === 'student') {
        if (!policy.enabled) {
          return res.status(403).json({ error: policy.closed_message });
        }

        if (action === 'start') {
          const subject = String(req.body.subject || '').trim() || 'تذكرة دعم فني';
          const message = String(req.body.message || '').trim();
          const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : 'technical';
          const priority = VALID_PRIORITIES.includes(req.body.priority) ? req.body.priority : 'normal';
          const attachment = req.body.attachment || null;

          if (message.length < 2 && !attachment?.file_url) {
            return res.status(400).json({ error: 'يرجى كتابة رسالتك أو إرفاق ملف أولاً' });
          }

          const nowIso = new Date().toISOString();
          const { data: conv, error: cErr } = await supabase
            .from('support_conversations')
            .insert({
              student_id: user.id,
              subject: subject.slice(0, 140),
              status: 'open',
              unread_by_admin: 1,
              unread_by_student: 0,
              last_message_at: nowIso,
              created_at: nowIso,
            })
            .select('*')
            .single();
          if (cErr) throw cErr;

          const meta = await ensureMetadata(conv.id, { category, priority, ticket_status: 'open' });

          const { data: msg, error: mErr } = await supabase
            .from('support_messages')
            .insert({
              conversation_id: conv.id,
              sender_role: 'student',
              sender_id: user.id,
              message: (message || 'تم إرفاق ملف للتذكرة').slice(0, 2000),
              created_at: nowIso,
            })
            .select('*')
            .single();
          if (mErr) throw mErr;

          if (attachment?.file_url) {
            await supabase.from('ticket_attachments').insert({
              conversation_id: conv.id,
              message_id: msg.id,
              uploaded_by_role: 'student',
              file_name: String(attachment.file_name || 'مرفق').slice(0, 140),
              file_url: String(attachment.file_url),
              file_type: attachment.file_type || 'image',
              file_size: attachment.file_size || null,
              created_at: nowIso,
            });
          }

          await createTicketNotification({
            recipientRole: 'admin',
            conversationId: conv.id,
            title: `تذكرة جديدة ${meta.ticket_code} من ${user.full_name}`,
            body: `${subject} — ${message.slice(0, 120)}`,
          });

          return res.status(201).json({
            conversation: { ...conv, ...meta },
            message: msg,
          });
        }

        if (action === 'send') {
          const conversation_id = Number(req.body.conversation_id);
          const message = String(req.body.message || '').trim();
          const attachment = req.body.attachment || null;
          if (!conversation_id || (message.length < 1 && !attachment?.file_url)) {
            return res.status(400).json({ error: 'يرجى كتابة رسالة أو إرفاق ملف' });
          }

          const { data: conv } = await supabase
            .from('support_conversations')
            .select('*')
            .eq('id', conversation_id)
            .eq('student_id', user.id)
            .maybeSingle();

          if (!conv) return res.status(403).json({ error: 'غير مصرح لك بالمراسلة في هذه التذكرة' });
          if (conv.status !== 'open') {
            return res.status(403).json({ error: 'تم إغلاق هذه التذكرة من قِبل الإدارة.' });
          }

          const nowIso = new Date().toISOString();
          const { data: msg, error: mErr } = await supabase
            .from('support_messages')
            .insert({
              conversation_id,
              sender_role: 'student',
              sender_id: user.id,
              message: (message || 'تم إرفاق ملف').slice(0, 2000),
              created_at: nowIso,
            })
            .select('*')
            .single();
          if (mErr) throw mErr;

          if (attachment?.file_url) {
            await supabase.from('ticket_attachments').insert({
              conversation_id,
              message_id: msg.id,
              uploaded_by_role: 'student',
              file_name: String(attachment.file_name || 'مرفق').slice(0, 140),
              file_url: String(attachment.file_url),
              file_type: attachment.file_type || 'image',
              file_size: attachment.file_size || null,
              created_at: nowIso,
            });
          }

          const meta = await ensureMetadata(conversation_id);
          await Promise.all([
            supabase
              .from('support_conversations')
              .update({
                last_message_at: nowIso,
                unread_by_admin: Number(conv.unread_by_admin || 0) + 1,
              })
              .eq('id', conversation_id),
            meta?.ticket_status === 'waiting_student'
              ? supabase.from('ticket_metadata').update({ ticket_status: 'open', updated_at: nowIso }).eq('conversation_id', conversation_id)
              : Promise.resolve(),
          ]);

          await createTicketNotification({
            recipientRole: 'admin',
            conversationId: conversation_id,
            title: `رد جديد على ${meta?.ticket_code || `TKT-${1000 + conversation_id}`} من ${user.full_name}`,
            body: message.slice(0, 140) || 'أرفق الطالب ملفاً جديداً',
          });

          return res.status(201).json({ message: msg });
        }

        return res.status(400).json({ error: 'إجراء غير معروف' });
      }

      if (user.role === 'admin') {
        if (action === 'create-faq') {
          const question = String(req.body.question || '').trim();
          const answer = String(req.body.answer || '').trim();
          if (!question || !answer) return res.status(400).json({ error: 'السؤال والإجابة مطلوبان' });
          const nowIso = new Date().toISOString();
          const { data, error } = await supabase
            .from('faqs')
            .insert({
              question,
              answer,
              tags: String(req.body.tags || '').trim(),
              is_published: req.body.is_published !== false,
              sort_order: Number(req.body.sort_order || 0),
              created_at: nowIso,
              updated_at: nowIso,
            })
            .select('*')
            .single();
          if (error) throw error;
          await logAdminAction(user.id, 'إضافة سؤال شائع', 'faq', data.id, `تمت إضافة سؤال شائع: ${question.slice(0, 60)}`);
          return res.status(201).json({ faq: data });
        }

        if (action === 'admin-create-ticket') {
          const student_id = Number(req.body.student_id);
          const subject = String(req.body.subject || '').trim() || 'تذكرة دعم من الإدارة';
          const message = String(req.body.message || '').trim();
          const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : 'technical';
          const priority = VALID_PRIORITIES.includes(req.body.priority) ? req.body.priority : 'normal';
          const assigned_to_name = String(req.body.assigned_to_name || 'المدير الرئيسي').trim();
          if (!student_id || message.length < 2) {
            return res.status(400).json({ error: 'يرجى اختيار الطالب وكتابة الرسالة' });
          }

          const nowIso = new Date().toISOString();
          const { data: conv, error: cErr } = await supabase
            .from('support_conversations')
            .insert({
              student_id,
              subject: subject.slice(0, 140),
              status: 'open',
              unread_by_admin: 0,
              unread_by_student: 1,
              last_message_at: nowIso,
              created_at: nowIso,
            })
            .select('*')
            .single();
          if (cErr) throw cErr;

          const meta = await ensureMetadata(conv.id, { category, priority, ticket_status: 'open', assigned_to_name });
          const { data: msg, error: mErr } = await supabase
            .from('support_messages')
            .insert({
              conversation_id: conv.id,
              sender_role: 'admin',
              sender_id: user.id,
              message: message.slice(0, 2000),
              created_at: nowIso,
            })
            .select('*')
            .single();
          if (mErr) throw mErr;

          await createTicketNotification({
            recipientRole: 'student',
            recipientUserId: student_id,
            conversationId: conv.id,
            title: `تذكرة دعم جديدة ${meta.ticket_code} من إدارة الدحيح`,
            body: `${subject} — ${message.slice(0, 120)}`,
          });

          await logAdminAction(user.id, 'إنشاء تذكرة دعم لطالب', 'support_ticket', conv.id, `إنشاء التذكرة ${meta.ticket_code} للطالب #${student_id}`);
          return res.status(201).json({ conversation: { ...conv, ...meta }, message: msg });
        }

        if (action === 'send') {
          const conversation_id = Number(req.body.conversation_id);
          const message = String(req.body.message || '').trim();
          const attachment = req.body.attachment || null;
          if (!conversation_id || (message.length < 1 && !attachment?.file_url)) {
            return res.status(400).json({ error: 'يرجى كتابة الرد أو إرفاق ملف أولاً' });
          }

          const { data: conv } = await supabase
            .from('support_conversations')
            .select('*')
            .eq('id', conversation_id)
            .maybeSingle();

          if (!conv) return res.status(404).json({ error: 'التذكرة غير موجودة' });

          const nowIso = new Date().toISOString();
          const { data: msg, error: mErr } = await supabase
            .from('support_messages')
            .insert({
              conversation_id,
              sender_role: 'admin',
              sender_id: user.id,
              message: (message || 'تم إرفاق ملف من الإدارة').slice(0, 2000),
              created_at: nowIso,
            })
            .select('*')
            .single();
          if (mErr) throw mErr;

          if (attachment?.file_url) {
            await supabase.from('ticket_attachments').insert({
              conversation_id,
              message_id: msg.id,
              uploaded_by_role: 'admin',
              file_name: String(attachment.file_name || 'مرفق').slice(0, 140),
              file_url: String(attachment.file_url),
              file_type: attachment.file_type || 'image',
              file_size: attachment.file_size || null,
              created_at: nowIso,
            });
          }

          const meta = await ensureMetadata(conversation_id);
          const nextTicketStatus = meta?.ticket_status === 'open' ? 'in_progress' : meta?.ticket_status || 'in_progress';

          await Promise.all([
            supabase
              .from('support_conversations')
              .update({
                last_message_at: nowIso,
                unread_by_student: Number(conv.unread_by_student || 0) + 1,
                unread_by_admin: 0,
              })
              .eq('id', conversation_id),
            supabase
              .from('ticket_metadata')
              .update({ ticket_status: nextTicketStatus, updated_at: nowIso })
              .eq('conversation_id', conversation_id),
          ]);

          await createTicketNotification({
            recipientRole: 'student',
            recipientUserId: conv.student_id,
            conversationId: conversation_id,
            title: `رد جديد من إدارة الدحيح على ${meta?.ticket_code || `TKT-${1000 + conversation_id}`}`,
            body: message.slice(0, 140) || 'تم إرفاق ملف من الدعم الفني',
          });

          return res.status(201).json({ message: msg });
        }

        return res.status(400).json({ error: 'إجراء غير معروف' });
      }
    }

    // =================== PUT: ADMIN ONLY — GLOBAL TOGGLE, TICKET STATUS, PRIORITY, ASSIGNMENT & INTERNAL NOTES ===================
    if (req.method === 'PUT') {
      if (user.role !== 'admin') {
        return res.status(403).json({ error: 'إدارة التذاكر والإسناد وفتح أو غلق الدعم متاح للإدارة فقط.' });
      }

      const { action } = req.body || {};

      if (action === 'toggle-global') {
        const enabled = Boolean(req.body.enabled);
        const closed_message =
          req.body.closed_message !== undefined
            ? String(req.body.closed_message).trim()
            : policy.closed_message;

        const nowIso = new Date().toISOString();
        if (policy.id) {
          await supabase
            .from('platform_policies')
            .update({
              support_chat_enabled: enabled,
              support_chat_closed_message: closed_message,
              updated_at: nowIso,
            })
            .eq('id', policy.id);
        } else {
          await supabase.from('platform_policies').insert({
            max_student_devices: 2,
            device_limit_mode: 'block',
            support_chat_enabled: enabled,
            support_chat_closed_message: closed_message,
            updated_at: nowIso,
          });
        }

        await logAdminAction(
          user.id,
          enabled ? 'فتح شات الدعم الفني' : 'إغلاق شات الدعم الفني',
          'support_chat',
          null,
          enabled ? 'تم تفعيل وفتح شات الدعم الفني والتذاكر لجميع الطلاب' : 'تم إغلاق شات الدعم الفني مؤقتاً'
        );

        return res.status(200).json({
          ok: true,
          chat_enabled: enabled,
          closed_message,
          message: enabled ? 'تم فتح شات الدعم الفني بنجاح' : 'تم إغلاق شات الدعم الفني بنجاح',
        });
      }

      if (action === 'toggle-conversation') {
        const conversation_id = Number(req.body.conversation_id);
        const status = req.body.status === 'closed' ? 'closed' : 'open';
        if (!conversation_id) return res.status(400).json({ error: 'معرف التذكرة مطلوب' });

        const meta = await ensureMetadata(conversation_id);
        const nowIso = new Date().toISOString();
        const [{ data, error }] = await Promise.all([
          supabase.from('support_conversations').update({ status }).eq('id', conversation_id).select('*').single(),
          supabase
            .from('ticket_metadata')
            .update({ ticket_status: status === 'closed' ? 'closed' : 'open', updated_at: nowIso })
            .eq('conversation_id', conversation_id),
        ]);
        if (error) throw error;

        await createTicketNotification({
          recipientRole: 'student',
          recipientUserId: data.student_id,
          conversationId: conversation_id,
          title: status === 'closed' ? `تم إغلاق التذكرة ${meta.ticket_code}` : `تم إعادة فتح التذكرة ${meta.ticket_code}`,
          body: status === 'closed' ? 'تم إغلاق تذكرة الدعم بواسطة إدارة منصة الدحيح.' : 'تم إعادة فتح تذكرتك للمتابعة.',
        });

        await logAdminAction(
          user.id,
          status === 'closed' ? 'إغلاق تذكرة دعم' : 'إعادة فتح تذكرة دعم',
          'support_ticket',
          conversation_id,
          `تغيير حالة التذكرة ${meta.ticket_code} إلى ${status === 'closed' ? 'مغلقة' : 'مفتوحة'}`
        );

        return res.status(200).json({ conversation: data });
      }

      if (action === 'update-ticket') {
        const conversation_id = Number(req.body.conversation_id);
        if (!conversation_id) return res.status(400).json({ error: 'معرف التذكرة مطلوب' });

        const { data: conv } = await supabase
          .from('support_conversations')
          .select('*')
          .eq('id', conversation_id)
          .maybeSingle();
        if (!conv) return res.status(404).json({ error: 'التذكرة غير موجودة' });

        const meta = await ensureMetadata(conversation_id);
        const nowIso = new Date().toISOString();
        const updates = { updated_at: nowIso };

        if (req.body.ticket_status && VALID_TICKET_STATUSES.includes(req.body.ticket_status)) {
          updates.ticket_status = req.body.ticket_status;
        }
        if (req.body.priority && VALID_PRIORITIES.includes(req.body.priority)) {
          updates.priority = req.body.priority;
        }
        if (req.body.category && VALID_CATEGORIES.includes(req.body.category)) {
          updates.category = req.body.category;
        }
        if (req.body.assigned_to_name !== undefined) {
          const assignee = String(req.body.assigned_to_name || '').trim();
          updates.assigned_to_name = assignee || null;
          updates.assigned_at = assignee ? nowIso : null;
        }
        if (req.body.internal_notes !== undefined) {
          updates.internal_notes = String(req.body.internal_notes || '').slice(0, 2000);
        }

        const { data: updatedMeta, error: mErr } = await supabase
          .from('ticket_metadata')
          .update(updates)
          .eq('conversation_id', conversation_id)
          .select('*')
          .single();
        if (mErr) throw mErr;

        // Sync support_conversations open/closed status
        if (updates.ticket_status) {
          const convStatus = ['resolved', 'closed', 'failed'].includes(updates.ticket_status) ? 'closed' : 'open';
          await supabase.from('support_conversations').update({ status: convStatus }).eq('id', conversation_id);
        }

        const statusLabels = {
          open: 'مفتوحة',
          in_progress: 'قيد المعالجة',
          waiting_student: 'بانتظار رد الطالب',
          resolved: 'نجح / تم الحل',
          closed: 'مغلقة',
          failed: 'فشل / لم يُحل',
        };

        if (updates.ticket_status && updates.ticket_status !== meta.ticket_status) {
          await createTicketNotification({
            recipientRole: 'student',
            recipientUserId: conv.student_id,
            conversationId: conversation_id,
            title: `تحديث حالة التذكرة ${meta.ticket_code}`,
            body: `أصبحت حالة تذكرتك الآن: ${statusLabels[updates.ticket_status]}`,
          });
        }

        await logAdminAction(
          user.id,
          'تحديث وإسناد تذكرة دعم',
          'support_ticket',
          conversation_id,
          `تحديث التذكرة ${meta.ticket_code}${updates.assigned_to_name ? ` — مُسندة إلى: ${updates.assigned_to_name}` : ''}${updates.ticket_status ? ` — الحالة: ${statusLabels[updates.ticket_status]}` : ''}`
        );

        return res.status(200).json({ ok: true, metadata: updatedMeta, message: 'تم حفظ تحديثات التذكرة بنجاح' });
      }

      if (action === 'update-faq') {
        const id = Number(req.body.id);
        if (!id) return res.status(400).json({ error: 'معرف السؤال مطلوب' });
        const updates = { updated_at: new Date().toISOString() };
        for (const f of ['question', 'answer', 'tags', 'is_published', 'sort_order']) {
          if (req.body[f] !== undefined) updates[f] = req.body[f];
        }
        const { data, error } = await supabase.from('faqs').update(updates).eq('id', id).select('*').single();
        if (error) throw error;
        return res.status(200).json({ faq: data });
      }

      return res.status(400).json({ error: 'إجراء غير معروف' });
    }

    if (req.method === 'DELETE') {
      if (user.role !== 'admin') {
        return res.status(403).json({ error: 'هذه العملية متاحة للإدارة فقط.' });
      }
      const id = Number(req.body?.id || req.query.id);
      if (req.body?.resource === 'faq' || req.query.resource === 'faq') {
        if (!id) return res.status(400).json({ error: 'معرف السؤال مطلوب' });
        const { error } = await supabase.from('faqs').delete().eq('id', id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }
      return res.status(400).json({ error: 'مورد غير معروف' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Chat/Ticket API error:', err);
    return res.status(500).json({ error: err.message || 'خطأ في الخادم' });
  }
}
