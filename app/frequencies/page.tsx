import type { Metadata } from 'next';
import { routes } from '@/lib/routes';

export const metadata: Metadata = {
  title: 'Active Band Plan // ANOMALY-404',
  description: 'Allocated working routes and transmitter frequencies on Post K-404.',
};

export default function FrequenciesPage() {
  return (
    <>
      <section className="hero" aria-labelledby="freq-title">
        <div className="badge-row">
          <span className="status-badge status-badge-live">HTTP 200 · BAND PLAN</span>
          <span className="status-badge status-badge-live">112.80 MHz</span>
        </div>

        <h1 id="freq-title" className="page-title">
          Active Band Plan
        </h1>

        <p className="page-lead">
          Allocated channels currently broadcasting on Post K-404. Anything outside these paths resolves with a true HTTP 404 and opens the sub-band receiver.
        </p>

        <div className="escape-bar">
          <a href="/" className="escape-primary">
            Return to Station Home (/)
          </a>
        </div>
      </section>

      <section className="panel" aria-labelledby="directory-heading">
        <h2 id="directory-heading" className="section-title">
          Live Route Directory
        </h2>

        <ul className="channel-list" style={{ marginTop: '0.9rem' }}>
          {routes.map((route) => (
            <li key={route.path} className="channel-card">
              <div className="channel-meta">
                <a href={route.path} className="nav-link">
                  {route.label} — <code>{route.path}</code>
                </a>
                <span className="channel-freq">{route.frequency}</span>
              </div>
              {route.hint && <p className="nav-hint">{route.hint}</p>}
              {route.aliases && route.aliases.length > 0 && (
                <p className="nav-hint">
                  Fuzzy recovery keywords: {route.aliases.join(', ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
