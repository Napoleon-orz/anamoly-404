'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { usePathname } from 'next/navigation';

export type LogEntry = {
  id: string;
  callsign: string;
  lostPath: string;
  message: string;
  timestamp: string;
};

const STORAGE_KEY = 'anomaly404_guestbook_v1';

const SEED_ENTRIES: LogEntry[] = [
  {
    id: 'seed-1',
    callsign: 'OP-NORTH',
    lostPath: '/weather/harbor',
    message: 'Followed an expired bookmark into the mist. Home beacon still crisp.',
    timestamp: '02:11 UTC',
  },
  {
    id: 'seed-2',
    callsign: 'UNIT-07',
    lostPath: '/old/pricing/v1',
    message: 'Swept down to 403.10 MHz and found the 1994 bench memo.',
    timestamp: '03:49 UTC',
  },
  {
    id: 'seed-3',
    callsign: 'DRIFTER',
    lostPath: '/deep/lost/page',
    message: 'Quiet cabinet, good static, clean exit back to /. Leaving the lamp on.',
    timestamp: '04:15 UTC',
  },
];

type Props = {
  defaultPath?: string;
  compact?: boolean;
};

export default function SignalGuestbook({ defaultPath, compact = false }: Props) {
  const pathname = usePathname();
  const activePath = defaultPath ?? (pathname || '/dead-air');
  const [entries, setEntries] = useState<LogEntry[]>(SEED_ENTRIES);
  const [callsign, setCallsign] = useState('');
  const [message, setMessage] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as LogEntry[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        setEntries(parsed);
      }
    } catch {
      // Ignore malformed localStorage entries.
    }
  }, []);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanMsg = message.trim();
    if (!cleanMsg) return;

    const cleanCall = (callsign.trim() || 'ANON-LISTENER').toUpperCase().slice(0, 18);
    const now = new Date();
    const hh = String(now.getUTCHours()).padStart(2, '0');
    const mm = String(now.getUTCMinutes()).padStart(2, '0');

    const newEntry: LogEntry = {
      id: `user-${Date.now()}`,
      callsign: cleanCall,
      lostPath: activePath,
      message: cleanMsg.slice(0, 140),
      timestamp: `${hh}:${mm} UTC`,
    };

    const next = [newEntry, ...entries].slice(0, 12);
    setEntries(next);
    setCallsign('');
    setMessage('');
    setSavedNotice('Note recorded on the local station tape.');

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors.
    }
  };

  const visibleEntries = compact ? entries.slice(0, 3) : entries;

  return (
    <section className="guestbook" aria-labelledby="guestbook-heading">
      <div className="guestbook-header">
        <div>
          <h2 id="guestbook-heading" className="section-title">
            Guestbook of the Lost
          </h2>
          <p className="section-subtitle">
            Leave a short chalk mark on the local station tape for the next traveler who drifts onto dead air.
          </p>
        </div>
      </div>

      <form className="guestbook-form" onSubmit={handleSubmit}>
        <div className="guestbook-fields">
          <label className="field">
            <span className="field-label">Callsign</span>
            <input
              type="text"
              maxLength={18}
              value={callsign}
              onChange={(e) => setCallsign(e.target.value)}
              placeholder="e.g. ROVER-4"
              className="field-input"
            />
          </label>

          <label className="field field-grow">
            <span className="field-label">Note for the next visitor</span>
            <input
              type="text"
              required
              maxLength={140}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Left a beacon on at the corner..."
              className="field-input"
            />
          </label>
        </div>

        <div className="guestbook-submit-row">
          <button type="submit" className="dial-btn dial-btn-accent">
            Record on Tape
          </button>
          {savedNotice && (
            <span className="saved-notice" role="status">
              {savedNotice}
            </span>
          )}
        </div>
      </form>

      <ul className="guestbook-list">
        {visibleEntries.map((entry) => (
          <li key={entry.id} className="guestbook-item">
            <div className="guestbook-meta">
              <span className="guestbook-callsign">{entry.callsign}</span>
              <code className="guestbook-path">{entry.lostPath}</code>
              <span className="guestbook-time">{entry.timestamp}</span>
            </div>
            <p className="guestbook-msg">{entry.message}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
