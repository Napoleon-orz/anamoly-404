'use client';
import { useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { findMatches } from '@/lib/routeMatcher';
export default function RecoverySearch() {
  const pathname = usePathname() ?? '';
  const displayPath = pathname || '/';
  const matches = useMemo(() => findMatches(pathname), [pathname]);
  if (matches.length === 0) {
    return (
      <section className="recovery" aria-live="polite">
        <div className="recovery-path">
          <span className="recovery-path-label">Lost frequency:</span>{' '}
          <code className="recovery-code">{displayPath}</code>
        </div>
        <p className="recovery-empty">Nothing answers on this frequency.</p>
      </section>
    );
  }
  return (
    <section
      className="recovery"
      aria-labelledby="recovery-title"
      aria-live="polite"
    >
      <h2 id="recovery-title" className="recovery-title">
        A faint signal on another frequency
      </h2>
      <div className="recovery-path">
        <span className="recovery-path-label">Lost frequency:</span>{' '}
        <code className="recovery-code">{displayPath}</code>
      </div>
      <p className="recovery-prompt">You may have meant:</p>
      <ul className="recovery-list">
        {matches.map(({ route, score }) => (
          <li key={route.path} className="recovery-item">
            <div className="recovery-row">
              {/* Plain <a> forces a clean document load away from the 404 state. */}
              <a href={route.path} className="recovery-link">
                {route.label}
              </a>
              <span className="recovery-confidence">
                {score >= 0.8 ? 'strong signal' : 'weak signal'}
              </span>
            </div>
            {route.hint && <p className="recovery-hint">{route.hint}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}