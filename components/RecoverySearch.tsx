'use client';

import { useMemo } from 'react';
import { useRequestedPath } from '@/lib/useRequestedPath';
import { findMatches } from '@/lib/routeMatcher';

export default function RecoverySearch() {
  const pathname = useRequestedPath();
  const displayPath = pathname || '/';

  const matches = useMemo(() => findMatches(pathname), [pathname]);

  if (matches.length === 0) {
    return (
      <section className="recovery recovery--empty" aria-live="polite">
        <div className="recovery-intro">
          <div className="recovery-path">
            <span className="recovery-path-label">Lost frequency:</span>{' '}
            <code className="recovery-code">{displayPath}</code>
          </div>
          <p className="recovery-empty">Nothing answers on this frequency. Nothing answered last time either.</p>
        </div>
      </section>
    );
  }

  return (
    <section
      className="recovery"
      aria-labelledby="recovery-title"
      aria-live="polite"
    >
      <div className="recovery-intro">
        <h2 id="recovery-title" className="recovery-title">
          Something answered. It sounded like you.
        </h2>
        <div className="recovery-path">
          <span className="recovery-path-label">Lost frequency:</span>{' '}
          <code className="recovery-code">{displayPath}</code>
        </div>
        <p className="recovery-prompt">You may have meant one of these. We will not tell anyone you got lost:</p>
      </div>

      <ul className="recovery-list">
        {matches.map(({ route, score }) => {
          const isStrong = score >= 0.8;
          return (
            <li key={route.path} className="recovery-item">
              <div className="recovery-row">
                {/* Plain <a> forces a clean document load away from the 404 state. */}
                <a href={route.path} className="recovery-link">
                  {route.label}
                </a>
                <span
                  className={
                    isStrong
                      ? 'recovery-confidence recovery-confidence--strong'
                      : 'recovery-confidence'
                  }
                >
                  {isStrong ? 'it heard you' : 'faint'}
                </span>
              </div>
              {route.hint && <p className="recovery-hint">{route.hint}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}