import React from 'react';
import './secret-backdrop.css';

/** Deterministic speckles so the starfield is stable between renders. */
const SPECKLES = Array.from({ length: 70 }, (_, i) => {
  const r = (n: number): number => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  const hues = ['#ffffff', '#ffd76a', '#ff6b9a', '#7fd8ff', '#b08cff', '#7dffb2'];
  return { x: r(1) * 100, y: r(2) * 100, s: 1 + r(3) * 2.5, c: hues[i % hues.length] ?? '#fff', d: r(4) * 1.5 };
});

export function SecretBackdrop({ shownAt, image, reduced }: {
  shownAt: number;
  image: string;
  reduced: boolean;
}): React.JSX.Element {
  return (
    <div key={shownAt} className="secret-backdrop" data-reduced={reduced ? 'true' : undefined} aria-hidden="true">
      {image ? (
        <div className="secret-backdrop__image" style={{ backgroundImage: `url("${image}")` }} />
      ) : (
        <svg className="secret-backdrop__stars" viewBox="0 0 100 100" preserveAspectRatio="none">
          {SPECKLES.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={p.s / 10} fill={p.c} style={{ animationDelay: `${p.d}s` }} />
          ))}
        </svg>
      )}
      <div className="secret-backdrop__rift" />
      <svg className="secret-backdrop__ribbon" viewBox="0 0 400 60" preserveAspectRatio="none">
        <defs>
          <pattern id="secret-stripes" width="24" height="60" patternUnits="userSpaceOnUse">
            <rect width="12" height="60" fill="#9b2335" />
            <rect x="12" width="12" height="60" fill="#f4ead5" />
          </pattern>
        </defs>
        <path className="secret-backdrop__wave" d="M0 20 Q50 0 100 20 T200 20 T300 20 T400 20 V44 Q350 64 300 44 T200 44 T100 44 T0 44 Z" fill="url(#secret-stripes)" />
      </svg>
    </div>
  );
}
