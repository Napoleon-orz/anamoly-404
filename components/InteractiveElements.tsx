// components/InteractiveElements.tsx
'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useRequestedPath } from '@/lib/useRequestedPath';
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

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

type AudioRig = {
  ctx: AudioContext;
  masterGain: GainNode;
  staticGain: GainNode;
  carrierGain: GainNode;
  carrierOsc: OscillatorNode;
};

type WatcherProps = {
  className: string;
  pointing?: 'left' | 'right' | 'down';
  alert?: boolean;
  shy?: boolean;
  label?: string;
};

function TinyWatcher({ className, pointing, alert = false, shy = false, label }: WatcherProps) {
  return (
    <span
      className={className}
      data-shy={shy ? 'true' : 'false'}
      data-alert={alert ? 'true' : 'false'}
      aria-hidden="true"
    >
      <svg className="watcher-svg" width="20" height="22" viewBox="0 0 20 22" fill="none">
        <path d="M7 6L5 2M13 6L15 2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        <path
          d="M4 21C4 14 5 7 10 7C15 7 16 14 16 21Z"
          fill="var(--cabinet)"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <g className="watcher-eyes">
          <circle cx="8" cy="12" r="1.2" className="watcher-eye" />
          <circle cx="12" cy="12" r="1.2" className="watcher-eye" />
        </g>
        {pointing === 'left' && (
          <path d="M5 15L1 15M2.5 13.5L1 15L2.5 16.5" stroke="currentColor" strokeWidth="1.2" />
        )}
        {pointing === 'right' && (
          <path d="M15 15L19 15M17.5 13.5L19 15L17.5 16.5" stroke="currentColor" strokeWidth="1.2" />
        )}
        {pointing === 'down' && (
          <path d="M10 17L10 21M8.5 19.5L10 21L11.5 19.5" stroke="currentColor" strokeWidth="1.2" />
        )}
      </svg>
      {label && <span className="watcher-whisper">{label}</span>}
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

function playCueTone(rig: AudioRig, hz: number, durationSec: number, peakGain: number, delaySec = 0) {
  const start = rig.ctx.currentTime + delaySec;
  const osc = rig.ctx.createOscillator();
  const env = rig.ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(hz, start);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(peakGain, start + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
  osc.connect(env);
  env.connect(rig.masterGain);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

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
  const [shyIndex, setShyIndex] = useState<number | null>(null);
  const [returnedFromBlur, setReturnedFromBlur] = useState<boolean>(false);
  const [operatorNote, setOperatorNote] = useState<string>('');
  const [navGuidePos, setNavGuidePos] = useState<{ x: number; y: number } | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(false);
  const [hasWebAudio, setHasWebAudio] = useState<boolean>(true);
  const [announcement, setAnnouncement] = useState<string>('');

  const stationRef = useRef<HTMLElement | null>(null);
  const scaleRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const echoRef = useRef<HTMLSpanElement | null>(null);
  const peekRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const draggingRef = useRef<boolean>(false);
  const codeBufferRef = useRef<string>('');
  const prevStrengthRef = useRef<number>(0);
  const stuckTimerRef = useRef<number | null>(null);
  const noteTimerRef = useRef<number | null>(null);
  const audioRef = useRef<AudioRig | null>(null);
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

  useEffect(() => {
    setMounted(true);
    setHour(new Date().getHours());
    const win = window as WindowWithWebkitAudio;
    setHasWebAudio(Boolean(win.AudioContext || win.webkitAudioContext));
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
      if (!anchor) {
        setNavGuidePos(null);
        return;
      }
      const rect = anchor.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setNavGuidePos(null);
        return;
      }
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
    if (!mounted || reducedMotion) return;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    if (!finePointer) return;

    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let echoX = targetX;
    let echoY = targetY;
    let lastMove = performance.now();
    let rafId = 0;

    const onPointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      lastMove = performance.now();

      const stationEl = stationRef.current;
      if (stationEl) {
        const rect = stationEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const lx = Math.max(-1.4, Math.min(1.4, ((e.clientX - cx) / Math.max(1, rect.width)) * 2.8));
        const ly = Math.max(-1.4, Math.min(1.4, ((e.clientY - cy) / Math.max(1, rect.height)) * 2.8));
        stationEl.style.setProperty('--look-x', `${lx.toFixed(2)}px`);
        stationEl.style.setProperty('--look-y', `${ly.toFixed(2)}px`);
      }

      let nearestShy: number | null = null;
      peekRefs.current.forEach((el, idx) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        const dist = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
        if (dist < 64) nearestShy = idx;
      });
      setShyIndex(nearestShy);
    };

    const tick = (now: number) => {
      if (!document.hidden && echoRef.current) {
        const idleMs = now - lastMove;
        const ease = idleMs > 2800 ? 0.03 : 0.1;
        echoX += (targetX - echoX) * ease;
        echoY += (targetY - echoY) * ease;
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

  // Tab-blur awareness + softly pause/resume Web Audio when the tab is hidden.
  useEffect(() => {
    let leftTab = false;
    const onVisibility = () => {
      const rig = audioRef.current;
      if (document.hidden) {
        leftTab = true;
        if (rig && soundOn) {
          rig.masterGain.gain.setTargetAtTime(0, rig.ctx.currentTime, 0.05);
        }
      } else {
        if (rig && soundOn) {
          rig.masterGain.gain.setTargetAtTime(1, rig.ctx.currentTime, 0.08);
        }
        if (leftTab && !isRevealed) {
          leftTab = false;
          setReturnedFromBlur(true);
          flashNote('You left the receiver unattended.');
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isRevealed, soundOn]);

  // Modulate static hiss and faint carrier hum smoothly with tuning.
  useEffect(() => {
    const rig = audioRef.current;
    if (!rig || !soundOn) return;
    const now = rig.ctx.currentTime;
    const staticLevel = Math.max(0.002, (1 - strength) * 0.025);
    const carrierLevel = isAt404 ? 0.007 : strength >= 0.6 ? 0.006 : 0.002;
    const carrierHz = isAt404 ? 146.83 : isSignalLocked ? 196 : 174;
    rig.staticGain.gain.setTargetAtTime(staticLevel, now, 0.05);
    rig.carrierGain.gain.setTargetAtTime(carrierLevel, now, 0.08);
    rig.carrierOsc.frequency.setTargetAtTime(carrierHz, now, 0.08);
  }, [soundOn, strength, isAt404, isSignalLocked]);

  // Fade out over 200 ms and close AudioContext cleanly on unmount.
  useEffect(() => {
    return () => {
      const rig = audioRef.current;
      if (!rig) return;
      audioRef.current = null;
      const now = rig.ctx.currentTime;
      rig.masterGain.gain.cancelScheduledValues(now);
      rig.masterGain.gain.setValueAtTime(rig.masterGain.gain.value, now);
      rig.masterGain.gain.linearRampToValueAtTime(0, now + 0.2);
      window.setTimeout(() => {
        void rig.ctx.close();
      }, 210);
    };
  }, []);

  useEffect(() => {
    const prev = prevStrengthRef.current;
    if (prev >= 0.85 && strength < 0.65 && !isRevealed) {
      flashNote('you just passed it.');
    }
    prevStrengthRef.current = strength;
  }, [strength, isRevealed]);

  useEffect(() => {
    if (!isAt404) return;
    const timer = window.setTimeout(() => {
      flashNote('why are you still listening to 40.4?');
    }, 6000);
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
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        const lum = (seed >>> 0) & 255;
        data[i] = lum;
        data[i + 1] = lum;
        data[i + 2] = lum;
        data[i + 3] = 45;
      }
      ctx.putImageData(img, 0, 0);
    };

    drawFrame();
    if (reducedMotion) return;

    let rafId = 0;
    let lastDraw = 0;
    const loop = (now: number) => {
      if (!document.hidden && now - lastDraw >= 83) {
        lastDraw = now;
        drawFrame();
      }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [pathname, reducedMotion]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!/^[0-9]$/.test(e.key)) {
        codeBufferRef.current = '';
        return;
      }
      codeBufferRef.current = `${codeBufferRef.current}${e.key}`.slice(-3);
      const jump = CODE_FREQUENCIES[codeBufferRef.current];
      if (jump !== undefined) {
        codeBufferRef.current = '';
        setFreq(jump);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!isRevealed) {
      setRevealStep(0);
      return;
    }
    if (reducedMotion) {
      setRevealStep(REVEAL_STEPS);
      return;
    }
    const timer = window.setInterval(() => {
      setRevealStep((prev) => {
        if (prev >= REVEAL_STEPS) {
          window.clearInterval(timer);
          return REVEAL_STEPS;
        }
        return prev + 1;
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [isRevealed, reducedMotion]);

  // Announce state transitions and play subtle cues only when sound is enabled.
  useEffect(() => {
    const prev = prevStateRef.current;
    const rig = soundOn ? audioRef.current : null;

    if (isUnlocked && !prev.clear) {
      setAnnouncement('Signal clear. A way home has appeared. It was waiting.');
      if (rig) {
        playCueTone(rig, 293.66, 0.36, 0.013, 0);
        playCueTone(rig, 220, 0.52, 0.012, 0.16);
      }
    } else if (isSignalLocked && !prev.locked && !isUnlocked) {
      setAnnouncement('Signal locked. Something noticed.');
      if (rig) playCueTone(rig, 330, 0.18, 0.011);
    } else if (hasSecret && !prev.secret) {
      setAnnouncement('A hidden transmission is playing on this frequency.');
      if (rig) playCueTone(rig, 146.83, 0.45, 0.012);
    } else if (isStuck && !prev.stuck) {
      setAnnouncement('A small watcher points toward the tuning dial and the way home.');
    }

    prevStateRef.current = {
      locked: isSignalLocked,
      clear: isUnlocked,
      secret: hasSecret,
      stuck: isStuck,
    };
  }, [isSignalLocked, isUnlocked, hasSecret, isStuck, soundOn]);

  // AudioContext is strictly created inside this click handler (never on load).
  const handleToggleSound = () => {
    const win = window as WindowWithWebkitAudio;
    const AudioCtor = win.AudioContext ?? win.webkitAudioContext;
    if (!AudioCtor) return;

    if (soundOn && audioRef.current) {
      const { ctx, masterGain } = audioRef.current;
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(0, now + 0.2);
      setSoundOn(false);
      return;
    }

    if (!audioRef.current) {
      const ctx = new AudioCtor();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(ctx.destination);

      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < channel.length; i += 1) {
        channel[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1050;
      filter.Q.value = 0.9;

      const staticGain = ctx.createGain();
      staticGain.gain.value = Math.max(0.002, (1 - strength) * 0.025);
      noise.connect(filter);
      filter.connect(staticGain);
      staticGain.connect(masterGain);
      noise.start();

      const carrierOsc = ctx.createOscillator();
      carrierOsc.type = 'sine';
      carrierOsc.frequency.value = 174;
      const carrierGain = ctx.createGain();
      carrierGain.gain.value = 0.002;
      carrierOsc.connect(carrierGain);
      carrierGain.connect(masterGain);
      carrierOsc.start();

      audioRef.current = { ctx, masterGain, staticGain, carrierGain, carrierOsc };
    }

    const rig = audioRef.current;
    if (rig.ctx.state === 'suspended') void rig.ctx.resume();
    const now = rig.ctx.currentTime;
    rig.masterGain.gain.cancelScheduledValues(now);
    rig.masterGain.gain.setValueAtTime(rig.masterGain.gain.value, now);
    rig.masterGain.gain.linearRampToValueAtTime(1, now + 0.2);
    setSoundOn(true);
  };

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
    : guessKey === trueKey
      ? (trueKey % 25) + 1
      : guessKey;
  const revealProgress = revealStep / REVEAL_STEPS;

  const dialHelperText = !isSignalStrong
    ? freq > targetFreq
      ? '← lower'
      : 'higher →'
    : guessKey > trueKey
      ? '← lower key'
      : 'higher key →';

  return (
    <section ref={stationRef} className="station" aria-labelledby="station-title">
      {mounted && (
        <div className="watchers-layer" aria-hidden="true">
          <span ref={(el) => { peekRefs.current[0] = el; }} className="watcher-anchor watcher-anchor--tr">
            <TinyWatcher className="watcher watcher--peek" shy={shyIndex === 0} />
          </span>
          <span ref={(el) => { peekRefs.current[1] = el; }} className="watcher-anchor watcher-anchor--bl">
            <TinyWatcher className="watcher watcher--peek" shy={shyIndex === 1} />
          </span>
          {returnedFromBlur && (
            <span ref={(el) => { peekRefs.current[2] = el; }} className="watcher-anchor watcher-anchor--tl">
              <TinyWatcher className="watcher watcher--peek" alert shy={shyIndex === 2} />
            </span>
          )}
        </div>
      )}

      {mounted && !reducedMotion && <span ref={echoRef} className="cursor-echo" aria-hidden="true" />}

      {mounted && isStuck && !isRevealed && navGuidePos && (
        <div
          className="watcher-nav-guide"
          style={{ left: `${navGuidePos.x}px`, top: `${navGuidePos.y}px` }}
          aria-hidden="true"
        >
          <TinyWatcher className="watcher watcher--guide" pointing="left" alert label="this way out" />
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
          <div
            className="station-meter-fill"
            style={{ width: `${Math.round(strength * 100)}%` }}
          />
        </div>

        <div
          ref={scaleRef}
          className="station-scale-wrap"
          style={{ '--freq-pct': freqPct.toFixed(3) } as CSSProperties}
        >
          <div className="station-label-row">
            <label htmlFor="freq-dial" className="station-label">
              Tuning frequency
            </label>
            {mounted && isStuck && !isRevealed && !isSignalStrong && (
              <TinyWatcher
                className="watcher watcher--inline"
                pointing={freq > targetFreq ? 'left' : 'right'}
                alert
                label={dialHelperText}
              />
            )}
          </div>
          <div className="station-scale" aria-hidden="true">
            <div className="station-ticks">
              {SCALE_TICKS.map((mhz) => (
                <span key={mhz} className="station-tick" />
              ))}
            </div>
            <span className={isAt404 ? 'station-worn station-worn--active' : 'station-worn'} />
            <span className="station-needle" />
            <input
              id="freq-dial"
              type="range"
              className="station-range"
              min={30}
              max={50}
              step={0.1}
              value={freq}
              onPointerDown={() => {
                draggingRef.current = true;
              }}
              onPointerUp={() => {
                draggingRef.current = false;
              }}
              onPointerCancel={() => {
                draggingRef.current = false;
              }}
              onBlur={() => {
                draggingRef.current = false;
              }}
              onChange={(e) => {
                const snapped = Math.round(Number(e.target.value) * 10) / 10;
                if (soundOn && audioRef.current && Math.round(snapped * 10) % 10 === 0) {
                  playCueTone(audioRef.current, 120, 0.025, 0.008);
                }
                setFreq(snapped);
              }}
              aria-label="Tuning frequency"
              aria-valuetext={`${freq.toFixed(1)} megahertz, ${signalLabel}`}
            />
          </div>
        </div>

        <div className="station-key-wrap">
          <div className="station-label-row">
            <label htmlFor="key-dial" className="station-label">
              Decoding key
            </label>
            {mounted && isStuck && !isRevealed && isSignalStrong && (
              <TinyWatcher
                className="watcher watcher--inline"
                pointing={guessKey > trueKey ? 'left' : 'right'}
                alert
                label={dialHelperText}
              />
            )}
          </div>
          <input
            id="key-dial"
            type="range"
            className="station-range"
            min={1}
            max={25}
            step={1}
            value={guessKey}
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
            onClick={() => {
              if (reducedMotion) setRevealStep(REVEAL_STEPS);
              setIsSkipped(true);
            }}
            aria-pressed={isSkipped}
          >
            Show me the message
          </button>
          <button type="button" className="station-btn" onClick={handleReset}>
            Reset
          </button>
          {hasWebAudio && (
            <button
              type="button"
              className="station-btn"
              onClick={handleToggleSound}
              aria-pressed={soundOn}
            >
              {soundOn ? 'Sound: on' : 'Sound: off'}
            </button>
          )}
        </div>
      </div>

      <div className="station-broadcast">
        <canvas
          ref={canvasRef}
          className="station-static"
          width={320}
          height={180}
          style={{ opacity: Number(((1 - strength) * 0.6).toFixed(3)) }}
          aria-hidden="true"
        />

        <div className="station-digits">
          <span className="station-key-hint" aria-describedby="key-hint-text">
            {keyHintGroup}
          </span>{' '}
          {cipherGroups.join(' ')}
        </div>

        <p className="station-margin-whisper" aria-hidden="true">
          do not read the numbers aloud
        </p>

        <div className="station-transcript">
          <p className={isRevealed ? 'station-status station-status--clear' : 'station-status'}>
            {isRevealed
              ? 'Signal clear. It was waiting.'
              : operatorNote || 'Nothing yet. Keep tuning. It knows you are trying.'}
          </p>

          {!isRevealed ? (
            <>
              <div aria-hidden="true" className="station-lines">
                {message.lines.map((line, idx) => {
                  const groups = encodedLines[idx] ?? [];
                  const rendered = isSignalStrong
                    ? resolveWithNoise(groups, trueKey, effectiveGuess, idx + 1)
                    : garbleLine(line, idx + 1, ghostActive && idx === ghostLineIdx ? ghostWord : undefined);
                  return (
                    <p key={idx} className="station-line">
                      {rendered}
                    </p>
                  );
                })}
              </div>
              <div className="sr-only">
                {message.lines.map((line, idx) => (
                  <p key={idx}>{line}</p>
                ))}
              </div>
            </>
          ) : (
            <div className="station-lines">
              {message.lines.map((line, idx) => {
                const text = staggerLine(line, idx + 1, revealProgress);
                if (idx === message.lines.length - 1) {
                  return (
                    <p key={idx} className="station-line station-line--home">
                      <a href="/" className="station-home-link">
                        Go home
                      </a>
                    </p>
                  );
                }
                return (
                  <p key={idx} className="station-line">
                    {text}
                  </p>
                );
              })}
              <p className="station-postscript">We were not going to stop you. We never do.</p>
            </div>
          )}

          {secretText && <p className="station-secret">{secretText}</p>}
        </div>
      </div>

      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>
    </section>
  );
}