/** mm:ss.cc by default, mm:ss when `centis` is false. */
export const formatFrontierDuration = (ms: number, centis = true): string => {
  const safe = Math.max(0, Math.floor(ms));
  const total = Math.floor(safe / 1_000);
  const base = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  return centis ? `${base}.${String(Math.floor((safe % 1_000) / 10)).padStart(2, '0')}` : base;
};

/** `mm:ss` countdown/elapsed clock. Rounds up so the last second reads 00:01, not 00:00. */
export function formatClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

