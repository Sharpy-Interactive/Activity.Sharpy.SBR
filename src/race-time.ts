/** mm:ss.cc by default, mm:ss when `centis` is false. */
export const formatFrontierDuration = (ms: number, centis = true): string => {
  const safe = Math.max(0, Math.floor(ms));
  const total = Math.floor(safe / 1_000);
  const base = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  return centis ? `${base}.${String(Math.floor((safe % 1_000) / 10)).padStart(2, '0')}` : base;
};
