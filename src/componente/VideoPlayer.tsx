import React from 'react';
import { ExternalLink, Film } from 'lucide-react';

function getYoutubeEmbed(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}?rel=0`;
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts[0] === 'embed' && parts[1]) return `https://www.youtube.com/embed/${parts[1]}?rel=0`;
      if (parts[0] === 'shorts' && parts[1]) return `https://www.youtube.com/embed/${parts[1]}?rel=0`;
    }
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '');
      if (id) return `https://www.youtube.com/embed/${id}?rel=0`;
    }
  } catch {
    return null;
  }
  return null;
}

function getVimeoEmbed(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).pop();
      if (id && /^\d+$/.test(id)) return `https://player.vimeo.com/video/${id}`;
    }
  } catch {
    return null;
  }
  return null;
}

export default function VideoPlayer({ url, title }: { url?: string | null; title?: string }) {
  if (!url) {
    return (
      <div className="aspect-video w-full rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-slate-400 p-6 text-center">
        <Film className="w-12 h-12 mb-3 opacity-40" />
        <p className="font-semibold text-slate-300">لا يوجد فيديو مرفق لهذا الدرس حالياً</p>
        <p className="text-xs text-slate-500 mt-1">يمكنك استعراض الملخصات والملفات المرفقة بالأسفل</p>
      </div>
    );
  }

  const yt = getYoutubeEmbed(url);
  if (yt) {
    return (
      <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-slate-800 shadow-2xl">
        <iframe
          src={yt}
          title={title || 'فيديو الشرح'}
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  const vimeo = getVimeoEmbed(url);
  if (vimeo) {
    return (
      <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-slate-800 shadow-2xl">
        <iframe src={vimeo} title={title || 'فيديو الشرح'} className="w-full h-full" allow="autoplay; fullscreen" allowFullScreen />
      </div>
    );
  }

  const isDirectVideo = /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url) || url.includes('/storage/v1/object/');
  if (isDirectVideo) {
    return (
      <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-slate-800 shadow-2xl">
        <video src={url} controls controlsList="nodownload" className="w-full h-full" playsInline />
      </div>
    );
  }

  return (
    <div className="aspect-video w-full rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 border border-indigo-500/30 flex flex-col items-center justify-center p-6 text-center">
      <Film className="w-12 h-12 text-cyan-400 mb-3" />
      <p className="text-white font-bold mb-2">فيديو الدرس عبر رابط خارجي</p>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition"
      >
        <ExternalLink className="w-4 h-4" />
        فتح فيديو الشرح
      </a>
    </div>
  );
}
