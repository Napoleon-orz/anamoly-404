'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  BAND_MAX,
  BAND_MIN,
  BAND_STEP,
  CALIBRATION_FREQ,
  CALIBRATION_SECRET,
  LOCK_TOLERANCE,
  formatMHz,
  getTransmissionForPath,
} from '@/lib/transmissions';

function clampFreq(value: number): number {
  const clamped = Math.min(BAND_MAX, Math.max(BAND_MIN, value));
  return Number((Math.round(clamped / BAND_STEP) * BAND_STEP).toFixed(2));
}

function buildWavePath(
  proximity: number,
  phase: number,
  isLocked: boolean,
  isCalibration: boolean,
  reducedMotion: boolean,
): string {
  const width = 420;
  const height = 84;
  const midY = height / 2;
  const points: string[] = [];
  const steps = 64;

  for (let i = 0; i <= steps; i += 1) {
    const x = (i / steps) * width;
    const norm = i / steps;
    const envelope = Math.sin(norm * Math.PI);

    // Deterministic static texture so reduced-motion mode still reads authentically without animation loops.
    const pseudoNoise =
      Math.sin(i * 1.9 + phase * 1.7) * 0.55 +
      Math.cos(i * 4.3 - phase * 2.3) * 0.45;

    const noiseAmp = isLocked || isCalibration ? 1.2 : (1 - proximity) * 20 + 2.5;
    const signalAmp = isLocked || isCalibration ? 24 : 4 + proximity * 18;
    const freqCycles = isCalibration ? 6 : isLocked ? 3.2 : 2.2 + (1 - proximity) * 2;
    const motionPhase = reducedMotion ? 0 : phase;

    const carrier = Math.sin(norm * Math.PI * 2 * freqCycles + motionPhase) * signalAmp * envelope;
    const staticJitter = pseudoNoise * noiseAmp * (0.35 + 0.65 * envelope);
    const y = Math.max(6, Math.min(height - 6, midY + carrier + staticJitter));

    points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }

  return points.join(' ');
}

export default function CarrierReceiver() {
  const pathname = usePathname() ?? '/dead-air';
  const displayPath = pathname || '/dead-air';

  const { targetFreq, startFreq, fragment } = useMemo(
    () => getTransmissionForPath(displayPath),
    [displayPath],
  );

  const [freq, setFreq] = useState<number>(startFreq);
  const [phase, setPhase] = useState<number>(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseGainRef = useRef<GainNode | null>(null);
  const carrierGainRef = useRef<GainNode | null>(null);
  const carrierOscRef = useRef<OscillatorNode | null>(null);

  // Reset dial when navigating between different missing paths.
  useEffect(() => {
    setFreq(startFreq);
    setCopied(false);
  }, [startFreq]);

  // Respect user prefers-reduced-motion setting.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const distance = Math.abs(freq - targetFreq);
  const proximity = Math.max(0, Math.min(1, 1 - distance / 1.4));
  const isLocked = distance <= LOCK_TOLERANCE;
  const isCalibration = Math.abs(freq - CALIBRATION_FREQ) <= 0.01;
  const signalPercent = isCalibration ? 100 : Math.round(proximity * 100);

  // Restrained carrier drift animation when motion is allowed.
  useEffect(() => {
    if (reducedMotion) return;
    let frameId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setPhase((prev) => (prev + dt * (isLocked ? 2.1 : 3.2)) % (Math.PI * 20));
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [reducedMotion, isLocked]);

  // Clean up Web Audio on unmount.
  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  // Modulate live audio nodes as the visitor sweeps the dial.
  useEffect(() => {
    const ctx = audioCtxRef.current;
    const noiseGain = noiseGainRef.current;
    const carrierGain = carrierGainRef.current;
    const carrierOsc = carrierOscRef.current;
    if (!ctx || !noiseGain || !carrierGain || !carrierOsc) return;

    const now = ctx.currentTime;
    if (!soundOn) {
      noiseGain.gain.setTargetAtTime(0, now, 0.05);
      carrierGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const staticLevel = isLocked || isCalibration ? 0.012 : 0.045 * (1 - proximity * 0.72);
    const toneLevel = isCalibration ? 0.05 : isLocked ? 0.045 : proximity * 0.025;
    const toneFreq = isCalibration ? 528 : isLocked ? 432 : 340 + proximity * 92;

    noiseGain.gain.setTargetAtTime(staticLevel, now, 0.08);
    carrierGain.gain.setTargetAtTime(toneLevel, now, 0.08);
    carrierOsc.frequency.setTargetAtTime(toneFreq, now, 0.08);
  }, [soundOn, proximity, isLocked, isCalibration]);

  const toggleSound = useCallback(async () => {
    if (soundOn) {
      setSoundOn(false);
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current) {
        const ctx = new AudioCtx();
        const bufferSize = ctx.sampleRate * 2;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i += 1) {
          const white = Math.random() * 2 - 1;
          // Gentle brown/pink-filtered tape hiss instead of harsh white noise.
          data[i] = (lastOut + 0.04 * white) / 1.04;
          lastOut = data[i];
          data[i] *= 2.4;
        }

        const noiseSource = ctx.createBufferSource();
        noiseSource.buffer = noiseBuffer;
        noiseSource.loop = true;

        const bandpass = ctx.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.frequency.value = 950;
        bandpass.Q.value = 0.8;

        const noiseGain = ctx.createGain();
        noiseGain.gain.value = 0;

        noiseSource.connect(bandpass);
        bandpass.connect(noiseGain);
        noiseGain.connect(ctx.destination);
        noiseSource.start();

        const carrierOsc = ctx.createOscillator();
        carrierOsc.type = 'sine';
        carrierOsc.frequency.value = 432;

        const carrierGain = ctx.createGain();
        carrierGain.gain.value = 0;

        carrierOsc.connect(carrierGain);
        carrierGain.connect(ctx.destination);
        carrierOsc.start();

        audioCtxRef.current = ctx;
        noiseGainRef.current = noiseGain;
        carrierGainRef.current = carrierGain;
        carrierOscRef.current = carrierOsc;
      }

      if (audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
      setSoundOn(true);
    } catch {
      setSoundOn(false);
    }
  }, [soundOn]);

  // Keyboard shortcut: 'K' jumps to the unlisted calibration beacon (403.10 MHz).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key === 'k' || event.key === 'K') {
        setFreq(CALIBRATION_FREQ);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const stepFreq = (delta: number) => {
    setFreq((prev) => clampFreq(prev + delta));
  };

  const copyTranscript = async () => {
    const text = [
      `ANOMALY-404 // SIGNAL INTERCEPT`,
      `Lost Route: ${displayPath}`,
      `Frequency: ${formatMHz(freq)}`,
      `Callsign: ${fragment.callsign} (${fragment.loggedAt})`,
      `Message: ${fragment.operatorNote}`,
      `Return Beacon: / (108.40 MHz)`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const scalePercent = ((freq - BAND_MIN) / (BAND_MAX - BAND_MIN)) * 100;
  const wearPercent = ((targetFreq - BAND_MIN) / (BAND_MAX - BAND_MIN)) * 100;
  const wavePath = buildWavePath(proximity, phase, isLocked, isCalibration, reducedMotion);

  const statusText = isCalibration
    ? 'CALIBRATION BEACON'
    : isLocked
      ? 'CARRIER LOCKED'
      : proximity >= 0.72
        ? 'SIGNAL NEARBY'
        : 'DEAD AIR STATIC';

  return (
    <section className="cabinet" aria-labelledby="receiver-heading">
      <div className="cabinet-header">
        <div className="cabinet-title-group">
          <span
            className={`rec-dot ${isLocked || isCalibration ? 'rec-dot-locked' : ''}`}
            aria-hidden="true"
          />
          <h2 id="receiver-heading" className="cabinet-heading">
            Sub-Band Carrier Receiver
          </h2>
        </div>

        <button
          type="button"
          className={`sound-toggle ${soundOn ? 'sound-toggle-on' : ''}`}
          aria-pressed={soundOn}
          onClick={toggleSound}
        >
          {soundOn ? 'Audio: Live Static (Mute)' : 'Audio: Muted (Enable)'}
        </button>
      </div>

      <div className="readout-grid">
        <div className="readout-cell">
          <span className="readout-label">Tuned Frequency</span>
          <span className="readout-freq" aria-live="off">
            {formatMHz(freq)}
          </span>
        </div>

        <div className="readout-cell">
          <span className="readout-label">Signal Strength</span>
          <span className="readout-meter-value">{signalPercent}%</span>
        </div>

        <div className="readout-cell">
          <span className="readout-label">Receiver State</span>
          <span
            className={`readout-status ${
              isLocked || isCalibration ? 'status-locked' : 'status-static'
            }`}
            aria-live="polite"
          >
            {statusText}
          </span>
        </div>
      </div>

      <div className="scope-frame" aria-hidden="true">
        <svg
          className="scope-svg"
          viewBox="0 0 420 84"
          preserveAspectRatio="none"
        >
          <line x1="0" y1="42" x2="420" y2="42" className="scope-axis" />
          <path
            d={wavePath}
            className={`scope-wave ${
              isLocked || isCalibration ? 'scope-wave-locked' : ''
            }`}
          />
        </svg>
        <div className="scope-caption">
          <span>BAND 403.00–406.00 MHz</span>
          <span>
            {isLocked
              ? `LOCKED · ${fragment.id}`
              : isCalibration
                ? 'BEACON · 403.10 MHz'
                : 'SWEEP FOR CARRIER'}
          </span>
        </div>
      </div>

      <div className="dial-section">
        <div className="dial-scale" aria-hidden="true">
          <div className="dial-ticks">
            <span>403.0</span>
            <span>404.0</span>
            <span>405.0</span>
            <span>406.0</span>
          </div>
          <div className="dial-track">
            <div
              className="dial-wear-mark"
              style={{ left: `${wearPercent}%` }}
              title="Worn groove on the tuning bezel"
            />
            <div
              className="dial-needle"
              style={{ left: `${scalePercent}%` }}
            />
          </div>
        </div>

        <label htmlFor="frequency-slider" className="sr-only">
          Tune receiver frequency between 403.00 and 406.00 MHz
        </label>
        <input
          id="frequency-slider"
          type="range"
          min={BAND_MIN}
          max={BAND_MAX}
          step={BAND_STEP}
          value={freq}
          onChange={(e) => setFreq(clampFreq(parseFloat(e.target.value)))}
          className="dial-slider"
          aria-valuetext={`${formatMHz(freq)}, ${statusText}`}
        />

        <div className="dial-controls">
          <div className="dial-step-group">
            <button
              type="button"
              className="dial-btn"
              onClick={() => stepFreq(-0.25)}
              aria-label="Tune down 0.25 MHz"
            >
              -0.25
            </button>
            <button
              type="button"
              className="dial-btn"
              onClick={() => stepFreq(-BAND_STEP)}
              aria-label="Tune down 0.05 MHz"
            >
              -0.05
            </button>
            <button
              type="button"
              className="dial-btn"
              onClick={() => stepFreq(BAND_STEP)}
              aria-label="Tune up 0.05 MHz"
            >
              +0.05
            </button>
            <button
              type="button"
              className="dial-btn"
              onClick={() => stepFreq(0.25)}
              aria-label="Tune up 0.25 MHz"
            >
              +0.25
            </button>
          </div>

          <button
            type="button"
            className="dial-btn dial-btn-accent"
            onClick={() => setFreq(targetFreq)}
          >
            Auto-Lock Carrier
          </button>
        </div>

        <p className="dial-hint">
          Look for the worn phosphor mark along the scale, use arrow keys, or press{' '}
          <kbd className="kbd">K</kbd> for the guard-band calibration beacon (403.10 MHz).
        </p>
      </div>

      {isLocked && (
        <article className="intercept-card" aria-live="polite">
          <header className="intercept-head">
            <div>
              <span className="intercept-badge">RECOVERED TRANSMISSION · {fragment.id}</span>
              <h3 className="intercept-callsign">{fragment.callsign}</h3>
            </div>
            <span className="intercept-meta">
              {formatMHz(freq)} · {fragment.loggedAt}
            </span>
          </header>

          <dl className="intercept-specs">
            <div>
              <dt>Lost Address</dt>
              <dd>
                <code>{displayPath}</code>
              </dd>
            </div>
            <div>
              <dt>Signal Bearing</dt>
              <dd>{fragment.bearing}</dd>
            </div>
          </dl>

          <p className="intercept-body">{fragment.operatorNote}</p>
          <p className="intercept-closing">{fragment.closingLine}</p>

          <footer className="intercept-actions">
            <a href="/" className="escape-primary">
              Return to Station Home (/)
            </a>
            <button
              type="button"
              className="dial-btn"
              onClick={copyTranscript}
            >
              {copied ? 'Transcript Copied' : 'Copy Intercept Card'}
            </button>
          </footer>
        </article>
      )}

      {isCalibration && (
        <article className="intercept-card intercept-card-secret" aria-live="polite">
          <header className="intercept-head">
            <div>
              <span className="intercept-badge">{CALIBRATION_SECRET.code}</span>
              <h3 className="intercept-callsign">{CALIBRATION_SECRET.title}</h3>
            </div>
            <span className="intercept-meta">{formatMHz(CALIBRATION_FREQ)}</span>
          </header>
          <p className="morse-line" aria-label="Morse code for K404">
            {CALIBRATION_SECRET.morse}
          </p>
          <p className="intercept-body">{CALIBRATION_SECRET.body}</p>
          <footer className="intercept-actions">
            <a href="/" className="escape-primary">
              Follow Porch Light Home (/)
            </a>
            <button
              type="button"
              className="dial-btn"
              onClick={() => setFreq(targetFreq)}
            >
              Jump to {formatMHz(targetFreq)}
            </button>
          </footer>
        </article>
      )}
    </section>
  );
}
