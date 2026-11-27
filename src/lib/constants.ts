export const GRADES = [
  { id: '1st', label: 'الصف الأول الثانوي', short: 'أولى ثانوي', badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30' },
  { id: '2nd', label: 'الصف الثاني الثانوي', short: 'تانية ثانوي', badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30' },
  { id: '3rd', label: 'الصف الثالث الثانوي', short: 'تالتة ثانوي', badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30' },
] as const;

export type GradeId = '1st' | '2nd' | '3rd';

export function getGradeLabel(grade?: string | null): string {
  const found = GRADES.find((g) => g.id === grade);
  return found ? found.label : 'غير محدد';
}

export function getGradeBadge(grade?: string | null): string {
  const found = GRADES.find((g) => g.id === grade);
  return found ? found.badge : 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';
}

export const EGYPT_GOVERNORATES = [
  'القاهرة',
  'الجيزة',
  'الإسكندرية',
  'القليوبية',
  'الدقهلية',
  'الشرقية',
  'الغربية',
  'المنوفية',
  'البحيرة',
  'كفر الشيخ',
  'دمياط',
  'بورسعيد',
  'الإسماعيلية',
  'السويس',
  'الفيوم',
  'بني سويف',
  'المنيا',
  'أسيوط',
  'سوهاج',
  'قنا',
  'الأقصر',
  'أسوان',
  'البحر الأحمر',
  'الوادي الجديد',
  'مطروح',
  'شمال سيناء',
  'جنوب سيناء',
];

export const EXAM_TYPES = [
  { id: 'lesson', label: 'امتحان درس' },
  { id: 'unit', label: 'امتحان وحدة / فصل' },
  { id: 'comprehensive', label: 'امتحان شامل' },
];

export function getExamTypeLabel(type?: string): string {
  return EXAM_TYPES.find((t) => t.id === type)?.label || 'امتحان';
}

export const ATTACHMENT_TYPES = [
  { id: 'pdf', label: 'ملف PDF' },
  { id: 'summary', label: 'ملخص درس' },
  { id: 'assignment', label: 'واجب وتدريبات' },
  { id: 'image', label: 'صورة / سبورة' },
  { id: 'video', label: 'فيديو إضافي' },
  { id: 'link', label: 'رابط خارجي' },
];

export function getAttachmentTypeLabel(type?: string): string {
  return ATTACHMENT_TYPES.find((t) => t.id === type)?.label || 'مرفق';
}

export function formatDateAr(dateStr?: string | null): string {
  if (!dateStr) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateStr));
  } catch {
    return dateStr;
  }
}

export function formatShortDateAr(dateStr?: string | null): string {
  if (!dateStr) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(dateStr));
  } catch {
    return dateStr;
  }
}

export function exportRowsToExcelCSV(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]) {
  const escapeCell = (val: string | number | boolean | null | undefined) => {
    const s = val == null ? '' : String(val);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
