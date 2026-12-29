import React, { useEffect, useRef, useState } from 'react';
import { FrontierHeaderMapView } from './frontier-header-map.js';
import { FrontierAnomaly } from './frontier-anomaly.js';
import { RELIC_PLACEMENTS, isFound, type FrontierStamp } from '../frontier-session.js';
import type { FrontierActiveHost } from './frontier-host.js';
import type { FrontierAnchorSide, FrontierConcealment } from '../frontier-slots.js';
import type { RelicId } from './frontier-types.js';
import { frontierRemoveNearbyAnchors } from '../../../discovery-physics.js';
import './frontier-quest.css';

function FrontierRelic<Stamp extends FrontierStamp>({ id, slotId, concealment, host }: { id: RelicId; slotId: string; concealment: FrontierConcealment; host: FrontierActiveHost<Stamp> }): React.JSX.Element {
  const reduced = host.useReducedMotion();
  const { t } = host;
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const timeout = setTimeout(() => setReady(true), 1250);
    return () => clearTimeout(timeout);
  }, [slotId]);
  const collect = async (): Promise<void> => {
    if (saving || !ready) return;
    setSaving(true);
    try {
      await host.find(id, slotId);
      host.reportSuccess(t('secret_quest.part_found', { name: t(`secret_quest.part_${id}`) }));
      const whisper = host.currentWhisper();
      if (whisper) host.reportInfo(t(`secret_quest.${whisper.key}`));
    } catch {
      host.reportError(t('secret_quest.part_failed'));
    } finally { setSaving(false); }
  };
  return <FrontierAnomaly t={t} reduced={reduced} key={slotId} part={id} concealment={concealment} busy={saving || !ready} onCollect={collect} />;
}

function FrontierHeaderMap<Stamp extends FrontierStamp>({ onSettled, host }: { onSettled: (raceId: string) => void; host: FrontierActiveHost<Stamp> }): React.JSX.Element {
  const state = host.useProgress();
  const whisper = host.useWhisper();
  return <FrontierHeaderMapView {...host.map} state={state} whisper={whisper} t={host.t}
    renderPortal={(element) => host.renderPortal(element, document.body)}
    reportError={host.reportError} onSettled={onSettled} />;
}
type Anchor = { id: RelicId; slotId: string; concealment: FrontierConcealment; x: number; y: number };
/** Hotspots sit beside the host control (never over its centre), clamped to the viewport. */
function anchorPoint(rect: DOMRect, side: FrontierAnchorSide): { x: number; y: number } {
  const clampX = (x: number): number => Math.max(28, Math.min(window.innerWidth - 28, x));
  const clampY = (y: number): number => Math.max(32, Math.min(window.innerHeight - 32, y));
  if (side === 'corner') return { x: clampX(rect.right - 6), y: clampY(rect.top + 6) };
  if (side === 'below') return { x: clampX(rect.left + rect.width / 2), y: clampY(rect.bottom + 22) };
  // A card that spans the page has no free side: the hotspot sits inside its right edge.
  if (rect.width > window.innerWidth * 0.55) { return { x: clampX(rect.right - 44), y: clampY(rect.top + rect.height / 2) }; }
  const right = rect.right + 56 < window.innerWidth;
  return { x: clampX(right ? rect.right + 30 : rect.left > 56 ? rect.left - 30 : rect.right - 30),
    y: clampY(rect.top + Math.min(rect.height / 2, 48)) };
}
function FindableRelics<Stamp extends FrontierStamp>({ host }: { host: FrontierActiveHost<Stamp> }): React.JSX.Element {
  const state = host.useProgress();
  const reveals = host.useReveals();
  const revealsRef = useRef(reveals);
  revealsRef.current = reveals;
  const { t } = host;
  const hostRef = useRef(host);
  hostRef.current = host;
  const [visibleSlots, setVisibleSlots] = useState<Array<{ slotId: string; x: number; y: number; box: DOMRect }>>([]);
  const requested = useRef(new Set<string>());
  const focusedInputSlots = useRef(new Set<string>());
  const focusRaceId = useRef<string | null>(null);
  const lastVisible = useRef('');
  const race = state.race;
  useEffect(() => {
    if (race?.status !== 'running') return;
    if (focusRaceId.current !== race.id) {
      focusRaceId.current = race.id;
      focusedInputSlots.current.clear();
    }
    requested.current.clear();
    lastVisible.current = '';
    let frame = 0;
    let nearbySlots: Array<{ slotId: string; x: number; y: number; box: DOMRect }> = [];
    const requestAt = (x: number, y: number): void => {
      // Ask the server only about the nearest candidate after a real pointer gesture.
      const candidate = nearbySlots
        .filter((slot) => !requested.current.has(slot.slotId))
        // Hovering anywhere over the host (or just beside it) wakes its hotspot up.
        .map((slot) => ({ ...slot, distance: Math.hypot(
          Math.max(slot.box.left - x, 0, x - slot.box.right), Math.max(slot.box.top - y, 0, y - slot.box.bottom)) }))
        .filter((slot) => slot.distance < 60)
        .sort((a, b) => a.distance - b.distance)[0];
      if (!candidate) { return; }
      requested.current.add(candidate.slotId);
      void hostRef.current.reveal(candidate.slotId).catch(() => { requested.current.delete(candidate.slotId); });
    };
    const onPointer = (event: PointerEvent): void => { requestAt(event.clientX, event.clientY); };
    const onFocus = (event: FocusEvent): void => {
      const target = event.target;
      if (!(target instanceof Element)) { return; }
      for (const slot of RELIC_PLACEMENTS) {
        const host = hostRef.current.resolveAnchor(slot.id);
        if (host && (host === target || host.contains(target))) {
          if (slot.id === 'search_input' || slot.id === 'order_input') {
            focusedInputSlots.current.add(slot.id);
            schedule();
            // A single focus must reveal the anomaly even without a later pointer move.
            if (race.slotIds?.includes(slot.id) && !requested.current.has(slot.id)) {
              requested.current.add(slot.id);
              void hostRef.current.reveal(slot.id).catch(() => { requested.current.delete(slot.id); });
            }
          }
          const point = nearbySlots.find((item) => item.slotId === slot.id);
          if (point) { requestAt(point.box.left + 1, point.box.top + 1); }
          break;
        }
      }
    };
    const update = (): void => {
      frame = 0;
      const matches: Array<{ slotId: string; x: number; y: number; box: DOMRect }> = [];
      const present = new Set<string>(race.slotIds ?? []);
      for (const { id, anchor } of RELIC_PLACEMENTS) {
        // The server only tells which slots hold an anomaly, never which organ lies where.
        if (!present.has(id)) continue;
        const node = hostRef.current.resolveAnchor(id);
        if (!node) continue;
        if (!hostRef.current.anchorReady(id, node)) continue;
        if (id === 'search_input' || id === 'order_input') {
          // Focus is a one-time discovery condition, not a visibility requirement.
          // Keep the anomaly accessible after blur, and after route remounts if revealed.
          if (document.activeElement === node || node.contains(document.activeElement)) {
            focusedInputSlots.current.add(id);
          }
          if (!focusedInputSlots.current.has(id) && !revealsRef.current.some((item) => item.slotId === id)) continue;
        }
        const r = node.getBoundingClientRect();
        if (r.width < 10 || r.height < 10 || r.bottom < 24 || r.top > window.innerHeight - 24) continue;
        matches.push({ slotId: id, box: r, ...anchorPoint(r, anchor) });
      }
      const foundSlots = new Set<string>(race.findings.map((finding) => finding.slotId));
      nearbySlots = matches.filter((slot) => !foundSlots.has(slot.slotId));
      const signature = JSON.stringify(nearbySlots);
      if (signature !== lastVisible.current) {
        lastVisible.current = signature;
        setVisibleSlots(nearbySlots);
      }
    };
    const schedule = (): void => { if (!frame) frame = requestAnimationFrame(update); };
    schedule();
    const stopObserving = hostRef.current.observeAnchors(schedule);
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    document.addEventListener('focusin', onFocus);
    return () => {
      stopObserving();
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('focusin', onFocus);
      if (frame) { cancelAnimationFrame(frame); }
    };
  }, [race?.id, race?.status, race?.findings.length]);
  // The developer clue names the row itself, not an invisible badge beside it.
  // Recognize a deliberate sideways pull without interfering with an ordinary GitHub link click.
  useEffect(() => {
    if (race?.status !== 'running' || !race.slotIds?.includes('developer') ||
        race.findings.some((finding) => finding.slotId === 'developer')) return;
    let element: HTMLElement | null = null;
    let previousTouchAction = '';
    let start: { pointerId: number; x: number; y: number } | null = null;
    let collecting = false;
    let disposed = false;
    const down = (event: PointerEvent): void => {
      if (event.button !== 0 || collecting) return;
      start = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const up = (event: PointerEvent): void => {
      if (!start || event.pointerId !== start.pointerId) return;
      const { x, y } = start;
      start = null;
      if (collecting || Math.abs(event.clientX - x) < 56 ||
          Math.abs(event.clientX - x) < Math.abs(event.clientY - y)) return;
      collecting = true;
      void (async () => {
        try {
          await hostRef.current.reveal('developer');
          if (disposed) return;
          // The reveal is stored before the mutation resolves; obtain its actual part
          // from the current reveal store, never infer it from the hint order.
          const discovery = hostRef.current.developerReveal();
          if (!discovery) return;
          // The server enforces a 1.2s minimum between reveal and collection.
          await new Promise<void>((resolve) => setTimeout(resolve, 1300));
          if (disposed) return;
          await hostRef.current.find(discovery.part, 'developer', race.id);
          if (!disposed) hostRef.current.reportSuccess(t('secret_quest.part_found', { name: t(`secret_quest.part_${discovery.part}`) }));
        } catch {
          if (!disposed) hostRef.current.reportError(t('secret_quest.part_failed'));
        } finally { collecting = false; }
      })();
    };
    const cancel = (): void => { start = null; };
    const attach = (): void => {
      const next = hostRef.current.resolveAnchor('developer');
      if (next === element) return;
      if (element) {
        delete element.dataset['frontierDeveloperDrag'];
        element.style.touchAction = previousTouchAction;
        element.removeEventListener('pointerdown', down);
      }
      element = next;
      start = null;
      if (element) {
        previousTouchAction = element.style.touchAction;
        element.dataset['frontierDeveloperDrag'] = 'true';
        element.style.touchAction = 'pan-y';
        element.addEventListener('pointerdown', down);
      }
    };
    attach();
    const stopObserving = hostRef.current.observeAnchors(attach);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      disposed = true;
      stopObserving();
      if (element) {
        delete element.dataset['frontierDeveloperDrag'];
        element.style.touchAction = previousTouchAction;
        element.removeEventListener('pointerdown', down);
      }
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, [race?.id, race?.status, race?.findings.length]);

  const candidateAnchors: Anchor[] = visibleSlots.flatMap(({ slotId, x, y }) => {
    if (!race?.slotIds.some(id => id === slotId)) return [];
    const reveal = reveals.find((item) => item.slotId === slotId);
    if (!reveal || isFound(state, reveal.part)) return [];
    const concealment = RELIC_PLACEMENTS.find((slot) => slot.id === slotId)?.concealment;
    return concealment ? [{ id: reveal.part, slotId, concealment, x, y }] : [];
  });
  // Never show two discoveries next to each other; the second appears once the first is collected.
  const anchors = frontierRemoveNearbyAnchors(candidateAnchors, 210);
  return <>{anchors.map(({ id, slotId, concealment, x, y }) => <div key={slotId} className="frontier-floating-anchor" style={{ left: x, top: y }}>
    <FrontierRelic host={host} id={id} slotId={slotId} concealment={concealment} />
  </div>)}</>;
}
export function FrontierActiveLayer<Stamp extends FrontierStamp>({ onSettled, host }: { onSettled: (raceId: string) => void; host: FrontierActiveHost<Stamp> }): React.JSX.Element {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const state = host.useProgress();
  const hostRef = useRef(host);
  hostRef.current = host;
  useEffect(() => {
    if (!state.signedAt) return;
    const locate = (): void => {
      const header = hostRef.current.resolveHeaderTarget();
      setTarget(previous => previous === header ? previous : header);
    };
    locate();
    return hostRef.current.observeHeaderTarget(locate);
  }, [state.signedAt]);
  if (!state.signedAt) return <></>;
  return <>
    {state.race?.status === 'running' && host.renderPortal(<FindableRelics host={host} />, document.body)}
    {target && host.renderPortal(<FrontierHeaderMap host={host} onSettled={onSettled} />, target)}
  </>;
}
