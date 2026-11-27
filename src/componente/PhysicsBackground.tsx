import React from 'react';
import { useTheme } from '../contexts/ThemeContext';

export default function PhysicsBackground({
  previewColors,
  previewSymbols,
  previewOpacity,
  contained = false,
}: {
  previewColors?: { start: string; mid: string; end: string };
  previewSymbols?: boolean;
  previewOpacity?: number;
  contained?: boolean;
}) {
  const { theme, branding } = useTheme();
  const c1 = previewColors?.start || branding.bg_color_start || '#0f172a';
  const c2 = previewColors?.mid || branding.bg_color_mid || '#1e1b4b';
  const c3 = previewColors?.end || branding.bg_color_end || '#083344';
  const showSymbols = previewSymbols !== undefined ? previewSymbols : branding.bg_symbols_enabled !== false;
  const opacityPct = previewOpacity !== undefined ? previewOpacity : branding.bg_symbols_opacity ?? 16;

  // In light mode, soften the gradient subtly so dark text stays effortlessly legible while honoring admin's chosen colors
  const isLight = !contained && theme === 'light';
  const bgGradient = `linear-gradient(135deg, ${c1} 0%, ${c2} 52%, ${c3} 100%)`;
  const symbolAlpha = Math.min(0.45, Math.max(0.04, opacityPct / 100));

  const formulas = [
    { text: 'E = mc²', top: '9%', right: '8%', size: 'text-2xl sm:text-3xl', delay: '0s' },
    { text: 'F = m · a', top: '22%', left: '10%', size: 'text-xl sm:text-2xl', delay: '1.2s' },
    { text: 'V = I · R', top: '46%', right: '5%', size: 'text-xl sm:text-2xl', delay: '2.4s' },
    { text: 'λ = h / p', top: '68%', left: '7%', size: 'text-2xl sm:text-3xl', delay: '0.8s' },
    { text: 'Φ = B · A · cos θ', top: '82%', right: '14%', size: 'text-lg sm:text-xl', delay: '1.8s' },
    { text: 'Ω', top: '16%', left: '42%', size: 'text-4xl sm:text-5xl', delay: '2s' },
    { text: 'Δφ', top: '56%', left: '34%', size: 'text-3xl sm:text-4xl', delay: '0.5s' },
    { text: 'ΣF = 0', top: '34%', left: '72%', size: 'text-lg sm:text-xl', delay: '1.5s' },
    { text: 'ħω', top: '76%', left: '54%', size: 'text-3xl', delay: '2.8s' },
  ];

  return (
    <div
      aria-hidden="true"
      className={
        contained
          ? 'relative w-full h-36 rounded-2xl overflow-hidden border border-white/15 shadow-inner select-none'
          : 'fixed inset-0 z-0 pointer-events-none overflow-hidden select-none transition-colors duration-500'
      }
      style={{ backgroundImage: bgGradient }}
    >
      {/* Luminous Physics Aura Orbs */}
      <div
        className="absolute -top-24 -right-24 w-96 h-96 rounded-full blur-3xl opacity-35"
        style={{ background: `radial-gradient(circle, ${c2}, transparent 70%)` }}
      />
      <div
        className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full blur-3xl opacity-35"
        style={{ background: `radial-gradient(circle, ${c3}, transparent 70%)` }}
      />

      {/* Light-mode translucent veil so light theme stays bright & crisp with the chosen gradient tint */}
      {isLight && <div className="absolute inset-0 bg-white/82 backdrop-blur-[1px]" />}

      {/* Physics Symbols, Atom Orbitals & Electromagnetic Waves */}
      {showSymbols && (
        <div
          className="absolute inset-0"
          style={{
            opacity: isLight ? Math.min(0.28, symbolAlpha * 1.1) : symbolAlpha,
            color: isLight ? c2 : '#e0f2fe',
          }}
        >
          {/* Large Atom SVG Orbital */}
          <svg
            viewBox="0 0 240 240"
            fill="none"
            className={`absolute ${contained ? 'w-28 h-28 top-2 left-4' : 'w-72 h-72 top-16 left-12'} animate-spin-slow`}
          >
            <ellipse cx="120" cy="120" rx="95" ry="36" transform="rotate(30 120 120)" stroke="currentColor" strokeWidth="2.2" />
            <ellipse cx="120" cy="120" rx="95" ry="36" transform="rotate(-30 120 120)" stroke="currentColor" strokeWidth="2.2" />
            <ellipse cx="120" cy="120" rx="95" ry="36" transform="rotate(90 120 120)" stroke="currentColor" strokeWidth="1.8" strokeDasharray="6 6" />
            <circle cx="120" cy="120" r="12" fill="currentColor" />
            <circle cx="202" cy="72" r="5" fill="currentColor" />
            <circle cx="38" cy="168" r="5" fill="currentColor" />
          </svg>

          {/* Sine / Electromagnetic Wave SVG */}
          <svg
            viewBox="0 0 800 180"
            fill="none"
            preserveAspectRatio="none"
            className={`absolute bottom-0 inset-x-0 w-full ${contained ? 'h-16' : 'h-44'}`}
          >
            <path
              d="M0 90 Q 50 10, 100 90 T 200 90 T 300 90 T 400 90 T 500 90 T 600 90 T 700 90 T 800 90"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <path
              d="M0 110 Q 65 40, 130 110 T 260 110 T 390 110 T 520 110 T 650 110 T 780 110"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
          </svg>

          {/* Prism & Light Refraction SVG */}
          {!contained && (
            <svg viewBox="0 0 200 160" fill="none" className="absolute bottom-24 right-14 w-56 h-44">
              <polygon points="100,20 40,135 160,135" stroke="currentColor" strokeWidth="2.2" />
              <line x1="5" y1="88" x2="68" y2="82" stroke="currentColor" strokeWidth="2.4" />
              <line x1="132" y1="82" x2="195" y2="62" stroke="currentColor" strokeWidth="1.8" />
              <line x1="132" y1="86" x2="195" y2="86" stroke="currentColor" strokeWidth="1.8" />
              <line x1="132" y1="90" x2="195" y2="112" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          )}

          {/* Floating Physics Formulas */}
          {(contained ? formulas.slice(0, 4) : formulas).map((f) => (
            <div
              key={f.text}
              dir="ltr"
              className={`absolute font-mono font-black tracking-wider animate-float-slow ${contained ? 'text-sm' : f.size}`}
              style={{
                top: f.top,
                left: f.left,
                right: f.right,
                animationDelay: f.delay,
              }}
            >
              {f.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
