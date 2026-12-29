import type React from 'react';
import { useEffect, useRef } from 'react';

export const MAGNET_RADIUS_PX = 180;
export const MAGNET_CATCH_PX = 24;
/** The relic ignores a pointer that merely rests where the concealment was opened. */
const ARM_DELAY_MS = 600;

interface MagnetOptions {
  enabled: boolean;
  onCatch: () => void;
}

/**
 * Spring pull towards the cursor. Inside 180px the relic accelerates towards the pointer
 * with inertia (velocity + damping, integrated in requestAnimationFrame); closer than 24px
 * it is swallowed and `onCatch` fires once. Offsets are written as CSS variables, never
 * through React state, so the animation costs no renders.
 */
export function useCorpseMagnet(ref: React.RefObject<HTMLElement | null>, { enabled, onCatch }: MagnetOptions): void {
  const catchRef = useRef(onCatch);
  catchRef.current = onCatch;
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const cursor = { x: Number.NaN, y: Number.NaN };
    const offset = { x: 0, y: 0 };
    const velocity = { x: 0, y: 0 };
    let frame = 0;
    let last = performance.now();
    let caught = false;
    const armedAt = last + ARM_DELAY_MS;
    let moved = false;
    const onMove = (event: PointerEvent): void => {
      cursor.x = event.clientX; cursor.y = event.clientY;
      if (performance.now() >= armedAt) moved = true;
    };
    const step = (time: number): void => {
      const dt = Math.min(0.04, (time - last) / 1000);
      last = time;
      const box = el.getBoundingClientRect();
      // Home position = where the relic sits without any pull applied.
      const homeX = box.left + box.width / 2 - offset.x;
      const homeY = box.top + box.height / 2 - offset.y;
      let targetX = 0;
      let targetY = 0;
      if (!Number.isNaN(cursor.x)) {
        const distance = Math.hypot(cursor.x - (homeX + offset.x), cursor.y - (homeY + offset.y));
        if (distance < MAGNET_RADIUS_PX) {
          targetX = cursor.x - homeX;
          targetY = cursor.y - homeY;
          if (!caught && moved && distance < MAGNET_CATCH_PX) {
            caught = true;
            catchRef.current();
          }
        }
      }
      const stiffness = 140;
      const damping = 15;
      velocity.x += ((targetX - offset.x) * stiffness - velocity.x * damping) * dt;
      velocity.y += ((targetY - offset.y) * stiffness - velocity.y * damping) * dt;
      offset.x += velocity.x * dt;
      offset.y += velocity.y * dt;
      el.style.setProperty('--pull-x', `${offset.x.toFixed(2)}px`);
      el.style.setProperty('--pull-y', `${offset.y.toFixed(2)}px`);
      frame = requestAnimationFrame(step);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    frame = requestAnimationFrame(step);
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
      el.style.removeProperty('--pull-x');
      el.style.removeProperty('--pull-y');
    };
  }, [ref, enabled]);
}
