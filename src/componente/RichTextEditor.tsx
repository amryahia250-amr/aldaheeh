import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Loader2,
  Palette,
  Underline,
  Upload,
  X,
} from 'lucide-react';
import { uploadFileAsAdmin } from '../lib/api';
import { useToast } from './Toast';

export function sanitizeRichHtml(html: string): string {
  if (!html) return '';
  return String(html)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    .replace(/javascript:/gi, '');
}

const COLOR_SWATCHES = ['#0f172a', '#e2e8f0', '#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#a855f7'];

export default function RichTextEditor({
  value,
  onChange,
  placeholder = 'اكتب وصف المحاضرة التفصيلي والنقاط الهامة والقوانين...',
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}) {
  const { showToast } = useToast();
  const editorRef = useRef<HTMLDivElement>(null);
  const [showColors, setShowColors] = useState(false);
  const [linkPopover, setLinkPopover] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [imgPopover, setImgPopover] = useState(false);
  const [imgUrl, setImgUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);

  // Sync external value only when editor differs (e.g. switching edit target or step)
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== (value || '')) {
      editorRef.current.innerHTML = value || '';
    }
  }, [value]);

  const exec = (cmd: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
    if (editorRef.current) onChange(editorRef.current.innerHTML);
  };

  const insertLink = () => {
    const url = linkUrl.trim();
    if (!url) return;
    const safeUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    const label = linkText.trim() || safeUrl;
    exec('insertHTML', `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#4f46e5;text-decoration:underline;font-weight:700;">${label}</a> `);
    setLinkUrl('');
    setLinkText('');
    setLinkPopover(false);
  };

  const insertImage = (src: string) => {
    if (!src.trim()) return;
    exec('insertHTML', `<img src="${src.trim()}" alt="صورة توضيحية" style="max-width:100%;border-radius:12px;margin:10px 0;" />`);
    setImgUrl('');
    setImgPopover(false);
  };

  return (
    <div className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 p-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <button type="button" onClick={() => exec('formatBlock', '<h2>')} title="عنوان رئيسي" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <Heading2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('formatBlock', '<h3>')} title="عنوان فرعي" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <Heading3 className="w-4 h-4" />
        </button>
        <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />
        <button type="button" onClick={() => exec('bold')} title="نص عريض" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <Bold className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('italic')} title="نص مائل" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <Italic className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('underline')} title="تحته خط" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <Underline className="w-4 h-4" />
        </button>

        {/* Color Swatches */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowColors((v) => !v);
              setLinkPopover(false);
              setImgPopover(false);
            }}
            title="لون النص"
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Palette className="w-4 h-4 text-indigo-500" />
          </button>
          {showColors && (
            <div className="absolute right-0 top-10 z-20 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl flex items-center gap-1.5">
              {COLOR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    exec('foreColor', c);
                    setShowColors(false);
                  }}
                  className="w-6 h-6 rounded-full border border-slate-300 dark:border-slate-600"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />
        <button type="button" onClick={() => exec('insertUnorderedList')} title="قائمة نقطية" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <List className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('insertOrderedList')} title="قائمة مرقمة" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <ListOrdered className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />
        <button type="button" onClick={() => exec('justifyRight')} title="محاذاة لليمين" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <AlignRight className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('justifyCenter')} title="توسيط" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <AlignCenter className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('justifyLeft')} title="محاذاة لليسار" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <AlignLeft className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />
        <button
          type="button"
          onClick={() => {
            setLinkPopover((v) => !v);
            setImgPopover(false);
            setShowColors(false);
          }}
          title="إدراج رابط"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <LinkIcon className="w-4 h-4 text-cyan-500" />
        </button>
        <button
          type="button"
          onClick={() => {
            setImgPopover((v) => !v);
            setLinkPopover(false);
            setShowColors(false);
          }}
          title="إدراج صورة"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ImageIcon className="w-4 h-4 text-emerald-500" />
        </button>
        <button type="button" onClick={() => exec('removeFormat')} title="مسح التنسيق" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <Eraser className="w-4 h-4 text-slate-400" />
        </button>
      </div>

      {/* Inline Link Popover */}
      {linkPopover && (
        <div className="p-3 bg-indigo-500/5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <input
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            placeholder="نص الرابط (اختياري)"
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs flex-1 min-w-[140px]"
          />
          <input
            dir="ltr"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://..."
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs flex-1 min-w-[160px]"
          />
          <button type="button" onClick={insertLink} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">
            إدراج
          </button>
          <button type="button" onClick={() => setLinkPopover(false)} className="p-1 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Inline Image Popover */}
      {imgPopover && (
        <div className="p-3 bg-emerald-500/5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <input
            dir="ltr"
            value={imgUrl}
            onChange={(e) => setImgUrl(e.target.value)}
            placeholder="رابط الصورة https://..."
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs flex-1 min-w-[180px]"
          />
          <button type="button" onClick={() => insertImage(imgUrl)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
            إدراج بالرابط
          </button>
          <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-cyan-400 text-xs font-bold inline-flex items-center gap-1">
            {uploadingImg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            رفع صورة
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setUploadingImg(true);
                try {
                  const res = await uploadFileAsAdmin(f, 'lectures');
                  insertImage(res.url);
                  showToast('تم رفع وإدراج الصورة في الوصف', 'success');
                } catch (err: any) {
                  showToast(err.message, 'error');
                } finally {
                  setUploadingImg(false);
                }
              }}
            />
          </label>
          <button type="button" onClick={() => setImgPopover(false)} className="p-1 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Editable Surface */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={() => {
          if (editorRef.current) onChange(editorRef.current.innerHTML);
        }}
        data-placeholder={placeholder}
        className="min-h-[160px] max-h-[340px] overflow-y-auto p-4 text-sm leading-relaxed outline-none prose prose-sm dark:prose-invert max-w-none [&_h2]:text-lg [&_h2]:font-black [&_h3]:text-base [&_h3]:font-bold [&_ul]:list-disc [&_ul]:pr-5 [&_ol]:list-decimal [&_ol]:pr-5 empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400"
      />
    </div>
  );
}
