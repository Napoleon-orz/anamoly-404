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
const SCALE_TICKS = Array.from({ length: 21 }, (_, idx) => 30 + idx);
const REVEAL_STEPS = 18; // 18 * 50 ms = 900 ms left-to-right settle
const VISITS_STORAGE_KEY = 'station404:visits';
// Typing these three digits anywhere on the page jumps the dial to a hidden channel.
const CODE_FREQUENCIES: Record<string, number> = { '404': 40.4, '333': 33.3, '444': 44.4 };

function garbleLine(text: string, seed: number, ghost?: string): string {
  const chars: string[] = text
    .split('')
    .map((ch, i) =>
      ch === ' ' ? ' ' : (GARBLE_GLYPHS[hashString(`${seed}:w:${i}`) % GARBLE_GLYPHS.length] ?? '#'),
    );
  // A real word surfaces through the static for a moment, then sinks back.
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
  const [revealStep, setRevealStep] = useState<number>(REVEAL_STEPS);
  const [ghostTick, setGhostTick] = useState<number>(0);
  const [announcement, setAnnouncement] = useState<string>('');

  const scaleRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef<boolean>(false);
  const codeBufferRef = useRef<string>('');
  const prevStateRef = useRef({ locked: false, clear: false, secret: false });

  const strength = signalStrength(freq, targetFreq);
  const isSignalStrong = strength >= 0.85;
  const isSignalLocked = strength >= 1; // exactly within 0.1 MHz of the target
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

  // Ghost word schedule (visual only, never while motion is reduced or the message is resolved).
  const ghostActive =
    !reducedMotion && !isRevealed && !isSignalStrong && ghostTick % GHOST_PERIOD === GHOST_PERIOD - 1;
  const ghostLineIdx = hashString(`gl:${ghostTick}`) % message.lines.length;
  const ghostWord = GHOST_WORDS[hashString(`gw:${ghostTick}`) % GHOST_WORDS.length] ?? 'STAY';

  // Sync dials when the target frequency changes (including the post-hydration switch to the real path).
  useEffect(() => {
    setFreq(initialFreq);
    setGuessKey(1);
    setIsSkipped(false);
  }, [initialFreq]);

  // Visit counter and local hour stay on-device and are never sent anywhere. Read once per mount.
  useEffect(() => {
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
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotion(mq.matches);
    syncMotion();
    mq.addEventListener('change', syncMotion);
    return () => mq.removeEventListener('change', syncMotion);
  }, []);

  // Slow clock that drives the ghost words.
  useEffect(() => {
    if (reducedMotion || isRevealed) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setGhostTick((t) => t + 1);
    }, GHOST_TICK_MS);
    return () => window.clearInterval(timer);
  }, [reducedMotion, isRevealed]);

  // Visual-only +/-0.05 MHz carrier drift on a ~12 s sine; dial state and puzzle logic stay untouched.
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

  // Low-fps (12 fps) static grain canvas; draws a single frame under prefers-reduced-motion.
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

  // Global typed shortcut ("404", "333", "444") when focus is outside form controls.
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

  // Left-to-right 900 ms settle when unlocked or skipped (instant under reduced motion).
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

  // Announce state transitions only, never every dial step.
  useEffect(() => {
    const prev = prevStateRef.current;
    if (isUnlocked && !prev.clear) {
      setAnnouncement('Signal clear. A way home has appeared. It was waiting.');
    } else if (isSignalLocked && !prev.locked && !isUnlocked) {
      setAnnouncement('Signal locked. Something noticed.');
    } else if (hasSecret && !prev.secret) {
      setAnnouncement('A hidden transmission is playing on this frequency.');
    }
    prevStateRef.current = { locked: isSignalLocked, clear: isUnlocked, secret: hasSecret };
  }, [isSignalLocked, isUnlocked, hasSecret]);

  const handleReset = () => {
    setFreq(initialFreq);
    setGuessKey(1);
    setIsSkipped(false);
    setRevealStep(0);
  };

  const freqPct = ((freq - 30) / 20) * 100;
  // Hold back the final 1-step crackle until locked within 0.1 MHz of targetFreq.
  const effectiveGuess = isSignalLocked
    ? guessKey
    : guessKey === trueKey
      ? (trueKey % 25) + 1
      : guessKey;
  const revealProgress = revealStep / REVEAL_STEPS;

  return (
    <section className="station" aria-labelledby="station-title">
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
          <label htmlFor="freq-dial" className="station-label">
            Tuning frequency
          </label>
          <div className="station-scale" aria-hidden="true">
            <div className="station-ticks">
              {SCALE_TICKS.map((mhz) => (
                <span key={mhz} className="station-tick" />
              ))}
            </div>
            <span
              className={isAt404 ? 'station-worn station-worn--active' : 'station-worn'}
            />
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
                setFreq(snapped);
              }}
              aria-label="Tuning frequency"
              aria-valuetext={`${freq.toFixed(1)} megahertz, ${signalLabel}`}
            />
          </div>
        </div>

        <div className="station-key-wrap">
          <label htmlFor="key-dial" className="station-label">
            Decoding key
          </label>
          <input
            id="key-dial"
            type="range"
            className="station-range"
            min={1}
            max={25}
            step={1}
            value={guessKey}
            onChange={(e) => setGuessKey(Math.trunc(Number(e.target.value)))}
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

        <div className="station-transcript">
          <p className={isRevealed ? 'station-status station-status--clear' : 'station-status'}>
            {isRevealed ? 'Signal clear. It was waiting.' : 'Nothing yet. Keep tuning. It knows you are trying.'}
          </p>

          {!isRevealed ? (
            <>
              {/* Visual garble/partial lines are hidden from screen readers; real text sits below. */}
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
