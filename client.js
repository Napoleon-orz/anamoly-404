// client.js - Client interaction layer for ANOMALY-404

const BAND_MIN = 403.0;
const BAND_MAX = 406.0;
const BAND_STEP = 0.05;
const CALIBRATION_FREQ = 403.1;
const LOCK_TOLERANCE = 0.051;

const FRAGMENTS = [
  {
    id: 'LOG-04-A',
    callsign: 'RELAY K-404 // NORTH MAST',
    loggedAt: '02:14 UTC',
    bearing: '318 deg NW · Ionospheric scatter',
    operatorNote: 'Tape reel #7 ran out before the morning relief arrived. Whatever URL you dialed was never assigned to a live transmitter—only static kept the slot warm.',
    closingLine: 'If you can read this phosphor trace, the return beacon at 108.40 MHz is still holding.',
  },
  {
    id: 'LOG-04-B',
    callsign: 'BUOY-19 // ESTUARY SUB-BAND',
    loggedAt: '03:41 UTC',
    bearing: '044 deg NE · Low cloud ducting',
    operatorNote: 'The harbor fog swallowed the outer marker hours ago, yet the tape loop still answers wrong turns with a faint 60-cycle hum so nobody drifts past the breakwater.',
    closingLine: 'Step back to Station Home before the carrier fades out completely.',
  },
  {
    id: 'LOG-04-C',
    callsign: 'POST-09 // HIGHLAND REPEATER',
    loggedAt: '01:52 UTC',
    bearing: '205 deg SW · Ridge reflection',
    operatorNote: 'Somebody scratched this dead frequency into the bakelite bezel in pencil. Pages move, towers decommission, and bookmarks rot—the silence stays polite.',
    closingLine: 'Use the band directory below to pick up an active transmission.',
  },
  {
    id: 'LOG-04-D',
    callsign: 'TAPE-11 // NIGHT DESK',
    loggedAt: '04:08 UTC',
    bearing: '112 deg ESE · Groundwave bleed',
    operatorNote: 'We kept one emergency oscillator wired to unused addresses. Nobody lives on this route anymore, only a slow carrier reminding night travelers where the main console sits.',
    closingLine: 'Follow the home signal back to solid ground.',
  },
  {
    id: 'LOG-04-E',
    callsign: 'SUB-BAND // DEAD AIR ARCHIVE',
    loggedAt: '00:39 UTC',
    bearing: '271 deg W · Atmospheric drift',
    operatorNote: 'Every mistyped path creates a brief ghost carrier between stations. You caught the echo just before squelch closed the circuit for good.',
    closingLine: 'All working channels remain live on the main dial.',
  },
  {
    id: 'LOG-04-F',
    callsign: 'NIGHT-SHIFT // MONITOR B',
    loggedAt: '03:03 UTC',
    bearing: '009 deg N · Polar skip',
    operatorNote: 'Coffee went cold around midnight. Only the red recording lamp and this stray unallocated address stayed awake. Nothing here is broken on your end—the route simply never existed.',
    closingLine: 'Head back to Station Home whenever you are ready.',
  },
];

const CALIBRATION_SECRET = {
  frequency: CALIBRATION_FREQ,
  code: 'MORSE // K-4-0-4',
  morse: '-.-  ....-  -----  ....-',
  title: 'Night Operator Calibration Memo (Unlisted)',
  body: 'You swept all the way down to the bottom guard-band at 403.10 MHz. Before locking the cabinet in 1994, the last engineer left a note inside the chassis: "When someone gets lost on dead air, never trap them in the dark. Leave the porch light on at /."',
};

const ROUTES = [
  {
    path: '/',
    label: 'Station Home',
    hint: 'Tune back to the last living frequency.',
    aliases: ['home', 'index', 'main', 'station', 'start', 'console'],
  },
  {
    path: '/frequencies',
    label: 'Active Band Plan',
    hint: 'Directory of allocated channels and working routes on this post.',
    aliases: ['freq', 'frequency', 'frequencies', 'band', 'bands', 'channel', 'channels', 'map', 'sitemap', 'routes'],
  },
  {
    path: '/archive',
    label: 'Recovered Transmissions',
    hint: 'Night-shift logbook and visitor distress calls left on dead air.',
    aliases: ['archive', 'archives', 'log', 'logs', 'history', 'transmissions', 'transmission', 'guestbook', 'notes'],
  },
];

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: a.length + 1 }, (_, i) => i);
  let curr = new Array(a.length + 1);
  for (let j = 1; j <= b.length; j++) {
    curr[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[i] = Math.min(prev[i] + 1, curr[i - 1] + 1, prev[i - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[a.length];
}

function findMatches(rawPath) {
  const clean = rawPath.replace(/^\/+|\/+$/g, '').toLowerCase().split('/');
  const inputWords = clean.filter(Boolean);
  if (!inputWords.length) return [];
  const matches = [];

  for (const r of ROUTES) {
    let best = 0;
    const candidates = [r.path.replace(/^\/+/, ''), r.label.toLowerCase(), ...(r.aliases || [])];
    for (const w of inputWords) {
      for (const c of candidates) {
        if (!c) continue;
        const dist = levenshtein(w, c);
        const maxLen = Math.max(w.length, c.length);
        const sim = 1 - dist / maxLen;
        if (sim > best) best = sim;
      }
    }
    if (best >= 0.45) {
      matches.push({ route: r, score: best });
    }
  }
  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, 3);
}

function hashPath(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getTransmission(path) {
  const p = path || window.location.pathname || '/dead-air';
  const h = hashPath(p);
  const slot = h % 47;
  const targetFreq = Number((403.5 + slot * BAND_STEP).toFixed(2));
  const startFreq = targetFreq >= 404.6 ? 403.85 : 405.35;
  const fragment = FRAGMENTS[h % FRAGMENTS.length];
  return { targetFreq, startFreq, fragment };
}

// Render Recovery Search
function initRecovery() {
  const container = document.getElementById('recovery-container');
  if (!container) return;
  const path = container.getAttribute('data-path') || window.location.pathname;
  const matches = findMatches(path);

  if (matches.length === 0) {
    container.innerHTML = `
      <section class="recovery" aria-live="polite">
        <div class="recovery-path">
          <span class="recovery-path-label">Lost frequency:</span>
          <code class="recovery-code">${escapeHtml(path)}</code>
        </div>
        <p class="recovery-empty">Nothing answers on this frequency.</p>
      </section>
    `;
    return;
  }

  container.innerHTML = `
    <section class="recovery" aria-labelledby="recovery-title" aria-live="polite">
      <h2 id="recovery-title" class="recovery-title">A faint signal on another frequency</h2>
      <div class="recovery-path">
        <span class="recovery-path-label">Lost frequency:</span>
        <code class="recovery-code">${escapeHtml(path)}</code>
      </div>
      <p class="recovery-prompt">You may have meant:</p>
      <ul class="recovery-list">
        ${matches
          .map(
            (m) => `
          <li class="recovery-item">
            <div class="recovery-row">
              <a href="${m.route.path}" class="recovery-link">${escapeHtml(m.route.label)}</a>
              <span class="recovery-confidence">${m.score >= 0.8 ? 'strong signal' : 'weak signal'}</span>
            </div>
            ${m.route.hint ? `<p class="recovery-hint">${escapeHtml(m.route.hint)}</p>` : ''}
          </li>
        `
          )
          .join('')}
      </ul>
    </section>
  `;
}

// Render Guestbook
function initGuestbook() {
  const container = document.getElementById('guestbook-container');
  if (!container) return;
  const path = container.getAttribute('data-path') || window.location.pathname;
  const STORAGE_KEY = 'anomaly404_guestbook_v1';
  let entries = [
    { id: '1', callsign: 'OP-NORTH', lostPath: '/weather/harbor', message: 'Followed an expired bookmark into the mist. Home beacon still crisp.', timestamp: '02:11 UTC' },
    { id: '2', callsign: 'UNIT-07', lostPath: '/old/pricing/v1', message: 'Swept down to 403.10 MHz and found the 1994 bench memo.', timestamp: '03:49 UTC' },
    { id: '3', callsign: 'DRIFTER', lostPath: '/deep/lost/page', message: 'Quiet cabinet, good static, clean exit back to /. Leaving the lamp on.', timestamp: '04:15 UTC' },
  ];

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) entries = JSON.parse(raw);
  } catch (e) {}

  function render() {
    container.innerHTML = `
      <section class="guestbook" aria-labelledby="guestbook-heading">
        <div class="guestbook-header">
          <h2 id="guestbook-heading" class="section-title">Guestbook of the Lost</h2>
          <p class="section-subtitle">Leave a short chalk mark on the local station tape for the next traveler who drifts onto dead air.</p>
        </div>
        <form class="guestbook-form" id="guestbook-form">
          <div class="guestbook-fields">
            <label class="field">
              <span class="field-label">Callsign</span>
              <input type="text" id="gb-callsign" maxlength="18" placeholder="e.g. ROVER-4" class="field-input">
            </label>
            <label class="field field-grow">
              <span class="field-label">Note for the next visitor</span>
              <input type="text" id="gb-msg" required maxlength="140" placeholder="Left a beacon on at the corner..." class="field-input">
            </label>
          </div>
          <div class="guestbook-submit-row">
            <button type="submit" class="dial-btn dial-btn-accent">Record on Tape</button>
            <span class="saved-notice" id="gb-status"></span>
          </div>
        </form>
        <ul class="guestbook-list">
          ${entries
            .slice(0, 5)
            .map(
              (e) => `
            <li class="guestbook-item">
              <div class="guestbook-meta">
                <span class="guestbook-callsign">${escapeHtml(e.callsign)}</span>
                <code class="guestbook-path">${escapeHtml(e.lostPath)}</code>
                <span class="guestbook-time">${escapeHtml(e.timestamp)}</span>
              </div>
              <p class="guestbook-msg">${escapeHtml(e.message)}</p>
            </li>
          `
            )
            .join('')}
        </ul>
      </section>
    `;

    document.getElementById('guestbook-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const callInput = document.getElementById('gb-callsign');
      const msgInput = document.getElementById('gb-msg');
      const msg = msgInput.value.trim();
      if (!msg) return;
      const call = (callInput.value.trim() || 'ANON-LISTENER').toUpperCase().slice(0, 18);
      const now = new Date();
      const time = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')} UTC`;
      entries.unshift({ id: String(Date.now()), callsign: call, lostPath: path, message: msg, timestamp: time });
      entries = entries.slice(0, 12);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); } catch(e) {}
      render();
      const st = document.getElementById('gb-status');
      if (st) st.textContent = 'Note recorded on the local station tape.';
    });
  }

  render();
}

// Carrier Receiver implementation
function initReceiver() {
  const container = document.getElementById('receiver-container');
  if (!container) return;
  const path = container.getAttribute('data-path') || window.location.pathname;
  const { targetFreq, startFreq, fragment } = getTransmission(path);
  let freq = startFreq;
  let soundOn = false;
  let audioCtx = null;
  let noiseGain = null;
  let carrierGain = null;
  let carrierOsc = null;

  function clamp(v) {
    return Number((Math.round(Math.min(BAND_MAX, Math.max(BAND_MIN, v)) / BAND_STEP) * BAND_STEP).toFixed(2));
  }

  function render() {
    const distance = Math.abs(freq - targetFreq);
    const proximity = Math.max(0, Math.min(1, 1 - distance / 1.4));
    const isLocked = distance <= LOCK_TOLERANCE;
    const isCalibration = Math.abs(freq - CALIBRATION_FREQ) <= 0.01;
    const signalPercent = isCalibration ? 100 : Math.round(proximity * 100);

    const scalePercent = ((freq - BAND_MIN) / (BAND_MAX - BAND_MIN)) * 100;
    const wearPercent = ((targetFreq - BAND_MIN) / (BAND_MAX - BAND_MIN)) * 100;

    const statusText = isCalibration ? 'CALIBRATION BEACON' : isLocked ? 'CARRIER LOCKED' : proximity >= 0.72 ? 'SIGNAL NEARBY' : 'DEAD AIR STATIC';

    // SVG wave
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const norm = i / 40;
      const x = norm * 420;
      const env = Math.sin(norm * Math.PI);
      const amp = isLocked || isCalibration ? 24 : 4 + proximity * 18;
      const cycles = isCalibration ? 6 : isLocked ? 3.2 : 2.2 + (1 - proximity) * 2;
      const y = 42 + Math.sin(norm * Math.PI * 2 * cycles) * amp * env;
      points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }

    container.innerHTML = `
      <section class="cabinet" aria-labelledby="receiver-heading">
        <div class="cabinet-header">
          <div class="cabinet-title-group">
            <span class="rec-dot ${isLocked || isCalibration ? 'rec-dot-locked' : ''}"></span>
            <h2 id="receiver-heading" class="cabinet-heading">Sub-Band Carrier Receiver</h2>
          </div>
          <button type="button" class="sound-toggle ${soundOn ? 'sound-toggle-on' : ''}" id="sound-btn">
            ${soundOn ? 'Audio: Live Static (Mute)' : 'Audio: Muted (Enable)'}
          </button>
        </div>

        <div class="readout-grid">
          <div class="readout-cell">
            <span class="readout-label">Tuned Frequency</span>
            <span class="readout-freq">${freq.toFixed(2)} MHz</span>
          </div>
          <div class="readout-cell">
            <span class="readout-label">Signal Strength</span>
            <span class="readout-meter-value">${signalPercent}%</span>
          </div>
          <div class="readout-cell">
            <span class="readout-label">Receiver State</span>
            <span class="readout-status ${isLocked || isCalibration ? 'status-locked' : 'status-static'}">${statusText}</span>
          </div>
        </div>

        <div class="scope-frame">
          <svg class="scope-svg" viewBox="0 0 420 84" preserveAspectRatio="none">
            <line x1="0" y1="42" x2="420" y2="42" class="scope-axis" />
            <path d="${points.join(' ')}" class="scope-wave ${isLocked || isCalibration ? 'scope-wave-locked' : ''}" />
          </svg>
          <div class="scope-caption">
            <span>BAND 403.00–406.00 MHz</span>
            <span>${isLocked ? 'LOCKED · ' + fragment.id : isCalibration ? 'BEACON · 403.10 MHz' : 'SWEEP FOR CARRIER'}</span>
          </div>
        </div>

        <div class="dial-section">
          <div class="dial-scale">
            <div class="dial-ticks">
              <span>403.0</span><span>404.0</span><span>405.0</span><span>406.0</span>
            </div>
            <div class="dial-track">
              <div class="dial-wear-mark" style="left: ${wearPercent}%" title="Worn groove on the tuning bezel"></div>
              <div class="dial-needle" style="left: ${scalePercent}%"></div>
            </div>
          </div>

          <input type="range" min="${BAND_MIN}" max="${BAND_MAX}" step="${BAND_STEP}" value="${freq}" class="dial-slider" id="dial-slider">

          <div class="dial-controls">
            <div class="dial-step-group">
              <button type="button" class="dial-btn" id="step-down-lg">-0.25</button>
              <button type="button" class="dial-btn" id="step-down-sm">-0.05</button>
              <button type="button" class="dial-btn" id="step-up-sm">+0.05</button>
              <button type="button" class="dial-btn" id="step-up-lg">+0.25</button>
            </div>
            <button type="button" class="dial-btn dial-btn-accent" id="auto-lock-btn">Auto-Lock Carrier</button>
          </div>

          <p class="dial-hint">
            Look for the worn phosphor mark along the scale, or press <kbd class="kbd">K</kbd> for the guard-band calibration beacon (403.10 MHz).
          </p>
        </div>

        ${
          isLocked
            ? `
          <article class="intercept-card">
            <header class="intercept-head">
              <div>
                <span class="intercept-badge">RECOVERED TRANSMISSION · ${fragment.id}</span>
                <h3 class="intercept-callsign">${fragment.callsign}</h3>
              </div>
              <span class="intercept-meta">${freq.toFixed(2)} MHz · ${fragment.loggedAt}</span>
            </header>
            <dl class="intercept-specs">
              <div><dt>Lost Address</dt><dd><code>${escapeHtml(path)}</code></dd></div>
              <div><dt>Signal Bearing</dt><dd>${fragment.bearing}</dd></div>
            </dl>
            <p class="intercept-body">${fragment.operatorNote}</p>
            <p class="intercept-closing">${fragment.closingLine}</p>
            <footer class="intercept-actions">
              <a href="/" class="escape-primary">Return to Station Home (/)</a>
              <button type="button" class="dial-btn" id="copy-btn">Copy Intercept Card</button>
            </footer>
          </article>
        `
            : ''
        }

        ${
          isCalibration
            ? `
          <article class="intercept-card intercept-card-secret">
            <header class="intercept-head">
              <div>
                <span class="intercept-badge">${CALIBRATION_SECRET.code}</span>
                <h3 class="intercept-callsign">${CALIBRATION_SECRET.title}</h3>
              </div>
              <span class="intercept-meta">403.10 MHz</span>
            </header>
            <p class="morse-line">${CALIBRATION_SECRET.morse}</p>
            <p class="intercept-body">${CALIBRATION_SECRET.body}</p>
            <footer class="intercept-actions">
              <a href="/" class="escape-primary">Follow Porch Light Home (/)</a>
              <button type="button" class="dial-btn" id="jump-target-btn">Jump to ${targetFreq.toFixed(2)} MHz</button>
            </footer>
          </article>
        `
            : ''
        }
      </section>
    `;

    // Bind event handlers
    document.getElementById('dial-slider').addEventListener('input', (e) => {
      freq = clamp(parseFloat(e.target.value));
      updateAudio();
      render();
    });
    document.getElementById('step-down-lg').addEventListener('click', () => { freq = clamp(freq - 0.25); updateAudio(); render(); });
    document.getElementById('step-down-sm').addEventListener('click', () => { freq = clamp(freq - 0.05); updateAudio(); render(); });
    document.getElementById('step-up-sm').addEventListener('click', () => { freq = clamp(freq + 0.05); updateAudio(); render(); });
    document.getElementById('step-up-lg').addEventListener('click', () => { freq = clamp(freq + 0.25); updateAudio(); render(); });
    document.getElementById('auto-lock-btn').addEventListener('click', () => { freq = targetFreq; updateAudio(); render(); });
    document.getElementById('sound-btn').addEventListener('click', toggleSound);

    const copyBtn = document.getElementById('copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(`ANOMALY-404 // SIGNAL INTERCEPT\nLost: ${path}\nFreq: ${freq.toFixed(2)} MHz\nCall: ${fragment.callsign}\nMsg: ${fragment.operatorNote}`);
        copyBtn.textContent = 'Copied!';
        setTimeout(() => { if (copyBtn) copyBtn.textContent = 'Copy Intercept Card'; }, 2000);
      });
    }

    const jumpBtn = document.getElementById('jump-target-btn');
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => { freq = targetFreq; updateAudio(); render(); });
    }
  }

  function updateAudio() {
    if (!audioCtx || !soundOn) return;
    const distance = Math.abs(freq - targetFreq);
    const proximity = Math.max(0, Math.min(1, 1 - distance / 1.4));
    const isLocked = distance <= LOCK_TOLERANCE;
    const isCalibration = Math.abs(freq - CALIBRATION_FREQ) <= 0.01;
    const now = audioCtx.currentTime;
    const staticLvl = isLocked || isCalibration ? 0.012 : 0.045 * (1 - proximity * 0.72);
    const toneLvl = isCalibration ? 0.05 : isLocked ? 0.045 : proximity * 0.025;
    const toneFreq = isCalibration ? 528 : isLocked ? 432 : 340 + proximity * 92;
    noiseGain.gain.setTargetAtTime(staticLvl, now, 0.08);
    carrierGain.gain.setTargetAtTime(toneLvl, now, 0.08);
    carrierOsc.frequency.setTargetAtTime(toneFreq, now, 0.08);
  }

  function toggleSound() {
    if (soundOn) {
      soundOn = false;
      if (noiseGain) noiseGain.gain.value = 0;
      if (carrierGain) carrierGain.gain.value = 0;
      render();
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!audioCtx) {
        audioCtx = new AudioCtx();
        const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < data.length; i++) {
          data[i] = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
          last = data[i];
          data[i] *= 2.4;
        }
        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 950;
        noiseGain = audioCtx.createGain();
        noiseGain.gain.value = 0;
        src.connect(bp).connect(noiseGain).connect(audioCtx.destination);
        src.start();

        carrierOsc = audioCtx.createOscillator();
        carrierOsc.type = 'sine';
        carrierGain = audioCtx.createGain();
        carrierGain.gain.value = 0;
        carrierOsc.connect(carrierGain).connect(audioCtx.destination);
        carrierOsc.start();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      soundOn = true;
      updateAudio();
      render();
    } catch (e) {
      soundOn = false;
    }
  }

  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'k' || e.key === 'K') {
      freq = CALIBRATION_FREQ;
      updateAudio();
      render();
    }
  });

  render();
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
}

document.addEventListener('DOMContentLoaded', () => {
  initRecovery();
  initReceiver();
  initGuestbook();
});
