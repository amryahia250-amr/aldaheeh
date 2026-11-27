import React from 'react';

interface BarItem {
  label: string;
  value: number;
  color?: string;
}

export function SimpleBarChart({ data, unit = '' }: { data: BarItem[]; unit?: string }) {
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const palette = ['#6366f1', '#06b6d4', '#8b5cf6', '#f59e0b', '#10b981'];

  if (data.length === 0) {
    return <div className="py-10 text-center text-sm text-slate-500">لا توجد بيانات للعرض بعد</div>;
  }

  return (
    <div className="space-y-4">
      {data.map((item, idx) => {
        const pct = Math.round((item.value / maxVal) * 100);
        const color = item.color || palette[idx % palette.length];
        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{item.label}</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {item.value}
                {unit}
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700 ease-out"
                style={{ width: `${Math.max(item.value > 0 ? 6 : 0, pct)}%`, backgroundColor: color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ProgressRing({
  percent,
  size = 112,
  stroke = 10,
  label,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const clamped = Math.min(100, Math.max(0, Math.round(percent || 0)));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4f46e5" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          className="text-slate-200 dark:text-slate-800"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#ringGrad)"
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-black text-slate-900 dark:text-white">{clamped}%</span>
        {label && <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">{label}</span>}
      </div>
    </div>
  );
}

export function ScoreTrendChart({ points }: { points: { label: string; value: number }[] }) {
  if (points.length === 0) {
    return <div className="py-10 text-center text-sm text-slate-500">لم يتم تسجيل نتائج امتحانات بعد</div>;
  }

  const width = 480;
  const height = 180;
  const padX = 28;
  const padY = 20;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const coords = points.map((p, i) => {
    const x = points.length === 1 ? width / 2 : padX + (i / (points.length - 1)) * usableW;
    const y = padY + usableH - (Math.min(100, Math.max(0, p.value)) / 100) * usableH;
    return { ...p, x, y };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`
      : '';

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44">
        <defs>
          <linearGradient id="scoreArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 50, 100].map((tick) => {
          const y = padY + usableH - (tick / 100) * usableH;
          return (
            <g key={tick}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="4 4" />
              <text x={8} y={y + 4} className="fill-slate-400 text-[10px]">
                {tick}%
              </text>
            </g>
          );
        })}
        {areaPath && <path d={areaPath} fill="url(#scoreArea)" />}
        {coords.length > 1 && (
          <path d={linePath} fill="none" stroke="#6366f1" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {coords.map((c, i) => (
          <g key={i}>
            <circle cx={c.x} cy={c.y} r="5" className="fill-cyan-400 stroke-indigo-600" strokeWidth="2.5" />
            <title>{`${c.label}: ${c.value}%`}</title>
          </g>
        ))}
      </svg>
    </div>
  );
}
