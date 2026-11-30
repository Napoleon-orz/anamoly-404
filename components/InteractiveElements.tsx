// components/InteractiveElements.tsx
'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useRequestedPath } from '@/lib/useRequestedPath';
import { useWatcherAudio } from '@/lib/useSoundEngine';
import {
  buildMessage,
  encodeMessage,
  hashString,
  pathToFrequency,
  pathToKey,
  resolveWithNoise,
  secretForFrequency,
  signalStrength,
} from '@/lib/numbersStation';

const GARBLE_GLYPHS = ['#', '%', '▒', '/', '\\', '?', '_', '+'] as const;
const GHOST_WORDS = ['BEHIND', 'LISTEN', 'STILL HERE', 'WE SEE', 'CLOSER', 'STAY'] as const;
const GHOST_PERIOD = 7; // one ghost word every 7 ticks (~10 s), shown for one tick (~1.5 s)
const GHOST_TICK_MS = 1500;
const STUCK_HELP_MS = 15000;
const SCALE_TICKS = Array.from({ length: 21 }, (_, idx) => 30 + idx);
const REVEAL_STEPS = 18; // 18 * 50 ms = 900 ms left-to-right settle
const VISITS_STORAGE_KEY = 'station404:visits';
// Typing these three digits anywhere on the page jumps the dial to a hidden channel.
const CODE_FREQUENCIES: Record<string, number> = { '404': 40.4, '333': 33.3, '444': 44.4 };

// ─── Watcher configuration ────────────────────────────────────────────────────

/** Possible spawn zones – expressed as CSS position values. All near edges. */
const SPAWN_ZONES = [
  // top edge band
  { top: '2%',  left: '5%'  },
  { top: '3%',  left: '25%' },
  { top: '1%',  right: '8%' },
  { top: '4%',  right: '22%'},
  // bottom edge band
  { bottom: '3%', left: '7%'  },
  { bottom: '2%', left: '30%' },
  { bottom: '4%', right: '6%' },
  { bottom: '3%', right: '28%'},
  // left edge band
  { top: '25%', left: '1%' },
  { top: '55%', left: '2%' },
  { top: '75%', left: '1%' },
  // right edge band
  { top: '20%', right: '1%' },
  { top: '45%', right: '2%' },
  { top: '70%', right: '1%' },
] as const;

type SpawnZone = typeof SPAWN_ZONES[number];

/** Returns a random zone, trying not to repeat the previous one. */
function pickZone(exclude?: number): number {
  let idx = Math.floor(Math.random() * SPAWN_ZONES.length);
  if (idx === exclude && SPAWN_ZONES.length > 1) {
    idx = (idx + 1 + Math.floor(Math.random() * (SPAWN_ZONES.length - 1))) % SPAWN_ZONES.length;
  }
  return idx;
}

// Distortion variant seeds – give each watcher a different look
type DistortVariant = 0 | 1 | 2 | 3;

interface WatcherState {
  id: number;
  zoneIdx: number;
  variant: DistortVariant;
  phase:
    | 'materialising'   // fading in
    | 'watching'        // fully visible, may orient toward cursor
    | 'frozen'          // cursor nearby – unnaturally still before vanish
    | 'eyes-linger'     // body has faded, only eyes remain
    | 'gone';           // fully invisible, pending cleanup
  /** normalised [−1, 1] look direction toward cursor */
  lookX: number;
  lookY: number;
  /** target direction – we lerp toward it slowly */
  targetLookX: number;
  targetLookY: number;
  /** last time the watcher spontaneously twitched */
  lastTwitch: number;
  opacity: number;
  eyeOpacity: number;
  /** slight pixel offsets for creep movement */
  driftX: number;
  driftY: number;
  /** true while spontaneous vanish countdown is active */
  vanishSoon: boolean;
}

let _watcherIdCounter = 100;
function nextWatcherId() { return ++_watcherIdCounter; }

// ─── Distorted humanoid SVG shapes ───────────────────────────────────────────

/**
 * Renders a watcher as a thin, irregular, almost-human silhouette.
 * Four variants share the same limb/head language but differ in
 * proportions, lean, and the number of broken-finger extensions.
 *
 * Everything is intentionally slightly off-axis.
 */
function WatcherSilhouette({
  variant,
  lookX,
  lookY,
  bodyOpacity,
  eyeOpacity,
  frozen,
}: {
  variant: DistortVariant;
  lookX: number;
  lookY: number;
  bodyOpacity: number;
  eyeOpacity: number;
  frozen: boolean;
}) {
  // Eye offset: pupils shift up to ±1.4 px based on cursor direction
  const ex = (lookX * 1.4).toFixed(2);
  const ey = (lookY * 1.4).toFixed(2);

  // Shared eye glow radius – subtly varies per variant
  const eyeR = [0.9, 0.8, 1.0, 0.85][variant];

  return (
    <svg
      className={`watcher-svg watcher-svg--v${variant}${frozen ? ' watcher-svg--frozen' : ''}`}
      viewBox="0 0 32 72"
      fill="none"
      aria-hidden="true"
    >
      {/* ── Variant 0: tall, slightly forward-leaning, one raised arm ── */}
      {variant === 0 && (
        <>
          {/* head – small, slightly oval, tilted */}
          <ellipse cx="16.5" cy="8" rx="4.2" ry="5" fill="var(--w-body)" stroke="var(--w-edge)" strokeWidth="0.7" transform="rotate(-4 16.5 8)" />
          {/* neck */}
          <line x1="16" y1="13" x2="15.5" y2="17" stroke="var(--w-edge)" strokeWidth="1.1" />
          {/* torso – thin, narrowing, slightly bent */}
          <path d="M12 17 C11 24 10.5 32 11 42 L20 42 C20.5 32 20 24 19 17 Z"
            fill="var(--w-body)" stroke="var(--w-edge)" strokeWidth="0.6" />
          {/* left arm – hanging low, broken elbow */}
          <path d="M12 22 L6 30 L4 38" stroke="var(--w-edge)" strokeWidth="0.8" strokeLinecap="round" />
          {/* right arm – raised, crooked at wrist */}
          <path d="M19 21 L25 15 L28 11 L27 8" stroke="var(--w-edge)" strokeWidth="0.8" strokeLinecap="round" />
          {/* finger extensions – right hand */}
          <path d="M27 8 L30 5 M27 8 L29 7 M27 8 L28 10" stroke="var(--w-edge)" strokeWidth="0.5" strokeLinecap="round" />
          {/* legs – uneven, one slightly shorter */}
          <path d="M14 42 L13 58 L11 70" stroke="var(--w-edge)" strokeWidth="1.0" strokeLinecap="round" />
          <path d="M18 42 L19 56 L21 68" stroke="var(--w-edge)" strokeWidth="0.9" strokeLinecap="round" />
        </>
      )}

      {/* ── Variant 1: crouched, wide stance, head sunk into shoulders ── */}
      {variant === 1 && (
        <>
          {/* head – low, flattened */}
          <ellipse cx="16" cy="14" rx="5.5" ry="4" fill="var(--w-body)" stroke="var(--w-edge)" strokeWidth="0.7" />
          {/* no visible neck */}
          {/* torso – hunched, wide at top */}
          <path d="M9 18 C8 26 9 35 11 44 L21 44 C23 35 24 26 23 18 Z"
            fill="var(--w-body)" stroke="var(--w-edge)" strokeWidth="0.6" />
          {/* left arm – low, dragging */}
          <path d="M10 22 L3 32 L2 44" stroke="var(--w-edge)" strokeWidth="0.9" strokeLinecap="round" />
          {/* finger extensions – left hand */}
          <path d="M2 44 L0 46 M2 44 L1 47 M2 44 L3 46" stroke="var(--w-edge)" strokeWidth="0.4" strokeLinecap="round" />
          {/* right arm – same, mirrored */}
          <path d="M22 22 L29 32 L30 44" stroke="var(--w-edge)" strokeWidth="0.9" strokeLinecap="round" />
          <path d="M30 44 L32 46 M30 44 L31 47 M30 44 L29 46" stroke="var(--w-edge)" strokeWidth="0.4" strokeLinecap="round" />
          {/* legs – wide apart, bent knees */}
          <path d="M13 44 L10 56 L9 68" stroke="var(--w-edge)" strokeWidth="1.0" strokeLinecap="round" />
          <path d="M19 44 L22 56 L23 68" stroke="var(--w-edge)" strokeWidth="1.0" strokeLinecap="round" />
        </>
      )}

      {/* ── Variant 2: extremely thin, one arm missing, tilted head ── */}
      {variant === 2 && (
        <>
          {/* head – tilted hard right */}
          <ellipse cx="17" cy="7" rx="3.5" ry="4.5" fill="var(--w-body)" stroke="var(--w-edge)" strokeWidth="0.7" transform="rotate(14 17 7)" />
          {/* neck – elongated */}
          <line x1="16.5" y1="11" x2="16" y2="18" stroke="var(--w-edge)" strokeWidth="0.9" />
          {/* torso – razor thin */}
          <path d="M14 18 C13.5 28 13 38 13.5 50 L18.5 50 C19 38 18.5 28 18 18 Z"
            fill="var(--w-body)" stroke="var(--w-edge)" strokeWidth="0.5" />
          {/* only right arm present, hyper-extended */}
          <path d="M18 25 L26 18 L31 13 L32 8" stroke="var(--w-edge)" strokeWidth="0.8" strokeLinecap="round" />
          <path d="M32 8 L31 4 M32 8 L31 10 M32 8 L30 7" stroke="var(--w-edge)" strokeWidth="0.4" strokeLinecap="round" />
          {/* left arm stump */}
          <path d="M14 25 L10 28" stroke="var(--w-edge)" strokeWidth="0.7" strokeLinecap="round" />
          {/* legs */}
          <path d="M15 50 L14 62 L12 72" stroke="var(--w-edge)" strokeWidth="0.9" strokeLinecap="round" />
          <path d="M17 50 L18 63 L19 72" stroke="var(--w-edge)" strokeWidth="0.8" strokeLinecap="round" />
        </>
      )}

      {/* ── Variant 3: wide, slightly backwards-leaning, long arms hanging ── */}
      {variant === 3 && (
        <>
          {/* head – round-ish, backward lean */}
          <ellipse cx="15.5" cy="9" rx="4.8" ry="5.2" fill="var(--w-body)" stroke="var(--w-edge)" strokeWidth="0.7" transform="rotate(6 15.5 9)" />
          {/* neck */}
          <line x1="16" y1="14" x2="16.5" y2="19" stroke="var(--w-edge)" strokeWidth="1.0" />
          {/* torso */}
          <path d="M12 19 C11 27 11.5 36 12 46 L21 46 C21.5 36 22 27 21 19 Z"
            fill="var(--w-body)" stroke="var(--w-edge)" strokeWidth="0.6" />
          {/* left arm – hanging near knee */}
          <path d="M12 23 L5 33 L4 50" stroke="var(--w-edge)" strokeWidth="0.9" strokeLinecap="round" />
          <path d="M4 50 L2 53 M4 50 L3 54 M4 50 L5 53" stroke="var(--w-edge)" strokeWidth="0.4" strokeLinecap="round" />
          {/* right arm – matching */}
          <path d="M21 23 L28 33 L29 50" stroke="var(--w-edge)" strokeWidth="0.9" strokeLinecap="round" />
          <path d="M29 50 L31 53 M29 50 L30 54 M29 50 L28 53" stroke="var(--w-edge)" strokeWidth="0.4" strokeLinecap="round" />
          {/* legs */}
          <path d="M14 46 L13 60 L12 72" stroke="var(--w-edge)" strokeWidth="1.0" strokeLinecap="round" />
          <path d="M19 46 L20 60 L21 70" stroke="var(--w-edge)" strokeWidth="0.95" strokeLinecap="round" />
        </>
      )}

      {/* ── Eyes: always rendered on top, opacity controlled separately ── */}
      <g
        className="watcher-eyes"
        style={{ opacity: eyeOpacity, transition: frozen ? 'none' : 'opacity 1.8s ease' }}
      >
        {/* left eye */}
        <circle
          cx={variant === 1 ? 12.5 : variant === 3 ? 12.8 : 13.5}
          cy={variant === 1 ? 13   : variant === 3 ? 8.2  : variant === 2 ? 7.5 : 7.8}
          r={eyeR}
          fill="var(--w-eye)"
          style={{ transform: `translate(${ex}px, ${ey}px)` }}
        />
        {/* right eye */}
        <circle
          cx={variant === 1 ? 19.5 : variant === 3 ? 19.2 : 19.5}
          cy={variant === 1 ? 13   : variant === 3 ? 8.4  : variant === 2 ? 7   : 7.5}
          r={eyeR}
          fill="var(--w-eye)"
          style={{ transform: `translate(${ex}px, ${ey}px)` }}
        />
      </g>
    </svg>
  );
}

/**
 * A single rendered watcher. All behaviour state is owned by the parent;
 * this component only takes care of CSS transitions and class names.
 */
function LiveWatcher({ w, zoneStyle }: { w: WatcherState; zoneStyle: CSSProperties }) {
  const cls = [
    'watcher-entity',
    `watcher-entity--v${w.variant}`,
    `watcher-entity--${w.phase}`,
  ].join(' ');

  return (
    <span
      className={cls}
      style={{
        ...zoneStyle,
        opacity: w.opacity,
        '--w-drift-x': `${w.driftX.toFixed(1)}px`,
        '--w-drift-y': `${w.driftY.toFixed(1)}px`,
      } as CSSProperties}
      aria-hidden="true"
    >
      <WatcherSilhouette
        variant={w.variant}
        lookX={w.lookX}
        lookY={w.lookY}
        bodyOpacity={1}       // already controlled by parent span opacity
        eyeOpacity={w.eyeOpacity}
        frozen={w.phase === 'frozen'}
      />
    </span>
  );
}

function garbleLine(text: string, seed: number, ghost?: string): string {
  const chars: string[] = text
    .split('')
    .map((ch, i) =>
      ch === ' ' ? ' ' : (GARBLE_GLYPHS[hashString(`${seed}:w:${i}`) % GARBLE_GLYPHS.length] ?? '#'),
    );
  if (ghost && ghost.length <= text.length) {
    const start = hashString(`${seed}:o`) % (text.length - ghost.length + 1);
    for (let i = 0; i < ghost.length; i += 1) {
      chars[start + i] = ghost[i] ?? ' ';
    }
  }
  return chars.join('');
}

function staggerLine(text: string, seed: number, progress: number): string {
  if (progress >= 1) return text;
  const cutoff = Math.floor(text.length * progress);
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? ' ';
    if (ch === ' ' || i < cutoff) {
      out += ch;
    } else {
      const idx = hashString(`${seed}:s:${i}`) % GARBLE_GLYPHS.length;
      out += GARBLE_GLYPHS[idx] ?? '#';
    }
  }
  return out;
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function InteractiveElements() {
  const pathname = useRequestedPath();
  const targetFreq = useMemo(() => pathToFrequency(pathname), [pathname]);
  const trueKey = useMemo(() => pathToKey(pathname), [pathname]);
  const initialFreq = targetFreq < 40 ? 45.2 : 34.8;

  const [freq, setFreq] = useState<number>(initialFreq);
  const [guessKey, setGuessKey] = useState<number>(1);
  const [visit, setVisit] = useState<number>(1);
  const [hour, setHour] = useState<number | null>(null);
  const [isSkipped, setIsSkipped] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);
  const [revealStep, setRevealStep] = useState<number>(REVEAL_STEPS);
  const [ghostTick, setGhostTick] = useState<number>(0);
  const [isStuck, setIsStuck] = useState<boolean>(false);
  const [returnedFromBlur, setReturnedFromBlur] = useState<boolean>(false);
  const [operatorNote, setOperatorNote] = useState<string>('');
  const [navGuidePos, setNavGuidePos] = useState<{ x: number; y: number } | null>(null);
  const [announcement, setAnnouncement] = useState<string>('');

  // ── Watcher state ──────────────────────────────────────────────────────────
  const [watchers, setWatchers] = useState<WatcherState[]>([]);

  // ── Sound engine — wired to watcher phases, starts on first user gesture ──
  useWatcherAudio(watchers, reducedMotion);

  const cursorRef = useRef<{ x: number; y: number }>({ x: -9999, y: -9999 });
  const idleRef = useRef<boolean>(false);
  const idleSinceRef = useRef<number>(0);
  const watcherRafRef = useRef<number>(0);
  const lastSpawnRef = useRef<number>(0);
  const lastZoneRef = useRef<number>(-1);
  const longDwellRef = useRef<number>(0); // seconds spent on page, for the "long dwell" watcher

  const stationRef = useRef<HTMLElement | null>(null);
  const scaleRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const echoRef = useRef<HTMLSpanElement | null>(null);
  const draggingRef = useRef<boolean>(false);
  const codeBufferRef = useRef<string>('');
  const prevStrengthRef = useRef<number>(0);
  const stuckTimerRef = useRef<number | null>(null);
  const noteTimerRef = useRef<number | null>(null);
  const prevStateRef = useRef({ locked: false, clear: false, secret: false, stuck: false });

  const strength = signalStrength(freq, targetFreq);
  const isSignalStrong = strength >= 0.85;
  const isSignalLocked = strength >= 1;
  const isAt404 = Math.round(freq * 10) === 404;
  const secretText = secretForFrequency(freq);
  const hasSecret = secretText !== null;
  const isUnlocked = isSignalLocked && guessKey === trueKey;
  const isRevealed = isUnlocked || isSkipped;
  const signalLabel = isSignalLocked ? 'clear' : isSignalStrong ? 'strong signal' : 'weak signal';

  const message = useMemo(() => buildMessage(pathname, visit, hour), [pathname, visit, hour]);
  const encodedLines = useMemo(
    () => message.lines.map((line) => encodeMessage(line, trueKey)),
    [message.lines, trueKey],
  );
  const keyHintGroup = encodedLines[0]?.[0] ?? '01';
  const cipherGroups = useMemo(
    () => encodedLines.flatMap((groups) => groups.slice(1)),
    [encodedLines],
  );

  const ghostActive =
    !reducedMotion && !isRevealed && !isSignalStrong && ghostTick % GHOST_PERIOD === GHOST_PERIOD - 1;
  const ghostLineIdx = hashString(`gl:${ghostTick}`) % message.lines.length;
  const ghostWord = GHOST_WORDS[hashString(`gw:${ghostTick}`) % GHOST_WORDS.length] ?? 'STAY';

  const flashNote = (text: string) => {
    setOperatorNote(text);
    if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    noteTimerRef.current = window.setTimeout(() => setOperatorNote(''), 5500);
  };

  // ── Standard setup effects (unchanged from original) ──────────────────────

  useEffect(() => {
    setMounted(true);
    setHour(new Date().getHours());
    try {
      const raw = window.localStorage.getItem(VISITS_STORAGE_KEY);
      const parsed = raw ? Number.parseInt(raw, 10) : 0;
      const nextVisit = Number.isFinite(parsed) && parsed > 0 ? parsed + 1 : 1;
      window.localStorage.setItem(VISITS_STORAGE_KEY, String(nextVisit));
      setVisit(nextVisit);
    } catch {
      setVisit(1);
    }
    return () => {
      if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setFreq(initialFreq);
    setGuessKey(1);
    setIsSkipped(false);
    setIsStuck(false);
  }, [initialFreq]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotion(mq.matches);
    syncMotion();
    mq.addEventListener('change', syncMotion);
    return () => mq.removeEventListener('change', syncMotion);
  }, []);

  useEffect(() => {
    if (!mounted || isRevealed) {
      setIsStuck(false);
      return;
    }
    const armTimer = () => {
      if (stuckTimerRef.current !== null) window.clearTimeout(stuckTimerRef.current);
      setIsStuck(false);
      stuckTimerRef.current = window.setTimeout(() => setIsStuck(true), STUCK_HELP_MS);
    };
    armTimer();
    const onActivity = () => armTimer();
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity);
    return () => {
      if (stuckTimerRef.current !== null) window.clearTimeout(stuckTimerRef.current);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [mounted, isRevealed]);

  useEffect(() => {
    if (!isStuck || isRevealed) {
      setNavGuidePos(null);
      return;
    }
    const updatePosition = () => {
      const anchor =
        document.querySelector('.nav-home') ??
        stationRef.current?.querySelector('.station-btn--primary');
      if (!anchor) { setNavGuidePos(null); return; }
      const rect = anchor.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) { setNavGuidePos(null); return; }
      const x = Math.min(Math.max(8, rect.right + 10), window.innerWidth - 118);
      const y = Math.min(Math.max(8, rect.top + rect.height / 2 - 12), window.innerHeight - 34);
      setNavGuidePos({ x, y });
    };
    updatePosition();
    window.addEventListener('scroll', updatePosition, { passive: true });
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isStuck, isRevealed]);

  useEffect(() => {
    let leftTab = false;
    const onVisibility = () => {
      if (document.hidden) { leftTab = true; }
      else if (leftTab && !isRevealed) {
        leftTab = false;
        setReturnedFromBlur(true);
        flashNote('You left the receiver unattended.');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isRevealed]);

  useEffect(() => {
    const prev = prevStrengthRef.current;
    if (prev >= 0.85 && strength < 0.65 && !isRevealed) flashNote('you just passed it.');
    prevStrengthRef.current = strength;
  }, [strength, isRevealed]);

  useEffect(() => {
    if (!isAt404) return;
    const timer = window.setTimeout(() => { flashNote('why are you still listening to 40.4?'); }, 6000);
    return () => window.clearTimeout(timer);
  }, [isAt404]);

  useEffect(() => {
    if (reducedMotion || isRevealed) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setGhostTick((t) => t + 1);
    }, GHOST_TICK_MS);
    return () => window.clearInterval(timer);
  }, [reducedMotion, isRevealed]);

  useEffect(() => {
    if (reducedMotion) {
      scaleRef.current?.style.setProperty('--drift-mhz', '0');
      return;
    }
    let rafId = 0;
    const tick = (now: number) => {
      if (!draggingRef.current && !document.hidden) {
        const drift = 0.05 * Math.sin((2 * Math.PI * now) / 12000);
        scaleRef.current?.style.setProperty('--drift-mhz', drift.toFixed(4));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const img = ctx.createImageData(canvas.width, canvas.height);
    let seed = hashString(pathname) || 1;
    const drawFrame = () => {
      const data = img.data;
      for (let i = 0; i < data.length; i += 4) {
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
        const lum = (seed >>> 0) & 255;
        data[i] = lum; data[i + 1] = lum; data[i + 2] = lum; data[i + 3] = 45;
      }
      ctx.putImageData(img, 0, 0);
    };
    drawFrame();
    if (reducedMotion) return;
    let rafId = 0, lastDraw = 0;
    const loop = (now: number) => {
      if (!document.hidden && now - lastDraw >= 83) { lastDraw = now; drawFrame(); }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [pathname, reducedMotion]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (!/^[0-9]$/.test(e.key)) { codeBufferRef.current = ''; return; }
      codeBufferRef.current = `${codeBufferRef.current}${e.key}`.slice(-3);
      const jump = CODE_FREQUENCIES[codeBufferRef.current];
      if (jump !== undefined) { codeBufferRef.current = ''; setFreq(jump); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!isRevealed) { setRevealStep(0); return; }
    if (reducedMotion) { setRevealStep(REVEAL_STEPS); return; }
    const timer = window.setInterval(() => {
      setRevealStep((prev) => {
        if (prev >= REVEAL_STEPS) { window.clearInterval(timer); return REVEAL_STEPS; }
        return prev + 1;
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [isRevealed, reducedMotion]);

  useEffect(() => {
    const prev = prevStateRef.current;
    if (isUnlocked && !prev.clear) setAnnouncement('Signal clear. A way home has appeared. It was waiting.');
    else if (isSignalLocked && !prev.locked && !isUnlocked) setAnnouncement('Signal locked. Something noticed.');
    else if (hasSecret && !prev.secret) setAnnouncement('A hidden transmission is playing on this frequency.');
    else if (isStuck && !prev.stuck) setAnnouncement('A small watcher points toward the tuning dial and the way home.');
    prevStateRef.current = { locked: isSignalLocked, clear: isUnlocked, secret: hasSecret, stuck: isStuck };
  }, [isSignalLocked, isUnlocked, hasSecret, isStuck]);

  // ── Cursor echo (lagging dot) + idle detection ────────────────────────────
  useEffect(() => {
    if (!mounted || reducedMotion) return;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    if (!finePointer) return;

    let echoX = window.innerWidth / 2;
    let echoY = window.innerHeight / 2;
    let lastMove = performance.now();
    let rafId = 0;

    const IDLE_THRESHOLD = 2500; // ms without movement → idle

    const onPointerMove = (e: PointerEvent) => {
      cursorRef.current = { x: e.clientX, y: e.clientY };
      lastMove = performance.now();
      if (idleRef.current) {
        idleRef.current = false;
      }
    };

    const tick = (now: number) => {
      const idleMs = now - lastMove;
      idleRef.current = idleMs > IDLE_THRESHOLD;
      if (idleRef.current && idleSinceRef.current === 0) {
        idleSinceRef.current = now;
      } else if (!idleRef.current) {
        idleSinceRef.current = 0;
      }

      if (!document.hidden && echoRef.current) {
        const ease = idleMs > 2800 ? 0.03 : 0.1;
        echoX += (cursorRef.current.x - echoX) * ease;
        echoY += (cursorRef.current.y - echoY) * ease;
        echoRef.current.style.transform = `translate3d(${echoX.toFixed(1)}px, ${echoY.toFixed(1)}px, 0)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.cancelAnimationFrame(rafId);
    };
  }, [mounted, reducedMotion]);

  // ── Long-dwell watcher (watches while user stays a long time) ─────────────
  useEffect(() => {
    if (!mounted || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) longDwellRef.current += 1;
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mounted, reducedMotion]);

  // ── Watcher lifecycle engine ───────────────────────────────────────────────
  useEffect(() => {
    if (!mounted || reducedMotion) return;

    // Helper: build a fresh watcher at a given zone
    const spawnWatcher = (zoneIdx?: number): WatcherState => {
      const zi = zoneIdx ?? pickZone(lastZoneRef.current);
      lastZoneRef.current = zi;
      lastSpawnRef.current = performance.now();
      return {
        id: nextWatcherId(),
        zoneIdx: zi,
        variant: Math.floor(Math.random() * 4) as DistortVariant,
        phase: 'materialising',
        lookX: 0,
        lookY: 0,
        targetLookX: 0,
        targetLookY: 0,
        lastTwitch: performance.now(),
        opacity: 0,
        eyeOpacity: 0,
        driftX: 0,
        driftY: 0,
        vanishSoon: false,
      };
    };

    // Spawn first watcher after 2–4 s delay
    const firstSpawnDelay = 2000 + Math.random() * 2000;
    const firstTimer = window.setTimeout(() => {
      setWatchers([spawnWatcher()]);
    }, firstSpawnDelay);

    // ── RAF loop: update all watchers every frame ──
    const PROXIMITY_FROZEN  = 110; // px – cursor is "close", freeze the watcher
    const PROXIMITY_NEAR    = 180; // px – cursor is "near", begin retreating
    const LOOK_SPEED_ACTIVE = 0.04; // lerp factor when cursor is moving
    const LOOK_SPEED_IDLE   = 0.008; // much slower look-rotation when idle
    const DRIFT_SPEED       = 0.003; // slow organic drift amount
    // Phase durations (ms)
    const MATERIALISE_MS    = 3200;
    const EYES_LINGER_MS    = 1600;

    let lastNow = performance.now();

    const raf = (now: number) => {
      const dt = now - lastNow;
      lastNow = now;
      if (document.hidden) { watcherRafRef.current = window.requestAnimationFrame(raf); return; }

      const cx = cursorRef.current.x;
      const cy = cursorRef.current.y;
      const isIdle = idleRef.current;

      setWatchers((prev) => {
        // ── Decide whether to spawn ──
        const liveCount = prev.filter((w) => w.phase !== 'gone').length;
        const timeSinceSpawn = now - lastSpawnRef.current;
        const shouldSpawn =
          liveCount === 0 && timeSinceSpawn > 8000 ||      // natural respawn after gap
          liveCount === 1 && timeSinceSpawn > 25000 && Math.random() < 0.002 * dt / 16; // rare 2nd watcher

        const extra = shouldSpawn ? [spawnWatcher()] : [];

        const next = prev.map((w): WatcherState => {
          if (w.phase === 'gone') return w;

          // Get watcher's approximate screen position from zone
          const zone = SPAWN_ZONES[w.zoneIdx] as SpawnZone;
          // Estimate centre coords from zone percentages
          const wx = 'right' in zone
            ? window.innerWidth - window.innerWidth * (parseFloat(String(zone.right)) / 100) - 16
            : window.innerWidth * (parseFloat(String(zone.left ?? '5')) / 100) + 16;
          const wy = 'bottom' in zone
            ? window.innerHeight - window.innerHeight * (parseFloat(String(zone.bottom)) / 100) - 36
            : window.innerHeight * (parseFloat(String(zone.top ?? '5')) / 100) + 36;

          const dist = Math.hypot(cx - wx, cy - wy);

          // ── Compute target look direction toward cursor ──
          const rawLX = Math.max(-1, Math.min(1, (cx - wx) / 160));
          const rawLY = Math.max(-1, Math.min(1, (cy - wy) / 200));

          // ── State machine ──
          // Annotate explicitly: the early `return w` for 'gone' above narrows
          // w.phase, which would otherwise stop us assigning 'gone' below.
          let phase: WatcherState['phase'] = w.phase;
          let { opacity, eyeOpacity, lookX, lookY, targetLookX, targetLookY,
                lastTwitch, driftX, driftY, vanishSoon } = w;

          const lookSpeed = isIdle ? LOOK_SPEED_IDLE : LOOK_SPEED_ACTIVE;

          // Update target look – but when idle, only drift randomly (not toward cursor)
          if (!isIdle) {
            targetLookX = rawLX;
            targetLookY = rawLY;
          } else {
            // Idle: very slow random wander
            if (now - lastTwitch > 4000 + Math.random() * 6000) {
              targetLookX = (Math.random() - 0.5) * 0.6;
              targetLookY = (Math.random() - 0.5) * 0.4;
              lastTwitch = now;
            }
          }

          // Lerp current look toward target
          lookX += (targetLookX - lookX) * lookSpeed;
          lookY += (targetLookY - lookY) * lookSpeed;

          // Slow organic drift
          driftX += Math.sin(now * DRIFT_SPEED + w.id) * 0.08;
          driftY += Math.cos(now * DRIFT_SPEED * 0.7 + w.id * 2) * 0.06;
          driftX *= 0.98; // decay
          driftY *= 0.98;

          if (phase === 'materialising') {
            opacity = Math.min(0.82, opacity + (dt / MATERIALISE_MS));
            eyeOpacity = Math.min(1, opacity * 1.4); // eyes glow in slightly ahead of body
            if (opacity >= 0.82) {
              phase = 'watching';
            }
          }

          if (phase === 'watching') {
            // Proximity check → freeze
            if (dist < PROXIMITY_FROZEN) {
              phase = 'frozen';
            }
            // Spontaneous vanish
            if (!vanishSoon && now - lastSpawnRef.current > 15000 && Math.random() < 0.0003 * dt) {
              vanishSoon = true;
            }
            if (vanishSoon) {
              // Fade body, keep eyes
              opacity = Math.max(0, opacity - (dt / 2200));
              if (opacity <= 0) {
                phase = 'eyes-linger';
                opacity = 0;
              }
            }
          }

          if (phase === 'frozen') {
            // Eyes stay at 100%, body holds opacity – cursor moved away?
            if (dist >= PROXIMITY_NEAR) {
              // Resume watching
              phase = 'watching';
            } else if (dist < PROXIMITY_FROZEN) {
              // Begin dissolving
              opacity = Math.max(0, opacity - (dt / 900));
              if (opacity <= 0.15) {
                phase = 'eyes-linger';
                opacity = 0;
              }
            }
          }

          if (phase === 'eyes-linger') {
            eyeOpacity = Math.max(0, eyeOpacity - (dt / EYES_LINGER_MS));
            if (eyeOpacity <= 0) {
              phase = 'gone';
            }
          }

          return { ...w, phase, opacity, eyeOpacity, lookX, lookY,
                   targetLookX, targetLookY, lastTwitch, driftX, driftY, vanishSoon };
        });

        // Remove 'gone' entries after a tick to avoid stale state
        const cleaned = next.filter((w) => w.phase !== 'gone');

        return [...cleaned, ...extra];
      });

      watcherRafRef.current = window.requestAnimationFrame(raf);
    };

    watcherRafRef.current = window.requestAnimationFrame(raf);

    return () => {
      window.clearTimeout(firstTimer);
      window.cancelAnimationFrame(watcherRafRef.current);
    };
  }, [mounted, reducedMotion]);

  const handleReset = () => {
    setFreq(initialFreq);
    setGuessKey(1);
    setIsSkipped(false);
    setIsStuck(false);
    setOperatorNote('');
    setRevealStep(0);
  };

  const freqPct = ((freq - 30) / 20) * 100;
  const effectiveGuess = isSignalLocked
    ? guessKey
    : guessKey === trueKey ? (trueKey % 25) + 1 : guessKey;
  const revealProgress = revealStep / REVEAL_STEPS;

  const dialHelperText = !isSignalStrong
    ? freq > targetFreq ? '← lower' : 'higher →'
    : guessKey > trueKey ? '← lower key' : 'higher key →';

  return (
    <section ref={stationRef} className="station" aria-labelledby="station-title">

      {/* ── Upgraded viewport-level watchers ── */}
      {mounted && !reducedMotion && (
        <div className="watchers-layer" aria-hidden="true">
          {watchers.map((w) => {
            const zone = SPAWN_ZONES[w.zoneIdx] as SpawnZone;
            // Build position style from zone object
            const zoneStyle: CSSProperties = {};
            if ('top' in zone)    zoneStyle.top    = zone.top;
            if ('bottom' in zone) zoneStyle.bottom = zone.bottom;
            if ('left' in zone)   zoneStyle.left   = zone.left;
            if ('right' in zone)  zoneStyle.right  = zone.right;
            return (
              <LiveWatcher key={w.id} w={w} zoneStyle={zoneStyle} />
            );
          })}
        </div>
      )}

      {/* Subtle lagging cursor afterimage */}
      {mounted && !reducedMotion && <span ref={echoRef} className="cursor-echo" aria-hidden="true" />}

      {/* Fixed navigation helper when stuck for 15 seconds */}
      {mounted && isStuck && !isRevealed && navGuidePos && (
        <div
          className="watcher-nav-guide"
          style={{ left: `${navGuidePos.x}px`, top: `${navGuidePos.y}px` }}
          aria-hidden="true"
        >
          {/* Legacy inline guide watcher – kept as small arrow indicator */}
          <span className="watcher watcher--guide" aria-hidden="true">
            <svg className="watcher-svg" width="20" height="22" viewBox="0 0 20 22" fill="none">
              <path d="M7 6L5 2M13 6L15 2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M4 21C4 14 5 7 10 7C15 7 16 14 16 21Z" fill="var(--cabinet)" stroke="currentColor" strokeWidth="1.2" />
              <g className="watcher-eyes">
                <circle cx="8" cy="12" r="1.2" className="watcher-eye" />
                <circle cx="12" cy="12" r="1.2" className="watcher-eye" />
              </g>
              <path d="M5 15L1 15M2.5 13.5L1 15L2.5 16.5" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            <span className="watcher-whisper">this way out</span>
          </span>
        </div>
      )}

      <div className="station-controls">
        <h2 id="station-title" className="station-plate">
          STATION 404 · DEAD AIR
        </h2>
        <p className="station-intro">
          There is nothing at this address. Something is reading it aloud anyway.
        </p>

        <div className="station-readout" aria-hidden="true">
          {freq.toFixed(1)} MHz
        </div>

        <div
          className="station-meter"
          role="meter"
          aria-label="Signal strength"
          aria-valuemin={0}
          aria-valuemax={1}
          aria-valuenow={Number(strength.toFixed(2))}
          aria-valuetext={signalLabel}
        >
          <div className="station-meter-fill" style={{ width: `${Math.round(strength * 100)}%` }} />
        </div>

        <div
          ref={scaleRef}
          className="station-scale-wrap"
          style={{ '--freq-pct': freqPct.toFixed(3) } as CSSProperties}
        >
          <div className="station-label-row">
            <label htmlFor="freq-dial" className="station-label">Tuning frequency</label>
            {mounted && isStuck && !isRevealed && !isSignalStrong && (
              <span className="watcher watcher--inline" aria-hidden="true">
                <svg className="watcher-svg" width="20" height="22" viewBox="0 0 20 22" fill="none">
                  <path d="M7 6L5 2M13 6L15 2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                  <path d="M4 21C4 14 5 7 10 7C15 7 16 14 16 21Z" fill="var(--cabinet)" stroke="currentColor" strokeWidth="1.2" />
                  <g className="watcher-eyes">
                    <circle cx="8" cy="12" r="1.2" className="watcher-eye" />
                    <circle cx="12" cy="12" r="1.2" className="watcher-eye" />
                  </g>
                  {freq > targetFreq
                    ? <path d="M5 15L1 15M2.5 13.5L1 15L2.5 16.5" stroke="currentColor" strokeWidth="1.2" />
                    : <path d="M15 15L19 15M17.5 13.5L19 15L17.5 16.5" stroke="currentColor" strokeWidth="1.2" />}
                </svg>
                <span className="watcher-whisper">{dialHelperText}</span>
              </span>
            )}
          </div>
          <div className="station-scale" aria-hidden="true">
            <div className="station-ticks">
              {SCALE_TICKS.map((mhz) => <span key={mhz} className="station-tick" />)}
            </div>
            <span className={isAt404 ? 'station-worn station-worn--active' : 'station-worn'} />
            <span className="station-needle" />
            <input
              id="freq-dial"
              type="range"
              className="station-range"
              min={30} max={50} step={0.1} value={freq}
              onPointerDown={() => { draggingRef.current = true; }}
              onPointerUp={() => { draggingRef.current = false; }}
              onPointerCancel={() => { draggingRef.current = false; }}
              onBlur={() => { draggingRef.current = false; }}
              onChange={(e) => { const snapped = Math.round(Number(e.target.value) * 10) / 10; setFreq(snapped); }}
              aria-label="Tuning frequency"
              aria-valuetext={`${freq.toFixed(1)} megahertz, ${signalLabel}`}
            />
          </div>
        </div>

        <div className="station-key-wrap">
          <div className="station-label-row">
            <label htmlFor="key-dial" className="station-label">Decoding key</label>
            {mounted && isStuck && !isRevealed && isSignalStrong && (
              <span className="watcher watcher--inline" aria-hidden="true">
                <svg className="watcher-svg" width="20" height="22" viewBox="0 0 20 22" fill="none">
                  <path d="M7 6L5 2M13 6L15 2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                  <path d="M4 21C4 14 5 7 10 7C15 7 16 14 16 21Z" fill="var(--cabinet)" stroke="currentColor" strokeWidth="1.2" />
                  <g className="watcher-eyes">
                    <circle cx="8" cy="12" r="1.2" className="watcher-eye" />
                    <circle cx="12" cy="12" r="1.2" className="watcher-eye" />
                  </g>
                  {guessKey > trueKey
                    ? <path d="M5 15L1 15M2.5 13.5L1 15L2.5 16.5" stroke="currentColor" strokeWidth="1.2" />
                    : <path d="M15 15L19 15M17.5 13.5L19 15L17.5 16.5" stroke="currentColor" strokeWidth="1.2" />}
                </svg>
                <span className="watcher-whisper">{dialHelperText}</span>
              </span>
            )}
          </div>
          <input
            id="key-dial"
            type="range"
            className="station-range"
            min={1} max={25} step={1} value={guessKey}
            onChange={(e) => {
              if (!isSignalStrong) flashNote('the key does nothing in static.');
              setGuessKey(Math.trunc(Number(e.target.value)));
            }}
            aria-label="Decoding key"
            aria-valuetext={`key ${guessKey}`}
          />
          <p id="key-hint-text" className="station-hint">
            The first group is the key. Whoever sent it wanted you to have it.
          </p>
        </div>

        <div className="station-actions">
          <button
            type="button"
            className="station-btn station-btn--primary"
            onClick={() => { if (reducedMotion) setRevealStep(REVEAL_STEPS); setIsSkipped(true); }}
            aria-pressed={isSkipped}
          >
            Show me the message
          </button>
          <button type="button" className="station-btn" onClick={handleReset}>Reset</button>
        </div>
      </div>

      <div className="station-broadcast">
        <canvas
          ref={canvasRef}
          className="station-static"
          width={320} height={180}
          style={{ opacity: Number(((1 - strength) * 0.6).toFixed(3)) }}
          aria-hidden="true"
        />

        <div className="station-digits">
          <span className="station-key-hint" aria-describedby="key-hint-text">{keyHintGroup}</span>{' '}
          {cipherGroups.join(' ')}
        </div>

        <p className="station-margin-whisper" aria-hidden="true">do not read the numbers aloud</p>

        <div className="station-transcript">
          <p className={isRevealed ? 'station-status station-status--clear' : 'station-status'}>
            {isRevealed ? 'Signal clear. It was waiting.' : operatorNote || 'Nothing yet. Keep tuning. It knows you are trying.'}
          </p>

          {!isRevealed ? (
            <>
              <div aria-hidden="true" className="station-lines">
                {message.lines.map((line, idx) => {
                  const groups = encodedLines[idx] ?? [];
                  const rendered = isSignalStrong
                    ? resolveWithNoise(groups, trueKey, effectiveGuess, idx + 1)
                    : garbleLine(line, idx + 1, ghostActive && idx === ghostLineIdx ? ghostWord : undefined);
                  return <p key={idx} className="station-line">{rendered}</p>;
                })}
              </div>
              <div className="sr-only">
                {message.lines.map((line, idx) => <p key={idx}>{line}</p>)}
              </div>
            </>
          ) : (
            <div className="station-lines">
              {message.lines.map((line, idx) => {
                const text = staggerLine(line, idx + 1, revealProgress);
                if (idx === message.lines.length - 1) {
                  return (
                    <p key={idx} className="station-line station-line--home">
                      <a href="/" className="station-home-link">Go home</a>
                    </p>
                  );
                }
                return <p key={idx} className="station-line">{text}</p>;
              })}
              <p className="station-postscript">We were not going to stop you. We never do.</p>
            </div>
          )}

          {secretText && <p className="station-secret">{secretText}</p>}
        </div>
      </div>

      <div className="sr-only" aria-live="polite">{announcement}</div>
    </section>
  );
}