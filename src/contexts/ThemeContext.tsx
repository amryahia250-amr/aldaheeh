import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../lib/api';

type Theme = 'dark' | 'light';

export interface PlatformBranding {
  platform_name: string;
  platform_subtitle: string;
  logo_url: string;
  primary_color: string;
  accent_color: string;
  bg_color_start: string;
  bg_color_mid: string;
  bg_color_end: string;
  bg_symbols_enabled: boolean;
  bg_symbols_opacity: number;
}

const DEFAULT_BRANDING: PlatformBranding = {
  platform_name: 'الدحيح',
  platform_subtitle: 'منصة الدحيح التعليمية – الفيزياء للثانوية العامة',
  logo_url: '',
  primary_color: '#4f46e5',
  accent_color: '#06b6d4',
  bg_color_start: '#0f172a',
  bg_color_mid: '#1e1b4b',
  bg_color_end: '#083344',
  bg_symbols_enabled: true,
  bg_symbols_opacity: 16,
};

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  branding: PlatformBranding;
  refreshBranding: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  toggleTheme: () => {},
  branding: DEFAULT_BRANDING,
  refreshBranding: async () => {},
});

function applyBrandColors(primary: string, accent: string) {
  const root = document.documentElement;
  root.style.setProperty('--brand-primary', primary || '#4f46e5');
  root.style.setProperty('--brand-accent', accent || '#06b6d4');
  root.style.setProperty('--color-indigo-600', primary || '#4f46e5');
  root.style.setProperty('--color-indigo-500', primary || '#6366f1');
  root.style.setProperty('--color-cyan-500', accent || '#06b6d4');
  root.style.setProperty('--color-cyan-400', accent || '#22d3ee');
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('edahih_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  const [branding, setBranding] = useState<PlatformBranding>(DEFAULT_BRANDING);

  const refreshBranding = useCallback(async () => {
    try {
      const res = await apiRequest<{ settings?: any }>('/api/public', { auth: false });
      const s = res?.settings;
      if (s) {
        const next: PlatformBranding = {
          platform_name: s.platform_name || 'الدحيح',
          platform_subtitle: s.platform_subtitle || DEFAULT_BRANDING.platform_subtitle,
          logo_url: s.logo_url || '',
          primary_color: s.primary_color || '#4f46e5',
          accent_color: s.accent_color || '#06b6d4',
          bg_color_start: s.bg_color_start || '#0f172a',
          bg_color_mid: s.bg_color_mid || '#1e1b4b',
          bg_color_end: s.bg_color_end || '#083344',
          bg_symbols_enabled: s.bg_symbols_enabled !== false,
          bg_symbols_opacity: s.bg_symbols_opacity ?? 16,
        };
        setBranding(next);
        applyBrandColors(next.primary_color, next.accent_color);
      }
    } catch {
      // keep defaults on transient error
    }
  }, []);

  useEffect(() => {
    refreshBranding();
  }, [refreshBranding]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('edahih_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, branding, refreshBranding }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
