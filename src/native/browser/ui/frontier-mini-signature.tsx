import React, { useMemo } from 'react';
import type { SignaturePoint } from './frontier-types.js';
import { PAD_HEIGHT, PAD_WIDTH, buildSignatureSegments } from './frontier-signature-geometry.js';
import './frontier-results.css';

/** The leaderboard thumbnail needs a heavier pen than the full pad to stay legible. */
const MINI_WIDTH_BOOST = 1.9;

export function MiniSignature({ strokes, label }: { strokes: SignaturePoint[][]; label: string }): React.JSX.Element {
  const segments = useMemo(() => strokes.flatMap((line) => buildSignatureSegments(line)), [strokes]);
  return <svg width="98" height="26" viewBox={`0 0 ${PAD_WIDTH} ${PAD_HEIGHT}`} role="img"
    aria-label={label} className="frontier-mini-signature">
    {segments.map((segment, index) => <path key={index} d={segment.d} fill="none" stroke="currentColor"
      strokeWidth={segment.width * MINI_WIDTH_BOOST}
      strokeLinecap="round" strokeLinejoin="round" />)}
  </svg>;
}
