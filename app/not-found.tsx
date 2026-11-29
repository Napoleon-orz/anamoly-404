import CarrierReceiver from '@/components/CarrierReceiver';
import Navigation from '@/components/Navigation';
import RecoverySearch from '@/components/RecoverySearch';
import SignalGuestbook from '@/components/SignalGuestbook';

export default function NotFound() {
  return (
    <>
      <title>404 · Dead Carrier // ANOMALY-404</title>
      <section className="hero" aria-labelledby="not-found-title">
        <div className="badge-row">
          <span className="status-badge">HTTP 404 · DEAD CARRIER</span>
          <span className="status-badge">SIGNAL UNALLOCATED</span>
        </div>

        <h1 id="not-found-title" className="page-title">
          Nothing broadcasts on this frequency.
        </h1>

        <p className="page-lead">
          The URL you opened does not exist on Post K-404—no active transmitter holds this path.
          You can return straight to solid ground below, or sweep the sub-band receiver to catch the stray carrier still drifting here.
        </p>

        <div className="escape-bar">
          <a href="/" className="escape-primary">
            Return to Station Home (/)
          </a>
          <a href="/frequencies" className="escape-secondary">
            Active Band Plan (/frequencies)
          </a>
          <a href="/archive" className="escape-secondary">
            Recovered Logs (/archive)
          </a>
        </div>
      </section>

      <div className="workspace-grid">
        <CarrierReceiver />

        <div className="side-stack">
          <RecoverySearch />
          <Navigation />
        </div>
      </div>

      <div className="guestbook-section">
        <SignalGuestbook compact />
      </div>
    </>
  );
}
