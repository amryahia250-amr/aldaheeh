import crypto from 'crypto';
import supabase from './db-client.js';
import { setCors, requireAuth, logAdminAction } from './_security.js';

const BUCKET = 'edahih-media';
const STUDENT_HOMEWORK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'application/pdf',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/webm',
];

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const user = await requireAuth(req, res);
    if (!user) return;

    const { fileName, fileBase64, contentType, folder = 'general' } = req.body || {};

    // STRICT RBAC: Only admin can upload platform files. Students may ONLY upload image/PDF to student-homework or ticket-attachments!
    const isStudentAllowedUpload =
      user.role === 'student' && (folder === 'student-homework' || folder === 'ticket-attachments');
    if (user.role !== 'admin' && !isStudentAllowedUpload) {
      return res.status(403).json({ error: 'غير مصرح لك برفع ملفات المنصة. هذه العملية متاحة للإدارة فقط.' });
    }

    if (!fileName || !fileBase64 || !contentType) {
      return res.status(400).json({ error: 'بيانات الملف ناقصة' });
    }
    const allowedList = isStudentAllowedUpload ? STUDENT_HOMEWORK_TYPES : ALLOWED_TYPES;
    if (!allowedList.includes(contentType)) {
      return res.status(400).json({
        error: isStudentAllowedUpload
          ? 'يسمح برفع صور أو ملف PDF فقط'
          : 'نوع الملف غير مدعوم. الأنواع المسموحة: صور، PDF، صوت (MP3/WAV/OGG/M4A)، فيديوهات (MP4/WebM)',
      });
    }

    const buffer = Buffer.from(fileBase64, 'base64');
    const maxBytes = isStudentAllowedUpload ? 3 * 1024 * 1024 : 4 * 1024 * 1024;
    if (buffer.length > maxBytes) {
      return res.status(413).json({
        error: isStudentAllowedUpload
          ? 'حجم الملف المرفق يتجاوز 3 ميجابايت.'
          : 'حجم الملف يتجاوز 4 ميجابايت للرفع المباشر عبر الطلب. للملفات والفيديوهات الأكبر استخدم رابطاً مباشراً أو YouTube/Vimeo.',
      });
    }

    const ext = (fileName.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
    const safeFolder = isStudentAllowedUpload
      ? `${folder}/stu-${user.id}`
      : String(folder).replace(/[^a-z0-9\-_]/gi, '') || 'general';
    const uniquePath = `${safeFolder}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from(BUCKET)
      .upload(uniquePath, buffer, { contentType, upsert: false });

    if (upErr) throw upErr;

    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(uniquePath);
    const sizeKB = Math.max(1, Math.round(buffer.length / 1024));
    const readableSize = sizeKB >= 1024 ? `${(sizeKB / 1024).toFixed(1)} MB` : `${sizeKB} KB`;

    if (user.role === 'admin') {
      await logAdminAction(user.id, 'رفع ملف للمنصة', 'storage', uniquePath, `تم رفع الملف ${fileName} (${readableSize})`);
    }

    return res.status(200).json({
      url: urlData.publicUrl,
      path: uniquePath,
      size: readableSize,
      contentType,
    });
  } catch (err) {
    console.error('Upload API error:', err);
    return res.status(500).json({ error: err.message || 'فشل رفع الملف' });
  }
}
