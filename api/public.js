import supabase from './db-client.js';
import { setCors, normalizePhone, isValidEgyptianPhone } from './_security.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      const [
        settingsRes,
        coursesRes,
        unitsRes,
        lessonsRes,
        examsRes,
        studentsRes,
        reviewsRes,
      ] = await Promise.all([
        supabase.from('platform_settings').select('*').limit(1).maybeSingle(),
        supabase.from('courses').select('*').eq('is_published', true).order('sort_order', { ascending: true }).order('id', { ascending: false }),
        supabase.from('units').select('id, course_id').eq('is_published', true),
        supabase.from('lessons').select('id, course_id').eq('is_published', true),
        supabase.from('exams').select('id').eq('is_published', true),
        supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'student').eq('is_active', true),
        supabase
          .from('student_reviews')
          .select('id, rating, comment, created_at, student_id')
          .eq('is_approved', true)
          .order('created_at', { ascending: false })
          .limit(12),
      ]);

      const publishedCourses = coursesRes.data || [];
      const publishedUnits = unitsRes.data || [];
      const publishedLessons = lessonsRes.data || [];

      const unitCountByCourse = {};
      for (const u of publishedUnits) {
        unitCountByCourse[u.course_id] = (unitCountByCourse[u.course_id] || 0) + 1;
      }
      const lessonCountByCourse = {};
      for (const l of publishedLessons) {
        lessonCountByCourse[l.course_id] = (lessonCountByCourse[l.course_id] || 0) + 1;
      }

      const enrichedCourses = publishedCourses.map((c) => ({
        ...c,
        units_count: unitCountByCourse[c.id] || 0,
        lessons_count: lessonCountByCourse[c.id] || 0,
      }));

      // Enrich approved reviews with student names & grades (no phone numbers exposed!)
      const rawReviews = reviewsRes.data || [];
      let enrichedReviews = [];
      if (rawReviews.length > 0) {
        const studentIds = [...new Set(rawReviews.map((r) => r.student_id))];
        const { data: reviewers } = await supabase
          .from('users')
          .select('id, full_name, grade, governorate')
          .in('id', studentIds);
        const map = Object.fromEntries((reviewers || []).map((u) => [u.id, u]));
        enrichedReviews = rawReviews.map((r) => ({
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          created_at: r.created_at,
          student_name: map[r.student_id]?.full_name || 'طالب بالمنصة',
          student_grade: map[r.student_id]?.grade || '',
          student_governorate: map[r.student_id]?.governorate || '',
        }));
      }

      const gradeCounts = { '1st': 0, '2nd': 0, '3rd': 0 };
      for (const c of publishedCourses) {
        if (gradeCounts[c.grade] !== undefined) gradeCounts[c.grade] += 1;
      }

      const rawSettings = settingsRes.data || null;
      const bgCfg = rawSettings?.grades_config?._background || {};
      const publicSettings = rawSettings
        ? {
            ...rawSettings,
            teacher_image_url: rawSettings?.grades_config?._teacher_image_url || '',
            bg_color_start: bgCfg.bg_color_start || '#0f172a',
            bg_color_mid: bgCfg.bg_color_mid || '#1e1b4b',
            bg_color_end: bgCfg.bg_color_end || '#083344',
            bg_symbols_enabled: bgCfg.bg_symbols_enabled !== false,
            bg_symbols_opacity: bgCfg.bg_symbols_opacity ?? 16,
          }
        : null;

      return res.status(200).json({
        settings: publicSettings,
        courses: enrichedCourses,
        reviews: enrichedReviews,
        stats: {
          published_courses: publishedCourses.length,
          published_lessons: publishedLessons.length,
          published_exams: (examsRes.data || []).length,
          active_students: studentsRes.count || 0,
          courses_by_grade: gradeCounts,
        },
      });
    }

    if (req.method === 'POST') {
      const full_name = String(req.body?.full_name || '').trim();
      const phone = normalizePhone(req.body?.phone);
      const subject = String(req.body?.subject || '').trim();
      const message = String(req.body?.message || '').trim();

      if (full_name.length < 3) {
        return res.status(400).json({ error: 'يرجى إدخال الاسم بشكل صحيح' });
      }
      if (!isValidEgyptianPhone(phone)) {
        return res.status(400).json({ error: 'يرجى إدخال رقم هاتف مصري صحيح' });
      }
      if (message.length < 5) {
        return res.status(400).json({ error: 'يرجى كتابة رسالتك بوضوح' });
      }

      const { error } = await supabase.from('support_requests').insert({
        request_type: 'support',
        phone,
        full_name,
        subject: subject || 'استفسار ودعم فني',
        message,
        status: 'pending',
        created_at: new Date().toISOString(),
      });
      if (error) throw error;

      return res.status(201).json({
        ok: true,
        message: 'تم إرسال رسالتك إلى فريق دعم منصة الدحيح بنجاح، سنرد عليك في أقرب وقت.',
      });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Public API error:', err);
    return res.status(500).json({ error: err.message || 'خطأ في الخادم' });
  }
}
