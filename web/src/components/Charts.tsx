import { useId } from 'react';

export function ProbabilityBar({
  leftLabel,
  rightLabel,
  leftPct,
  leftColor = '#55d6ff',
  rightColor = '#ff7676',
  height = 10,
  showCenter = true,
}: {
  leftLabel?: string;
  rightLabel?: string;
  leftPct: number;
  leftColor?: string;
  rightColor?: string;
  height?: number;
  showCenter?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, leftPct * 100));
  return (
    <div className="prob-bar-wrap">
      {(leftLabel || rightLabel) && (
        <div className="prob-bar-labels">
          <span>{leftLabel}</span>
          <span>{rightLabel}</span>
        </div>
      )}
      <div className="prob-bar" style={{ height }}>
        <div className="prob-bar-left" style={{ width: `${pct}%`, background: leftColor }} />
        <div className="prob-bar-right" style={{ width: `${100 - pct}%`, background: rightColor }} />
        {showCenter && <span className="prob-center-tick" />}
      </div>
    </div>
  );
}

export interface RadarAxis {
  label: string;
  a: number;
  b: number;
  max: number;
}

export function RadarChart({
  axes,
  aLabel,
  bLabel,
  aColor = '#55d6ff',
  bColor = '#ffc266',
}: {
  axes: RadarAxis[];
  aLabel: string;
  bLabel: string;
  aColor?: string;
  bColor?: string;
}) {
  const id = useId().replace(/:/g, '');
  const cx = 190;
  const cy = 168;
  const r = 112;
  const n = axes.length;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const point = (i: number, value: number, max: number) => {
    const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
    // keep a small visible floor so zero values stay near the center
    const rr = r * (0.08 + 0.92 * ratio);
    return [cx + Math.cos(angle(i)) * rr, cy + Math.sin(angle(i)) * rr] as const;
  };
  const poly = (key: 'a' | 'b') =>
    axes.map((ax, i) => point(i, ax[key], ax.max).join(',')).join(' ');
  const rings = [0.25, 0.5, 0.75, 1];
  return (
    <svg viewBox="0 0 380 336" className="radar-svg" role="img" aria-label={`${aLabel} vs ${bLabel} macro radar`}>
      <defs>
        <radialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#16384a" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#0b141c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r={r + 12} fill={`url(#${id}-glow)`} />
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={axes.map((_, i) => {
            const rr = r * ring;
            return [cx + Math.cos(angle(i)) * rr, cy + Math.sin(angle(i)) * rr].join(',');
          }).join(' ')}
          fill="none"
          stroke="rgba(148,190,214,.17)"
          strokeDasharray={ring === 1 ? undefined : '3 5'}
        />
      ))}
      {axes.map((ax, i) => {
        const [x, y] = [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r];
        const [lx, ly] = [cx + Math.cos(angle(i)) * (r + 24), cy + Math.sin(angle(i)) * (r + 24)];
        const anchor = Math.abs(Math.cos(angle(i))) < 0.2 ? 'middle' : Math.cos(angle(i)) > 0 ? 'start' : 'end';
        return (
          <g key={ax.label}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(148,190,214,.16)" />
            <text x={lx} y={ly + 4} textAnchor={anchor} className="radar-label">
              {ax.label}
            </text>
          </g>
        );
      })}
      <polygon points={poly('a')} fill={aColor} fillOpacity="0.17" stroke={aColor} strokeWidth="2" />
      <polygon points={poly('b')} fill={bColor} fillOpacity="0.12" stroke={bColor} strokeWidth="2" strokeDasharray="5 4" />
      {axes.map((ax, i) => {
        const [xa, ya] = point(i, ax.a, ax.max);
        const [xb, yb] = point(i, ax.b, ax.max);
        return (
          <g key={`${ax.label}-dots`}>
            <circle cx={xa} cy={ya} r="3.2" fill={aColor} stroke="#071016" strokeWidth="1.5" />
            <circle cx={xb} cy={yb} r="3.0" fill={bColor} stroke="#071016" strokeWidth="1.5" />
          </g>
        );
      })}
      <g transform="translate(190, 320)" className="radar-legend">
        <line x1="-116" y1="-4" x2="-96" y2="-4" stroke={aColor} strokeWidth="2.5" />
        <text x="-90" y="0" className="radar-legend-text">{aLabel}</text>
        <line x1="16" y1="-4" x2="36" y2="-4" stroke={bColor} strokeWidth="2.5" strokeDasharray="4 3" />
        <text x="42" y="0" className="radar-legend-text">{bLabel}</text>
      </g>
    </svg>
  );
}

export function CalibrationChart({
  bins,
}: {
  bins: { label: string; n: number; pred: number; actual: number }[];
}) {
  const w = 430;
  const h = 190;
  const padL = 42;
  const padR = 14;
  const padT = 14;
  const padB = 38;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const y = (v: number) => padT + plotH * (1 - v);
  const bw = bins.length ? (plotW / bins.length) * 0.62 : 0;
  const step = bins.length ? plotW / bins.length : 0;
  const line = bins.map((b, i) => `${padL + step * (i + 0.5)},${y(b.pred)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="calib-svg" role="img" aria-label="Calibration: predicted vs actual win probability">
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line x1={padL} x2={w - padR} y1={y(v)} y2={y(v)} stroke="rgba(148,190,214,.15)" />
          <text x={padL - 8} y={y(v) + 4} textAnchor="end" className="chart-tick">
            {Math.round(v * 100)}%
          </text>
        </g>
      ))}
      {bins.map((b, i) => {
        const x = padL + step * i + (step - bw) / 2;
        return (
          <g key={b.label}>
            <rect x={x} y={y(b.pred)} width={bw} height={Math.max(0, y(0) - y(b.pred))} fill="rgba(85,214,255,.22)" stroke="#55d6ff" strokeOpacity="0.55" />
            <rect x={x + bw * 0.14} y={y(b.actual)} width={bw * 0.72} height={Math.max(0, y(0) - y(b.actual))} fill="rgba(255,194,102,.35)" stroke="#ffc266" strokeOpacity="0.8" />
            <text x={padL + step * (i + 0.5)} y={h - padB + 16} textAnchor="middle" className="chart-tick">
              {b.label}
            </text>
            <text x={padL + step * (i + 0.5)} y={h - padB + 29} textAnchor="middle" className="chart-tick chart-tick-dim">
              n={b.n}
            </text>
          </g>
        );
      })}
      <polyline points={line} fill="none" stroke="#e7f4fa" strokeWidth="1.4" strokeDasharray="4 4" opacity="0.7" />
      <g transform={`translate(${padL + 10}, ${padT + 4})`} className="chart-legend">
        <rect x="0" y="-8" width="10" height="10" fill="rgba(85,214,255,.25)" stroke="#55d6ff" />
        <text x="15" y="1" className="chart-tick">Predicted</text>
        <rect x="80" y="-8" width="10" height="10" fill="rgba(255,194,102,.35)" stroke="#ffc266" />
        <text x="95" y="1" className="chart-tick">Actual</text>
      </g>
    </svg>
  );
}

export function HBar({
  value,
  max = 1,
  color = '#55d6ff',
  height = 6,
}: {
  value: number;
  max?: number;
  color?: string;
  height?: number;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <span className="hbar" style={{ height }}>
      <span className="hbar-fill" style={{ width: `${pct}%`, background: color }} />
    </span>
  );
}
