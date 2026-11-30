// lib/useSoundEngine.ts
// Procedural sound engine for Station 404 — Dead Air.
// All sounds are synthesised via the Web Audio API; no audio files are needed.
// Audio starts ONLY after the first user gesture (browser policy).
// Master volume is intentionally low (~0.10) — atmospheric, not alarming.
'use client';

import { useEffect, useRef, useCallback } from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface WatcherAudioState {
  id: number;
  phase: 'materialising' | 'watching' | 'frozen' | 'eyes-linger' | 'gone';
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Create a mono buffer of white noise. */
function makeNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  // Use a seeded LCG so the buffer is deterministic (avoids clicks on loop restart).
  let s = 0x9a4ec86;
  for (let i = 0; i < len; i++) {
    s = Math.imul(s ^ (s >>> 15), s | 1);
    s ^= s + Math.imul(s ^ (s >>> 7), s | 61);
    data[i] = ((s ^ (s >>> 14)) >>> 0) / 0x80000000 - 1;
  }
  return buf;
}

/** Ramp a gain param to a value with a short linear transition (avoids clicks). */
function rampTo(param: AudioParam, value: number, ctx: AudioContext, durationS: number) {
  param.setTargetAtTime(value, ctx.currentTime, durationS * 0.33);
}

// ─── Main hook ────────────────────────────────────────────────────────────────

export function useWatcherAudio(
  watchers: WatcherAudioState[],
  reducedMotion: boolean,
) {
  // All Web Audio refs — never causes a re-render.
  const ctxRef      = useRef<AudioContext | null>(null);
  const masterRef   = useRef<GainNode | null>(null);
  const readyRef    = useRef<boolean>(false);     // true once user gesture received
  const startedRef  = useRef<boolean>(false);     // true once ambient nodes launched

  // Frozen-noise node stays alive while any watcher is frozen.
  const frozenSrcRef  = useRef<AudioBufferSourceNode | null>(null);
  const frozenGainRef = useRef<GainNode | null>(null);

  // Crackle timer ref
  const crackleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Phase tracking for event detection
  const prevPhasesRef = useRef<Map<number, string>>(new Map());

  // ── Core: create AudioContext + master chain ──────────────────────────────
  const ensureCtx = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!ctxRef.current) {
      try {
        ctxRef.current = new AudioContext();
        const master = ctxRef.current.createGain();
        master.gain.value = 0.10; // global ceiling — quiet by design
        master.connect(ctxRef.current.destination);
        masterRef.current = master;
      } catch {
        return null;
      }
    }
    return ctxRef.current;
  }, []);

  // ── Ambient layer: tape hiss + sub-bass drone + carrier whine ─────────────
  const startAmbient = useCallback((ctx: AudioContext, master: GainNode) => {
    if (startedRef.current) return;
    startedRef.current = true;

    // 1. Tape hiss: white noise → lowpass 420 Hz → gentle gain
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;  // fade in slowly
    noiseGain.connect(master);

    const noiseBuf = makeNoiseBuffer(ctx, 4); // 4-second loop
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'lowpass';
    hissFilter.frequency.value = 420;
    hissFilter.Q.value = 0.6;

    noiseSrc.connect(hissFilter);
    hissFilter.connect(noiseGain);
    noiseSrc.start();

    // Fade hiss in over 4 seconds so it doesn't startle
    noiseGain.gain.setValueAtTime(0, ctx.currentTime);
    noiseGain.gain.linearRampToValueAtTime(0.038, ctx.currentTime + 4);

    // 2. Sub-bass drone: sawtooth ~40 Hz → lowpass 70 Hz — felt more than heard
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    droneGain.connect(master);

    const droneOsc = ctx.createOscillator();
    droneOsc.type = 'sawtooth';
    droneOsc.frequency.value = 39.5;

    // Slow pitch drift: ±0.8 Hz over 22 s
    const droneLFO = ctx.createOscillator();
    droneLFO.type = 'sine';
    droneLFO.frequency.value = 1 / 22;
    const droneLFOGain = ctx.createGain();
    droneLFOGain.gain.value = 0.8;
    droneLFO.connect(droneLFOGain);
    droneLFOGain.connect(droneOsc.frequency);

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 72;
    droneFilter.Q.value = 0.8;

    droneOsc.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneOsc.start();
    droneLFO.start();

    droneGain.gain.setValueAtTime(0, ctx.currentTime);
    droneGain.gain.linearRampToValueAtTime(0.028, ctx.currentTime + 6);

    // 3. Carrier whine: very high-freq sine (like old CRT / AM carrier) — barely perceptible
    const carrierGain = ctx.createGain();
    carrierGain.gain.value = 0;
    carrierGain.connect(master);

    const carrierOsc = ctx.createOscillator();
    carrierOsc.type = 'sine';
    carrierOsc.frequency.value = 7900;

    // Tremolo on carrier: ±0.4 amplitude at 0.25 Hz
    const tremLFO = ctx.createOscillator();
    tremLFO.type = 'sine';
    tremLFO.frequency.value = 0.25;
    const tremGain = ctx.createGain();
    tremGain.gain.value = 0.4;
    const tremBase = ctx.createGain();
    tremBase.gain.value = 0.6; // base level before tremolo
    tremLFO.connect(tremGain);
    tremGain.connect(tremBase.gain);
    carrierOsc.connect(tremBase);
    tremBase.connect(carrierGain);
    carrierOsc.start();
    tremLFO.start();

    carrierGain.gain.setValueAtTime(0, ctx.currentTime);
    carrierGain.gain.linearRampToValueAtTime(0.009, ctx.currentTime + 8);

    // 4. Persistent frozen-noise bus (starts silent, activated when watchers freeze)
    const frozenGain = ctx.createGain();
    frozenGain.gain.value = 0;
    frozenGain.connect(master);
    frozenGainRef.current = frozenGain;

    const frozenBuf = makeNoiseBuffer(ctx, 2);
    const frozenSrc = ctx.createBufferSource();
    frozenSrc.buffer = frozenBuf;
    frozenSrc.loop = true;

    const frozenBpf = ctx.createBiquadFilter();
    frozenBpf.type = 'bandpass';
    frozenBpf.frequency.value = 1800;
    frozenBpf.Q.value = 2.5;

    frozenSrc.connect(frozenBpf);
    frozenBpf.connect(frozenGain);
    frozenSrc.start();
    frozenSrcRef.current = frozenSrc;

  }, []);

  // ── Random crackle pops ───────────────────────────────────────────────────
  const scheduleCrackle = useCallback(() => {
    // Random interval 14–45 s
    const delay = 14000 + Math.random() * 31000;
    crackleTimerRef.current = setTimeout(() => {
      const ctx = ctxRef.current;
      const master = masterRef.current;
      if (!ctx || !master || ctx.state !== 'running') {
        scheduleCrackle();
        return;
      }

      // Short noise burst through a bandpass — like a distant static pop
      const duration = 0.04 + Math.random() * 0.14; // 40–180 ms
      const crackleBuf = makeNoiseBuffer(ctx, duration + 0.05);
      const src = ctx.createBufferSource();
      src.buffer = crackleBuf;

      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = 600 + Math.random() * 1800;
      bpf.Q.value = 1 + Math.random() * 3;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0, ctx.currentTime);
      env.gain.linearRampToValueAtTime(0.058, ctx.currentTime + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

      src.connect(bpf);
      bpf.connect(env);
      env.connect(master);
      src.start();
      src.stop(ctx.currentTime + duration + 0.02);

      scheduleCrackle();
    }, delay);
  }, []);

  // ── Event sounds ──────────────────────────────────────────────────────────

  /** Played when a watcher transitions from materialising → watching. */
  const playWatcherAppear = useCallback(() => {
    const ctx = ctxRef.current;
    const master = masterRef.current;
    if (!ctx || !master || ctx.state !== 'running') return;

    // A very low, brief tone sweep: 820 Hz → 380 Hz over 1.1 s, almost sub-vocal
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(820, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(380, ctx.currentTime + 1.1);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, ctx.currentTime);
    env.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 0.08);
    env.gain.setValueAtTime(0.055, ctx.currentTime + 0.6);
    env.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.1);

    // Slight lowpass so it doesn't cut through too sharply
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 950;

    osc.connect(lp);
    lp.connect(env);
    env.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + 1.15);

    // Accompany with a very short noise puff
    const noiseDur = 0.18;
    const nBuf = makeNoiseBuffer(ctx, noiseDur + 0.05);
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;

    const nBpf = ctx.createBiquadFilter();
    nBpf.type = 'bandpass';
    nBpf.frequency.value = 300;
    nBpf.Q.value = 1.4;

    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(0, ctx.currentTime);
    nEnv.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 0.015);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + noiseDur);

    nSrc.connect(nBpf);
    nBpf.connect(nEnv);
    nEnv.connect(master);
    nSrc.start();
    nSrc.stop(ctx.currentTime + noiseDur + 0.02);
  }, []);

  /**
   * Played when a watcher enters eyes-linger phase.
   * A pure faint tone that sustains then dissolves — like a held breath.
   */
  const playEyesLinger = useCallback(() => {
    const ctx = ctxRef.current;
    const master = masterRef.current;
    if (!ctx || !master || ctx.state !== 'running') return;

    const lingerDur = 1.8; // matches EYES_LINGER_MS

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    // A5 — 440 Hz, the "tuning note", feels uncanny in this context
    osc.frequency.setValueAtTime(440, ctx.currentTime);
    // Slight pitch wobble (vibrato) via detune LFO
    const vibLFO = ctx.createOscillator();
    vibLFO.type = 'sine';
    vibLFO.frequency.value = 4.5;
    const vibGain = ctx.createGain();
    vibGain.gain.value = 5; // ±5 cents
    vibLFO.connect(vibGain);
    vibGain.connect(osc.detune);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, ctx.currentTime);
    env.gain.linearRampToValueAtTime(0.052, ctx.currentTime + 0.12);
    env.gain.setValueAtTime(0.052, ctx.currentTime + lingerDur * 0.4);
    env.gain.linearRampToValueAtTime(0, ctx.currentTime + lingerDur);

    osc.connect(env);
    env.connect(master);
    osc.start();
    vibLFO.start();
    osc.stop(ctx.currentTime + lingerDur + 0.05);
    vibLFO.stop(ctx.currentTime + lingerDur + 0.05);
  }, []);

  /**
   * Updates the persistent frozen-noise bus level.
   * anyFrozen=true → ramp up; false → ramp down.
   */
  const setFrozenLevel = useCallback((anyFrozen: boolean) => {
    const frozenGain = frozenGainRef.current;
    const ctx = ctxRef.current;
    if (!frozenGain || !ctx || ctx.state !== 'running') return;
    const target = anyFrozen ? 0.038 : 0;
    rampTo(frozenGain.gain, target, ctx, anyFrozen ? 0.25 : 0.6);
  }, []);

  // ── Effect: boot audio on first user gesture ───────────────────────────────
  useEffect(() => {
    if (reducedMotion) return;

    const boot = () => {
      if (readyRef.current) return;
      const ctx = ensureCtx();
      if (!ctx) return;
      readyRef.current = true;

      // Resume if suspended (required after autoplay policy suspended the context)
      if (ctx.state === 'suspended') {
        ctx.resume().then(() => {
          if (masterRef.current) startAmbient(ctx, masterRef.current);
          scheduleCrackle();
        });
      } else {
        if (masterRef.current) startAmbient(ctx, masterRef.current);
        scheduleCrackle();
      }
    };

    // Any pointer move is enough — no click required
    window.addEventListener('pointermove', boot, { once: true, passive: true });
    window.addEventListener('pointerdown', boot, { once: true, passive: true });
    window.addEventListener('keydown',     boot, { once: true });

    return () => {
      window.removeEventListener('pointermove', boot);
      window.removeEventListener('pointerdown', boot);
      window.removeEventListener('keydown',     boot);
    };
  }, [reducedMotion, ensureCtx, startAmbient, scheduleCrackle]);

  // ── Effect: detect watcher phase transitions → fire event sounds ──────────
  useEffect(() => {
    if (reducedMotion) return;

    const prev = prevPhasesRef.current;
    let anyFrozen = false;

    for (const w of watchers) {
      const prevPhase = prev.get(w.id);

      if (prevPhase !== w.phase) {
        // Transition: materialising → watching
        if (w.phase === 'watching' && prevPhase === 'materialising') {
          playWatcherAppear();
        }
        // Transition: → eyes-linger
        if (w.phase === 'eyes-linger') {
          playEyesLinger();
        }
        prev.set(w.id, w.phase);
      }

      if (w.phase === 'frozen') anyFrozen = true;
    }

    // Clean up stale IDs
    const liveIds = new Set(watchers.map((w) => w.id));
    for (const id of prev.keys()) {
      if (!liveIds.has(id)) prev.delete(id);
    }

    setFrozenLevel(anyFrozen);
  });   // runs every render — watchers change frequently but comparisons are O(n) cheap

  // ── Effect: cleanup on unmount ─────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (crackleTimerRef.current !== null) clearTimeout(crackleTimerRef.current);
      ctxRef.current?.close();
      ctxRef.current = null;
      masterRef.current = null;
      readyRef.current = false;
      startedRef.current = false;
    };
  }, []);
}
