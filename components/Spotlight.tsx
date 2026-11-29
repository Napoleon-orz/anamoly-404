'use client';

import { useEffect, useRef, useState } from 'react';

const FOLLOW = 0.18; // 0..1 how quickly the light catches up with the cursor
const SHRINK_MS = 180_000; // the lit circle slowly closes in over three minutes
const SHRINK_TO = 0.6; // ...down to 60% of its starting size

function baseRadius(): number {
  return Math.min(288, Math.max(160, window.innerWidth * 0.28));
}

/**
 * A cursor-following "light" over the 404 page. Everything under the cursor stays clear,
 * the rest of the room dims (but stays readable). On touch it follows your finger, and for
 * keyboard users it follows focus. Position is only ever used on-device to move this overlay.
 */
export default function Spotlight() {
  const veilRef = useRef<HTMLDivElement | null>(null);
  const [enabled, setEnabled] = useState<boolean>(true);
  const [active, setActive] = useState<boolean>(false);

  useEffect(() => {
    if (!enabled) return;
    const veil = veilRef.current;
    if (!veil) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const current = { x: target.x, y: target.y };
    let seen = false;
    const startedAt = performance.now();

    const aim = (x: number, y: number) => {
      target.x = x;
      target.y = y;
      if (!seen) {
        seen = true;
        current.x = x;
        current.y = y;
      }
      setActive(true);
    };

    const onPointer = (e: PointerEvent) => aim(e.clientX, e.clientY);

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el || typeof el.matches !== 'function' || !el.matches(':focus-visible')) return;
      const rect = el.getBoundingClientRect();
      aim(rect.left + rect.width / 2, rect.top + rect.height / 2);
    };

    const onLeave = () => setActive(false);

    let rafId = 0;
    const draw = (now: number) => {
      if (!document.hidden) {
        if (motionQuery.matches) {
          current.x = target.x;
          current.y = target.y;
        } else {
          current.x += (target.x - current.x) * FOLLOW;
          current.y += (target.y - current.y) * FOLLOW;
        }
        const progress = motionQuery.matches ? 0 : Math.min(1, (now - startedAt) / SHRINK_MS);
        const radius = baseRadius() * (1 - (1 - SHRINK_TO) * progress);
        veil.style.setProperty('--sx', `${current.x.toFixed(1)}px`);
        veil.style.setProperty('--sy', `${current.y.toFixed(1)}px`);
        veil.style.setProperty('--sr', `${radius.toFixed(1)}px`);
      }
      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);

    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    window.addEventListener('focusin', onFocusIn);
    document.documentElement.addEventListener('mouseleave', onLeave);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('focusin', onFocusIn);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      setActive(false);
    };
  }, [enabled]);

  return (
    <>
      <div
        ref={veilRef}
        className="spotlight"
        data-active={enabled && active ? 'true' : 'false'}
        aria-hidden="true"
      />
      <button
        type="button"
        className="station-btn spotlight-toggle"
        onClick={() => setEnabled((v) => !v)}
      >
        Spotlight: {enabled ? 'on' : 'off'}
      </button>
    </>
  );
}
