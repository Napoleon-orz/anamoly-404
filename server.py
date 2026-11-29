import http.server
import socketserver
import urllib.parse
import os
import sys

PORT = 3000
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

HTML_HOME = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ANOMALY-404 // Atmospheric Listening Post</title>
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
  <link rel="stylesheet" href="/globals.css">
</head>
<body>
  <a href="#main-content" class="skip-link">Skip to main content</a>
  <div class="shell">
    <header class="station-bar">
      <a href="/" class="station-brand">
        <span class="rec-dot" aria-hidden="true"></span>
        <span>ANOMALY-404 // RELAY K-404</span>
      </a>
      <nav class="station-links" aria-label="Primary station channels">
        <a href="/" class="station-link">Station Home (/)</a>
        <a href="/frequencies" class="station-link">Band Plan</a>
        <a href="/archive" class="station-link">Recovered Logs</a>
      </nav>
    </header>

    <main id="main-content">
      <section class="hero" aria-labelledby="home-title">
        <div class="badge-row">
          <span class="status-badge status-badge-live">HTTP 200 · CARRIER LIVE</span>
          <span class="status-badge status-badge-live">108.40 MHz</span>
        </div>
        <h1 id="home-title" class="page-title">Post K-404 · Atmospheric Listening Console</h1>
        <p class="page-lead">
          Welcome back to solid ground. This decommissioned monitoring post tracks active broadcast channels and catches stray dead-air carriers whenever someone follows a broken link.
        </p>
        <div class="escape-bar">
          <a href="/frequencies" class="escape-primary">Open Active Band Plan</a>
          <a href="/archive" class="escape-secondary">Read Recovered Logs</a>
        </div>
      </section>

      <section class="panel" aria-labelledby="channels-title">
        <h2 id="channels-title" class="section-title">Active Station Channels (HTTP 200)</h2>
        <p class="section-subtitle">Every live route currently holding carrier on this relay.</p>
        <ul class="channel-list" style="margin-top: 0.9rem;">
          <li class="channel-card">
            <div class="channel-meta">
              <a href="/" class="nav-link">Station Home (/)</a>
              <span class="channel-freq">108.40 MHz</span>
            </div>
            <p class="nav-hint">Main atmospheric relay console and live transmitter status.</p>
          </li>
          <li class="channel-card">
            <div class="channel-meta">
              <a href="/frequencies" class="nav-link">Active Band Plan (/frequencies)</a>
              <span class="channel-freq">112.80 MHz</span>
            </div>
            <p class="nav-hint">Directory of allocated channels and working routes on this post.</p>
          </li>
          <li class="channel-card">
            <div class="channel-meta">
              <a href="/archive" class="nav-link">Recovered Transmissions (/archive)</a>
              <span class="channel-freq">116.25 MHz</span>
            </div>
            <p class="nav-hint">Night-shift logbook and visitor distress calls left on dead air.</p>
          </li>
        </ul>
      </section>

      <section class="panel" style="margin-top: 1.25rem;" aria-labelledby="probe-title">
        <h2 id="probe-title" class="section-title">Test Unallocated Frequencies (True HTTP 404)</h2>
        <p class="section-subtitle">
          Visit any non-existent path below to inspect the custom 404 receiver, URL-hashed carrier, fuzzy route recovery, and real HTTP 404 document status in DevTools.
        </p>
        <div class="probe-list">
          <a href="/ghost" class="probe-link">/ghost (shallow 404)</a>
          <a href="/deep/lost/page" class="probe-link">/deep/lost/page (nested 404)</a>
          <a href="/freq" class="probe-link">/freq (fuzzy recovery 404)</a>
          <a href="/archives/night-shift" class="probe-link">/archives/night-shift (nested + fuzzy)</a>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <span>POST K-404 · SUB-BAND MONITORING</span>
      <span>CALIBRATION BEACON: 403.10 MHz · HOME: 108.40 MHz</span>
    </footer>
  </div>
</body>
</html>"""

HTML_FREQUENCIES = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Active Band Plan // ANOMALY-404</title>
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
  <link rel="stylesheet" href="/globals.css">
</head>
<body>
  <a href="#main-content" class="skip-link">Skip to main content</a>
  <div class="shell">
    <header class="station-bar">
      <a href="/" class="station-brand">
        <span class="rec-dot" aria-hidden="true"></span>
        <span>ANOMALY-404 // RELAY K-404</span>
      </a>
      <nav class="station-links">
        <a href="/" class="station-link">Station Home (/)</a>
        <a href="/frequencies" class="station-link">Band Plan</a>
        <a href="/archive" class="station-link">Recovered Logs</a>
      </nav>
    </header>
    <main id="main-content">
      <section class="hero">
        <div class="badge-row">
          <span class="status-badge status-badge-live">HTTP 200 · BAND PLAN</span>
          <span class="status-badge status-badge-live">112.80 MHz</span>
        </div>
        <h1 class="page-title">Active Band Plan</h1>
        <p class="page-lead">Allocated channels currently broadcasting on Post K-404. Anything outside these paths resolves with a true HTTP 404 and opens the sub-band receiver.</p>
        <div class="escape-bar">
          <a href="/" class="escape-primary">Return to Station Home (/)</a>
        </div>
      </section>

      <section class="panel">
        <h2 class="section-title">Live Route Directory</h2>
        <ul class="channel-list" style="margin-top: 0.9rem;">
          <li class="channel-card">
            <div class="channel-meta">
              <a href="/" class="nav-link">Station Home — <code>/</code></a>
              <span class="channel-freq">108.40 MHz</span>
            </div>
            <p class="nav-hint">Main atmospheric relay console and live transmitter status.</p>
            <p class="nav-hint">Fuzzy recovery keywords: home, index, main, station, start, console</p>
          </li>
          <li class="channel-card">
            <div class="channel-meta">
              <a href="/frequencies" class="nav-link">Active Band Plan — <code>/frequencies</code></a>
              <span class="channel-freq">112.80 MHz</span>
            </div>
            <p class="nav-hint">Directory of allocated channels and working routes on this post.</p>
            <p class="nav-hint">Fuzzy recovery keywords: freq, frequency, frequencies, band, channel, sitemap, routes</p>
          </li>
          <li class="channel-card">
            <div class="channel-meta">
              <a href="/archive" class="nav-link">Recovered Transmissions — <code>/archive</code></a>
              <span class="channel-freq">116.25 MHz</span>
            </div>
            <p class="nav-hint">Night-shift logbook and visitor distress calls left on dead air.</p>
            <p class="nav-hint">Fuzzy recovery keywords: archive, archives, log, logs, history, transmissions, guestbook</p>
          </li>
        </ul>
      </section>
    </main>
    <footer class="site-footer">
      <span>POST K-404 · SUB-BAND MONITORING</span>
      <span>CALIBRATION BEACON: 403.10 MHz · HOME: 108.40 MHz</span>
    </footer>
  </div>
</body>
</html>"""

HTML_ARCHIVE = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Recovered Logs // ANOMALY-404</title>
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
  <link rel="stylesheet" href="/globals.css">
</head>
<body>
  <a href="#main-content" class="skip-link">Skip to main content</a>
  <div class="shell">
    <header class="station-bar">
      <a href="/" class="station-brand">
        <span class="rec-dot" aria-hidden="true"></span>
        <span>ANOMALY-404 // RELAY K-404</span>
      </a>
      <nav class="station-links">
        <a href="/" class="station-link">Station Home (/)</a>
        <a href="/frequencies" class="station-link">Band Plan</a>
        <a href="/archive" class="station-link">Recovered Logs</a>
      </nav>
    </header>
    <main id="main-content">
      <section class="hero">
        <div class="badge-row">
          <span class="status-badge status-badge-live">HTTP 200 · ARCHIVE</span>
          <span class="status-badge status-badge-live">116.25 MHz</span>
        </div>
        <h1 class="page-title">Recovered Transmissions</h1>
        <p class="page-lead">Station field notes from the final night watch, paired with the visitor tape left by travelers who arrived via dead air.</p>
        <div class="escape-bar">
          <a href="/" class="escape-primary">Return to Station Home (/)</a>
        </div>
      </section>

      <section class="panel" style="margin-bottom: 1.25rem;">
        <h2 class="section-title">Station Shift Notes</h2>
        <ul class="channel-list" style="margin-top: 0.9rem;">
          <li class="channel-card">
            <div class="channel-meta">
              <span class="nav-link">SHIFT-1994-11</span>
              <span class="channel-freq">29 NOV · 02:14 UTC</span>
            </div>
            <p class="nav-hint">North Mast receiver calibrated at 403.10 MHz. Left a low-wattage return beacon running at / so stray browsers always find the doorway.</p>
          </li>
          <li class="channel-card">
            <div class="channel-meta">
              <span class="nav-link">SHIFT-1994-12</span>
              <span class="channel-freq">30 NOV · 04:08 UTC</span>
            </div>
            <p class="nav-hint">Confirmed unallocated sub-band addresses return true status 404 at the edge—no silent 200 masks, no sudden audio spikes.</p>
          </li>
        </ul>
      </section>

      <div id="guestbook-container"></div>
    </main>
    <footer class="site-footer">
      <span>POST K-404 · SUB-BAND MONITORING</span>
      <span>CALIBRATION BEACON: 403.10 MHz · HOME: 108.40 MHz</span>
    </footer>
  </div>
  <script src="/client.js"></script>
</body>
</html>"""

def get_404_html(path):
    safe_path = urllib.parse.quote(path)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>404 · Dead Carrier // ANOMALY-404</title>
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
  <link rel="stylesheet" href="/globals.css">
</head>
<body>
  <a href="#main-content" class="skip-link">Skip to main content</a>
  <div class="shell">
    <header class="station-bar">
      <a href="/" class="station-brand">
        <span class="rec-dot" aria-hidden="true"></span>
        <span>ANOMALY-404 // RELAY K-404</span>
      </a>
      <nav class="station-links" aria-label="Primary station channels">
        <a href="/" class="station-link">Station Home (/)</a>
        <a href="/frequencies" class="station-link">Band Plan</a>
        <a href="/archive" class="station-link">Recovered Logs</a>
      </nav>
    </header>

    <main id="main-content">
      <section class="hero" aria-labelledby="not-found-title">
        <div class="badge-row">
          <span class="status-badge">HTTP 404 · DEAD CARRIER</span>
          <span class="status-badge">SIGNAL UNALLOCATED</span>
        </div>
        <h1 id="not-found-title" class="page-title">Nothing broadcasts on this frequency.</h1>
        <p class="page-lead">
          The URL you opened does not exist on Post K-404—no active transmitter holds this path.
          You can return straight to solid ground below, or sweep the sub-band receiver to catch the stray carrier still drifting here.
        </p>
        <div class="escape-bar">
          <a href="/" class="escape-primary">Return to Station Home (/)</a>
          <a href="/frequencies" class="escape-secondary">Active Band Plan (/frequencies)</a>
          <a href="/archive" class="escape-secondary">Recovered Logs (/archive)</a>
        </div>
      </section>

      <div class="workspace-grid">
        <div id="receiver-container" data-path="{safe_path}"></div>
        <div class="side-stack">
          <div id="recovery-container" data-path="{safe_path}"></div>
          <nav class="nav" aria-label="Ways back from the dead air">
            <a href="/" class="nav-home">Return to the home signal</a>
            <ul class="nav-list">
              <li class="nav-item">
                <a href="/frequencies" class="nav-link">Active Band Plan</a>
                <span class="nav-hint">Directory of allocated channels and working routes on this post.</span>
              </li>
              <li class="nav-item">
                <a href="/archive" class="nav-link">Recovered Transmissions</a>
                <span class="nav-hint">Night-shift logbook and visitor distress calls left on dead air.</span>
              </li>
            </ul>
          </nav>
        </div>
      </div>

      <div class="guestbook-section" id="guestbook-container" data-path="{safe_path}"></div>
    </main>

    <footer class="site-footer">
      <span>POST K-404 · SUB-BAND MONITORING</span>
      <span>CALIBRATION BEACON: 403.10 MHz · HOME: 108.40 MHz</span>
    </footer>
  </div>
  <script src="/client.js"></script>
</body>
</html>"""

class Handler(http.server.BaseHTTPRequestHandler):
    def do_HEAD(self):
        self.handle_request(is_head=True)

    def do_GET(self):
        self.handle_request(is_head=False)

    def handle_request(self, is_head=False):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == '/globals.css':
            css_path = os.path.join(BASE_DIR, 'app', 'globals.css')
            with open(css_path, 'rb') as f:
                content = f.read()
            self.send_response(200)
            self.send_header('Content-Type', 'text/css; charset=utf-8')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            if not is_head:
                self.wfile.write(content)
            return

        if path == '/icon.svg':
            svg_path = os.path.join(BASE_DIR, 'app', 'icon.svg')
            with open(svg_path, 'rb') as f:
                content = f.read()
            self.send_response(200)
            self.send_header('Content-Type', 'image/svg+xml')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            if not is_head:
                self.wfile.write(content)
            return

        if path == '/client.js':
            js_path = os.path.join(BASE_DIR, 'client.js')
            with open(js_path, 'rb') as f:
                content = f.read()
            self.send_response(200)
            self.send_header('Content-Type', 'application/javascript; charset=utf-8')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            if not is_head:
                self.wfile.write(content)
            return

        if path in ['/', '/index.html']:
            content = HTML_HOME.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            if not is_head:
                self.wfile.write(content)
            return

        if path in ['/frequencies', '/frequencies/']:
            content = HTML_FREQUENCIES.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            if not is_head:
                self.wfile.write(content)
            return

        if path in ['/archive', '/archive/']:
            content = HTML_ARCHIVE.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            if not is_head:
                self.wfile.write(content)
            return

        # True HTTP 404 for ANY missing path!
        content = get_404_html(path).encode('utf-8')
        self.send_response(404)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.end_headers()
        if not is_head:
            self.wfile.write(content)

if __name__ == '__main__':
    with socketserver.TCPServer(('127.0.0.1', PORT), Handler) as httpd:
        print(f"ANOMALY-404 Server running at http://localhost:{PORT}")
        sys.stdout.flush()
        httpd.serve_forever()
