'use client';

import { useEffect, useRef, useState } from 'react';

const LAST_KEY = 'station404:last';
const IDLE_MS = 25_000;
const MAX_WHISPERS = 4;

type Whisper = { id: number; text: string };

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 'S'}`;
}

function describeAgo(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'JUST NOW';
  if (minutes < 60) return `${plural(minutes, 'MINUTE')} AGO`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${plural(hours, 'HOUR')} AGO`;
  return `${plural(Math.floor(hours / 24), 'DAY')} AGO`;
}

function clock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function listenersLabel(seconds: number): string {
  if (seconds < 40) return '1 LISTENER (YOU)';
  if (seconds < 100) return '2 LISTENERS (YOU, ?)';
  return '2 LISTENERS (YOU, CLOSER)';
}

/**
 * Quiet "someone is here" layer. Everything is computed on-device from the page itself
 * (time on page, idle, tab visibility, a note in localStorage). Nothing is sent anywhere.
 */
export default function Presence() {
  const [seconds, setSeconds] = useState<number>(0);
  const [whispers, setWhispers] = useState<Whisper[]>([]);
  const nextId = useRef<number>(1);
  const memoryRan = useRef<boolean>(false);
  const consoleRan = useRef<boolean>(false);
  const secondsRef = useRef<number>(0);

  const whisper = (text: string) => {
    const id = nextId.current;
    nextId.current += 1;
    setWhispers((prev) => {
      if (prev[prev.length - 1]?.text === text) return prev;
      return [...prev, { id, text }].slice(-MAX_WHISPERS);
    });
  };

  // Seconds spent looking at this page (paused while the tab is hidden).
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      secondsRef.current += 1;
      setSeconds(secondsRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // It remembers the last broken address you asked for, on this device only.
  useEffect(() => {
    if (memoryRan.current) return;
    memoryRan.current = true;
    const here = window.location.pathname;
    try {
      const raw = window.localStorage.getItem(LAST_KEY);
      if (raw) {
        const prev = JSON.parse(raw) as { path?: unknown; t?: unknown };
        if (typeof prev.path === 'string' && typeof prev.t === 'number') {
          const ago = describeAgo(Date.now() - prev.t);
          const shown = prev.path.slice(0, 40).toUpperCase();
          whisper(
            prev.path === here
              ? `YOU ASKED FOR THIS ${ago}. YOU ASKED THE SAME WAY.`
              : `${ago} YOU ASKED FOR ${shown}. WE KEPT IT FOR YOU.`,
          );
        }
      }
      window.localStorage.setItem(LAST_KEY, JSON.stringify({ path: here, t: Date.now() }));
    } catch {
      // Storage blocked: the station simply has no memory of you.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Notices when you stop moving, and when you start again.
  useEffect(() => {
    let idle = false;
    let timer = 0;
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        idle = true;
        whisper('YOU HAVE STOPPED MOVING. WE NOTICED.');
      }, IDLE_MS);
    };
    const onActivity = () => {
      if (idle) {
        idle = false;
        whisper('THERE YOU ARE.');
      }
      arm();
    };
    const events = ['pointermove', 'keydown', 'scroll', 'touchstart'] as const;
    for (const name of events) window.addEventListener(name, onActivity, { passive: true });
    arm();
    return () => {
      window.clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, onActivity);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leave the tab and the title changes. Come back and it tells you how long you were gone.
  useEffect(() => {
    let originalTitle = document.title;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) {
        originalTitle = document.title;
        hiddenAt = Date.now();
        document.title = 'come back.';
        return;
      }
      document.title = originalTitle;
      const gone = Math.round((Date.now() - hiddenAt) / 1000);
      if (hiddenAt > 0 && gone >= 3) {
        whisper(`YOU WERE GONE ${plural(gone, 'SECOND')}. WE COUNTED.`);
      }
      hiddenAt = 0;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (hiddenAt > 0) document.title = originalTitle;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // For anyone who opens the console. The way back is spelled out here too.
  useEffect(() => {
    if (consoleRan.current) return;
    consoleRan.current = true;
    console.log(
      '%cYou looked behind the page. Nobody else does.\nThe way back is "/". It has not moved.',
      'color:#ffa94d;font-family:monospace;font-size:13px',
    );
  }, []);

  // Slow milestones. They are honest about the way out.
  useEffect(() => {
    if (seconds === 90) whisper(`YOU HAVE BEEN HERE ${clock(seconds)}. MOST PEOPLE LEAVE BY NOW.`);
    if (seconds === 180) whisper('STILL HERE. GOOD. WE LIKE THAT.');
    if (seconds === 300) whisper('THE WAY HOME HAS NOT MOVED. WE WILL NOT STOP YOU.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds]);

  return (
    <aside className="presence" aria-label="Line status">
      <p className="presence-line">
        <span className="presence-dot" aria-hidden="true" />
        LINE OPEN · {listenersLabel(seconds)} · <span aria-hidden="true">{clock(seconds)}</span>
      </p>
      <div className="presence-whispers" role="status" aria-live="polite">
        {whispers.map((w) => (
          <p key={w.id} className="presence-whisper">
            {w.text}
          </p>
        ))}
      </div>
    </aside>
  );
}
