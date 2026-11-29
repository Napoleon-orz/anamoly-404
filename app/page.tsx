import { routes } from '@/lib/routes';

const PROBE_PATHS = [
  { path: '/ghost', label: '/ghost (shallow 404)' },
  { path: '/deep/lost/page', label: '/deep/lost/page (nested 404)' },
  { path: '/freq', label: '/freq (fuzzy recovery 404)' },
  { path: '/archives/night-shift', label: '/archives/night-shift (nested + fuzzy)' },
];

export default function HomePage() {
  return (
    <>
      <section className="hero" aria-labelledby="home-title">
        <div className="badge-row">
          <span className="status-badge status-badge-live">HTTP 200 · CARRIER LIVE</span>
          <span className="status-badge status-badge-live">108.40 MHz</span>
        </div>

        <h1 id="home-title" className="page-title">
          Post K-404 · Atmospheric Listening Console
        </h1>

        <p className="page-lead">
          Welcome back to solid ground. This decommissioned monitoring post tracks active broadcast channels and catches stray dead-air carriers whenever someone follows a broken link.
        </p>

        <div className="escape-bar">
          <a href="/frequencies" className="escape-primary">
            Open Active Band Plan
          </a>
          <a href="/archive" className="escape-secondary">
            Read Recovered Logs
          </a>
        </div>
      </section>

      <section className="panel" aria-labelledby="channels-title">
        <h2 id="channels-title" className="section-title">
          Active Station Channels (HTTP 200)
        </h2>
        <p className="section-subtitle">
          Every live route currently holding carrier on this relay.
        </p>

        <ul className="channel-list" style={{ marginTop: '0.9rem' }}>
          {routes.map((route) => (
            <li key={route.path} className="channel-card">
              <div className="channel-meta">
                <a href={route.path} className="nav-link">
                  {route.label} ({route.path})
                </a>
                <span className="channel-freq">{route.frequency}</span>
              </div>
              {route.hint && <p className="nav-hint">{route.hint}</p>}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" style={{ marginTop: '1.25rem' }} aria-labelledby="probe-title">
        <h2 id="probe-title" className="section-title">
          Test Unallocated Frequencies (True HTTP 404)
        </h2>
        <p className="section-subtitle">
          Visit any non-existent path below to inspect the custom 404 receiver, URL-hashed carrier, fuzzy route recovery, and real HTTP 404 document status in DevTools.
        </p>

        <div className="probe-list">
          {PROBE_PATHS.map((probe) => (
            <a key={probe.path} href={probe.path} className="probe-link">
              {probe.label}
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
