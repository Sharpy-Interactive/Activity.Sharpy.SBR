import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AUDIO_FADE_MS,
  INTRO_DURATION,
  TITLE_LINES,
  buildTimeline,
  nextCinematicState,
  phaseAt,
  shouldPlayCinematic,
  wordsShown,
  type CinematicPhase,
  type CinematicSource,
  type CinematicState,
} from './cinematic-timeline.js';
import type { FrontierTranslate } from './frontier-types.js';
import './frontier-cinematic.css';

const CARD_MS = 1600;
const FADE_MS = 500;
const MAX_INTRO_WALL_MS = 12_000;

/** «ゴ» glyphs: asymmetric left/right placement, rotation -15..+12deg, 2.2–4.5rem. */
const MENACING = [
  { x: 4, y: 14, r: -15, s: 4.5 }, { x: 11, y: 38, r: 8, s: 2.6 }, { x: 3, y: 62, r: -6, s: 3.4 }, { x: 13, y: 80, r: 12, s: 2.2 },
  { x: 88, y: 10, r: 10, s: 2.8 }, { x: 80, y: 30, r: -12, s: 4.1 }, { x: 90, y: 55, r: 4, s: 3.0 }, { x: 83, y: 76, r: -9, s: 3.8 },
];
/** Equal-distance Love Train shafts. One appears every 100px, left to right. */
export const LOVE_TRAIN_BEAM_SPACING_PX = 100;
export function loveTrainBeamPositions(viewportWidth: number): number[] {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) return [];
  return Array.from(
    { length: Math.max(1, Math.ceil(viewportWidth / LOVE_TRAIN_BEAM_SPACING_PX)) },
    (_, i) => Math.min(viewportWidth / 2, LOVE_TRAIN_BEAM_SPACING_PX / 2) + i * LOVE_TRAIN_BEAM_SPACING_PX,
  ).filter((x) => x < viewportWidth);
}
const ANIME_STREAKS = Array.from({ length: 18 }, (_, i) => ({
  angle: `${i * 20}deg`,
  delay: `${(i % 5) * -0.07}s`,
}));

interface Particle { x: number; y: number; vy: number; vx: number; r: number; c: string }

function makeParticles(n: number, w: number, h: number): Particle[] {
  return Array.from({ length: n }, (_, i) => ({
    x: Math.random() * w,
    y: h * (0.4 + Math.random() * 0.8),
    vy: -(40 + Math.random() * 120),
    vx: (Math.random() - 0.5) * 20,
    r: 0.8 + Math.random() * 2,
    c: i % 3 === 0 ? '#FF77A9' : '#F3C663',
  }));
}

/** Canvas: rotating, pulsing 集中線 in the burst; rising gold/pink particles afterwards. */
function drawFrame(c: CanvasRenderingContext2D, w: number, h: number, phase: CinematicPhase, level: number, parts: Particle[], dt: number): void {
  c.clearRect(0, 0, w, h);
  if (phase === 'burst' || phase === 'wipe') return;
  if (phase === 'end') return;
  const boost = 1 + level * 1.5;
  for (const p of parts) {
    p.x += p.vx * dt;
    p.y += p.vy * dt * boost;
    if (p.y < -6) { p.y = h + 6; p.x = Math.random() * w; }
    c.globalAlpha = 0.7;
    c.fillStyle = p.c;
    c.beginPath();
    c.arc(p.x, p.y, p.r * 2, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
}

/** Restarts a CSS keyframe class on an element (one reflow per hit). */
function retrigger(el: Element | null, cls: string): void {
  if (!(el instanceof HTMLElement)) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

/** Fades the clip out over AUDIO_FADE_MS, then pauses it. */
function fadeOut(audio: HTMLAudioElement | null): void {
  if (!audio || audio.paused) return;
  const from = audio.volume;
  const started = performance.now();
  const step = (): void => {
    const k = Math.min(1, (performance.now() - started) / AUDIO_FADE_MS);
    audio.volume = Math.max(0, from * (1 - k));
    if (k < 1) window.setTimeout(step, 30);
    else audio.pause();
  };
  step();
}

/**
 * Full-screen Frontier D4C intro (6.478 s), scheduled against
 * audio.currentTime in rAF. The theme is revealed during the exit so
 * the UI slides out of the gold rifts already themed; skip/reduced motion supported.
 */
export interface FrontierCinematicBindings {
  t: FrontierTranslate;
  reduced: boolean;
  setFrontier: (enabled: boolean) => void;
  setGlassmorphism: (enabled: boolean) => void;
  /** The host owns the event source; no global platform event is built into the activity. */
  subscribeActivation: (listener: (source: CinematicSource) => void) => () => void;
  ensureFonts: () => void;
  getWallpaper: () => string;
  getVolume: () => number;
  /** Optional, existing authorized host media; null means silent timeline. */
  createAudio: () => HTMLAudioElement | null;
}

export function FrontierCinematic(bindings: FrontierCinematicBindings): React.JSX.Element | null {
  const { t, reduced } = bindings;
  const bindingsRef = useRef(bindings);
  bindingsRef.current = bindings;
  const volume = useCallback((): number => Math.min(1, Math.max(0, bindingsRef.current.getVolume())), []);
  const createAudio = useCallback(() => bindingsRef.current.createAudio(), []);
  const [state, setState] = useState<CinematicState>('idle');
  const [leaving, setLeaving] = useState(false);
  const [wallpaper, setWallpaper] = useState('');
  const [viewportWidth, setViewportWidth] = useState(() => typeof window !== 'undefined' ? window.innerWidth : 1920);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const revealedRef = useRef(false);
  const finishingRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);

  // Theme setters may change identity on every provider render; keep them in a ref so
  // revealing the theme mid-intro never restarts the running effects.
  const reveal = useCallback((): void => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    bindingsRef.current.setGlassmorphism(true);
    bindingsRef.current.setFrontier(true);
  }, []);

  const clearFinishTimer = useCallback((): void => {
    if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    finishTimerRef.current = null;
  }, []);

  const finish = useCallback((): void => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    reveal();
    const audio = audioRef.current;
    audioRef.current = null;
    fadeOut(audio);
    // The transparent fade must never obstruct clicks, scrolling or focus.
    setLeaving(true);
    clearFinishTimer();
    finishTimerRef.current = window.setTimeout(() => {
      finishTimerRef.current = null;
      setLeaving(false);
      setState('done'); // Unmount the fullscreen dialog, not merely hide it.
    }, FADE_MS);
  }, [reveal, clearFinishTimer]);

  const skip = useCallback((): void => {
    clearFinishTimer();
    finishingRef.current = true;
    const audio = audioRef.current;
    audioRef.current = null;
    audio?.pause();
    reveal();
    setLeaving(false);
    setState('done');
  }, [reveal, clearFinishTimer]);

  const cinematicActive=state!=='idle'&&state!=='done';
  useEffect(() => {
    if(!cinematicActive)return;
    const syncWidth = (): void => setViewportWidth(window.innerWidth);
    syncWidth();
    window.addEventListener('resize', syncWidth, { passive: true });
    return () => window.removeEventListener('resize', syncWidth);
  }, [cinematicActive]);

  useEffect(() => () => {
    clearFinishTimer();
    audioRef.current?.pause();
    audioRef.current = null;
  }, [clearFinishTimer]);

  useEffect(() => {
    const on = (source: CinematicSource): void => {
      if (!shouldPlayCinematic(true, source)) {
        bindingsRef.current.setFrontier(true);
        return;
      }
      clearFinishTimer();
      finishingRef.current = false;
      revealedRef.current = false;
      setLeaving(false);
      bindingsRef.current.ensureFonts();
      setWallpaper(bindingsRef.current.getWallpaper());
      setState((s) => nextCinematicState(s, 'start', reduced));
    };
    return bindingsRef.current.subscribeActivation(on);
  }, [reduced, clearFinishTimer]);

  useEffect(() => {
    if (state === 'idle' || state === 'done') return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') skip();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [state, skip]);

  // Reduced motion: static title card, then crossfade (the clip plays at the user's volume).
  useEffect(() => {
    if (state !== 'card') return;
    const v = volume();
    if (v > 0) {
      try {
        const a = createAudio();
        if (a) {
          a.volume = v;
          audioRef.current = a;
          void a.play().catch(() => undefined);
        }
      } catch {
        /* no audio */
      }
    }
    const id = window.setTimeout(finish, CARD_MS);
    return () => window.clearTimeout(id);
  }, [state, finish, volume, createAudio]);

  // Full intro: audio + analyser + rAF loop (transform/opacity/clip-path + canvas only).
  useEffect(() => {
    if (state !== 'playing') return;
    let raf = 0;
    let stopped = false;
    let audioCtx: AudioContext | null = null;
    const v = volume();
    let audio: HTMLAudioElement | null = null;
    try {
      audio = audioRef.current ?? createAudio();
      if (audio) audio.volume = v;
    } catch {
      audio = null;
    }
    audioRef.current = audio;
    if (audio && v > 0 && !analyserRef.current && typeof AudioContext !== 'undefined') {
      try {
        audioCtx = new AudioContext();
        const an = audioCtx.createAnalyser();
        an.fftSize = 256;
        audioCtx.createMediaElementSource(audio).connect(an).connect(audioCtx.destination);
        analyserRef.current = an;
      } catch {
        analyserRef.current = null;
      }
    }
    const startedAt = performance.now();
    // A media element can end at 6.46s instead of the nominal 6.478s;
    // without an ended handler the RAF clock never reaches INTRO_DURATION.
    const onEnded = (): void => finish();
    const onAudioError = (): void => finish();
    audio?.addEventListener('ended', onEnded);
    audio?.addEventListener('error', onAudioError);
    const watchdog = window.setTimeout(finish, MAX_INTRO_WALL_MS);
    if (audio && v > 0) {
      void audio.play().catch(() => {
        if (!stopped) setState((s) => nextCinematicState(s, 'blocked'));
      });
    }
    const canvas = canvasRef.current;
    const ctx2d = canvas?.getContext?.('2d') ?? null;
    const resize = (): void => {
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
    };
    resize();
    window.addEventListener('resize', resize);
    const parts = makeParticles(window.innerWidth < 600 ? 70 : 140, canvas?.width ?? 800, canvas?.height ?? 600);
    const bins = new Uint8Array(128);
    const tl = buildTimeline();
    let lastPhase = '';
    let shown = 0;
    let prev = performance.now();
    const root = rootRef.current;
    if (root) root.dataset['phase'] = 'burst';

    const tick = (now: number): void => {
      if (stopped || finishingRef.current) return;
      // Never advance the visuals during audio buffering or a paused clip.
      // Silent activation has no audio clock, so use elapsed wall time there.
      const time = audio && v > 0
        ? audio.currentTime
        : (now - startedAt) / 1000;
      const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
      prev = now;
      let level = 0.35;
      const an = analyserRef.current;
      if (an) {
        an.getByteFrequencyData(bins);
        let s = 0;
        for (let i = 0; i < 32; i++) s += bins[i] ?? 0;
        level = s / (32 * 255);
      }
      const phase = phaseAt(tl, time);
      if (root) {
        if (phase !== lastPhase) {
          root.dataset['phase'] = phase;
          if (phase === 'exit') {
            reveal();
          }
          lastPhase = phase;
        }
        root.style.setProperty('--cine-level', level.toFixed(3));
        const n = wordsShown(tl, time);
        if (shown > n) {
          for (let i = n; i < shown; i++) root.querySelector(`[data-word="${i}"]`)?.removeAttribute('data-on');
        }
        for (let i = shown; i < n; i++) {
          root.querySelector(`[data-word="${i}"]`)?.setAttribute('data-on', 'true');
          retrigger(root.querySelector('.d4c-title'), 'is-hit');
          retrigger(root.querySelector('.d4c-goldflash'), 'is-hit');
          if (i === 4) retrigger(root.querySelector('.d4c-shockwave'), 'is-hit');
        }
        shown = n;
      }
      if (ctx2d && canvas) drawFrame(ctx2d, canvas.width, canvas.height, phase, level, parts, dt);
      if (time >= INTRO_DURATION) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(watchdog);
      audio?.removeEventListener('ended', onEnded);
      audio?.removeEventListener('error', onAudioError);
      window.removeEventListener('resize', resize);
      if (audioCtx) {
        analyserRef.current = null;
        void audioCtx.close().catch(() => undefined);
      }
    };
  }, [state, finish, reveal, volume, createAudio]);

  if (state === 'idle' || state === 'done') return null;
  const wallStyle = (wallpaper ? { '--cine-wall': wallpaper } : {}) as React.CSSProperties;
  let wordIndex = 0;

  return (
    <div
      ref={rootRef}
      className="frontier-cine"
      data-state={state}
      data-leaving={leaving ? 'true' : undefined}
      style={wallStyle}
      role="dialog"
      aria-modal="true"
      aria-label={t('secret_quest.theme_title')}
    >
      <div className="d4c-wall" aria-hidden="true" />
      <div className="d4c-burst" aria-hidden="true" />
      <div className="d4c-anime-wipe" aria-hidden="true">
        {ANIME_STREAKS.map((streak, index) => (
          <span key={index} style={{ ['--streak-angle' as string]: streak.angle, animationDelay: streak.delay }} />
        ))}
      </div>
      <canvas ref={canvasRef} className="d4c-canvas" aria-hidden="true" />
      <div className="d4c-sfx" aria-hidden="true"><span>ドオオオン</span></div>

      <div className="d4c-threads" aria-hidden="true">
        {loveTrainBeamPositions(viewportWidth).map((x, i) => (
          <span key={i} style={{ left: `${x}px`, animationDelay: `${i * 0.085}s` }} />
        ))}
      </div>
      <div className="d4c-menacing" aria-hidden="true">
        {MENACING.map((g, i) => (
          <span key={i} style={{ left: `${g.x}%`, top: `${g.y}%`, fontSize: `${g.s}rem`, ['--r' as string]: `${g.r}deg`, animationDelay: `${(i % 4) * 0.05}s` }}>ゴ</span>
        ))}
      </div>
      <div className="d4c-title" aria-hidden="true">
        {TITLE_LINES.map((line, li) => (
          <div key={li} className="d4c-line">
            {line.map((w) => {
              const idx = wordIndex++;
              return <span key={w} className="d4c-word" data-word={idx}>{w}</span>;
            })}
          </div>
        ))}
        <span className="d4c-shockwave" />
      </div>
      <div className="d4c-goldflash" aria-hidden="true" />
      <div className="d4c-rifts" aria-hidden="true"><span /><span /><span /></div>
      <div className="d4c-card" aria-hidden="true">DIRTY DEEDS DONE DIRT CHEAP</div>
      {state === 'prompt' ? (
        <button
          type="button"
          className="d4c-brass d4c-play"
          onClick={() => {
            const a = audioRef.current;
            if (a) void a.play().then(() => setState((s) => nextCinematicState(s, 'resume'))).catch(() => undefined);
          }}
        >
          {t('secret_quest.cinematic_play')}
        </button>
      ) : null}
      <button type="button" className="d4c-brass d4c-skip" onClick={skip}>
        {t('secret_quest.cinematic_skip')}
      </button>
    </div>
  );
}
