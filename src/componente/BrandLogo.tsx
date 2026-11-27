import React from 'react';
import { useTheme } from '../contexts/ThemeContext';

interface BrandLogoProps {
  logoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  subtitle?: string;
  primaryColor?: string;
  accentColor?: string;
}

export default function BrandLogo({
  logoUrl,
  size = 'md',
  showSubtitle = false,
  subtitle = 'منصة الفيزياء للثانوية العامة',
  primaryColor,
  accentColor,
}: BrandLogoProps) {
  const { branding } = useTheme();
  const effectiveLogo = logoUrl !== undefined ? logoUrl : branding.logo_url;
  const pColor = primaryColor || branding.primary_color || '#4f46e5';
  const aColor = accentColor || branding.accent_color || '#06b6d4';

  const iconDim = size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-11 h-11';
  const titleCls =
    size === 'sm' ? 'text-xl font-black' : size === 'lg' ? 'text-3xl font-black' : 'text-2xl font-black';

  return (
    <div className="flex items-center gap-3 select-none">
      {effectiveLogo ? (
        <img
          src={effectiveLogo}
          alt="شعار الدحيح"
          className={`${iconDim} rounded-xl object-cover border border-white/20 shadow-lg shrink-0`}
        />
      ) : (
        <div
          className={`${iconDim} rounded-xl p-1.5 shadow-lg ring-1 ring-white/20 flex items-center justify-center shrink-0`}
          style={{ backgroundImage: `linear-gradient(135deg, ${pColor}, ${aColor})` }}
        >
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
            <ellipse cx="32" cy="32" rx="22" ry="9" transform="rotate(35 32 32)" stroke="#ffffff" strokeWidth="3" opacity="0.9" />
            <ellipse cx="32" cy="32" rx="22" ry="9" transform="rotate(-35 32 32)" stroke="#e0f2fe" strokeWidth="3" opacity="0.85" />
            <ellipse cx="32" cy="32" rx="22" ry="9" transform="rotate(90 32 32)" stroke="#e0e7ff" strokeWidth="2.2" opacity="0.6" />
            <circle cx="32" cy="32" r="5.5" fill="#fbbf24" />
            <circle cx="50" cy="21" r="2.8" fill="#ffffff" />
          </svg>
        </div>
      )}
      <div className="leading-tight">
        <div
          className={`${titleCls} tracking-tight bg-clip-text text-transparent`}
          style={{ backgroundImage: `linear-gradient(270deg, ${pColor}, ${aColor})` }}
        >
          الدحيح
        </div>
        {showSubtitle && (
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{subtitle}</div>
        )}
      </div>
    </div>
  );
}
