import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'ANOMALY-404 // Atmospheric Listening Post',
  description:
    'Decommissioned shortwave relay K-404. Static, distance, and one signal that still remembers the way back.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <div className="shell">
          <header className="station-bar">
            <a href="/" className="station-brand">
              <span className="rec-dot" aria-hidden="true" />
              <span>ANOMALY-404 // RELAY K-404</span>
            </a>
            <nav className="station-links" aria-label="Primary station channels">
              <a href="/" className="station-link">
                Station Home (/)
              </a>
              <a href="/frequencies" className="station-link">
                Band Plan
              </a>
              <a href="/archive" className="station-link">
                Recovered Logs
              </a>
            </nav>
          </header>

          <main id="main-content">{children}</main>

          <footer className="site-footer">
            <span>POST K-404 · SUB-BAND MONITORING</span>
            <span>CALIBRATION BEACON: 403.10 MHz · HOME: 108.40 MHz</span>
          </footer>
        </div>
      </body>
    </html>
  );
}
