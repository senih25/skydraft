import type { Side } from '../types';

function hashHue(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) h = (h * 31 + input.charCodeAt(i)) % 360;
  return h;
}

export function TeamMark({
  name,
  abbr,
  size = 34,
  side,
}: {
  name: string;
  abbr: string;
  size?: number;
  side?: Side;
}) {
  const hue = side === 'blue' ? 204 : side === 'red' ? 356 : hashHue(name) * 0.35 + 195;
  const sat = side === 'blue' ? 78 : side === 'red' ? 68 : 42;
  return (
    <span
      className="team-mark"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.31)),
        background: `linear-gradient(145deg, hsl(${hue} ${sat}% 28%), hsl(${hue} ${sat}% 15%))`,
        borderColor: `hsl(${hue} ${sat}% 52% / 0.55)`,
        color: `hsl(${hue} ${sat}% 86%)`,
      }}
      aria-hidden="true"
    >
      {abbr.slice(0, 4)}
    </span>
  );
}

export function ChampMark({
  name,
  size = 38,
  muted = false,
}: {
  name: string;
  size?: number;
  muted?: boolean;
}) {
  const hue = (hashHue(name) * 7) % 360;
  const initials = name
    .split(/[\s'-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
  return (
    <span
      className={`champ-mark${muted ? ' is-muted' : ''}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.34),
        background: muted
          ? 'linear-gradient(145deg, #162530, #0d1821)'
          : `linear-gradient(145deg, hsl(${hue} 46% 30%), hsl(${(hue + 38) % 360} 48% 16%))`,
        borderColor: muted ? 'rgba(145,175,195,.18)' : `hsl(${hue} 52% 62% / 0.38)`,
        color: muted ? '#718998' : '#eef7fb',
      }}
      aria-hidden="true"
    >
      {initials || name.slice(0, 1)}
    </span>
  );
}

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="brand-mark">
      <rect x="1" y="1" width="38" height="38" rx="9" fill="#0c1a24" stroke="#2b4558" />
      <path d="M10 11h13l7 7v11H17l-7-7z" fill="#112838" stroke="#58d3ff" strokeWidth="1.6" />
      <path d="M10 18h14M17 11v11" stroke="#17384d" strokeWidth="1.2" />
      <path d="M20 25.5 28 17" stroke="#ffc266" strokeWidth="2" strokeLinecap="round" />
      <circle cx="20" cy="25.5" r="1.8" fill="#58d3ff" />
    </svg>
  );
}

export function FormPills({ form }: { form: boolean[] }) {
  return (
    <span className="form-pills" aria-label={`Last ${form.length} series`}>
      {form.map((won, i) => (
        <span key={i} className={`form-pill ${won ? 'is-win' : 'is-loss'}`} title={won ? 'Series win' : 'Series loss'}>
          {won ? 'W' : 'L'}
        </span>
      ))}
    </span>
  );
}
