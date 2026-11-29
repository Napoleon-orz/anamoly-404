import type { Metadata } from 'next';
import SignalGuestbook from '@/components/SignalGuestbook';

export const metadata: Metadata = {
  title: 'Recovered Logs // ANOMALY-404',
  description: 'Night-shift transmissions and the guestbook of lost travelers.',
};

const ARCHIVED_LOGS = [
  {
    id: 'SHIFT-1994-11',
    stamp: '29 NOV · 02:14 UTC',
    note: 'North Mast receiver calibrated at 403.10 MHz. Left a low-wattage return beacon running at / so stray browsers always find the doorway.',
  },
  {
    id: 'SHIFT-1994-12',
    stamp: '30 NOV · 04:08 UTC',
    note: 'Confirmed unallocated sub-band addresses return true status 404 at the edge—no silent 200 masks, no sudden audio spikes.',
  },
];

export default function ArchivePage() {
  return (
    <>
      <section className="hero" aria-labelledby="archive-title">
        <div className="badge-row">
          <span className="status-badge status-badge-live">HTTP 200 · ARCHIVE</span>
          <span className="status-badge status-badge-live">116.25 MHz</span>
        </div>

        <h1 id="archive-title" className="page-title">
          Recovered Transmissions
        </h1>

        <p className="page-lead">
          Station field notes from the final night watch, paired with the visitor tape left by travelers who arrived via dead air.
        </p>

        <div className="escape-bar">
          <a href="/" className="escape-primary">
            Return to Station Home (/)
          </a>
        </div>
      </section>

      <section className="panel" aria-labelledby="shift-notes-heading" style={{ marginBottom: '1.25rem' }}>
        <h2 id="shift-notes-heading" className="section-title">
          Station Shift Notes
        </h2>
        <ul className="channel-list" style={{ marginTop: '0.9rem' }}>
          {ARCHIVED_LOGS.map((item) => (
            <li key={item.id} className="channel-card">
              <div className="channel-meta">
                <span className="nav-link">{item.id}</span>
                <span className="channel-freq">{item.stamp}</span>
              </div>
              <p className="nav-hint">{item.note}</p>
            </li>
          ))}
        </ul>
      </section>

      <SignalGuestbook defaultPath="/archive" />
    </>
  );
}
