# ANOMALY-404 · Post K-404

> **haX.baby 404 Hackathon (Transmission #002)** · World: **FILE 04-A · Haunted ("The Last Transmission")**

**ANOMALY-404** turns every missing URL on the site into an unallocated sub-band frequency on a decommissioned shortwave listening post. Visitors land on a real HTTP `404` page with an unmistakable route back to Station Home (`/`), fuzzy route recovery for typos, and an interactive carrier receiver that decodes a deterministic hidden transmission from the broken URL.

---

## Stack & Project Structure

- **Framework:** Next.js 15 (App Router), React 19, TypeScript (strict mode)
- **Styling:** Custom CSS tokens in [`app/globals.css`](app/globals.css) implementing the Haunted palette (`#12090c`, `#f1e6d6`, `#ff5c61`, `#9dff7a`) with `360px` mobile-first layout and `prefers-reduced-motion` support
- **Audio:** Pure browser Web Audio API synthesizer in [`components/CarrierReceiver.tsx`](components/CarrierReceiver.tsx) (muted by default; zero external audio files)

```text
app/
  layout.tsx            # Shared station header, skip link, footer
  globals.css           # Haunted cabinet palette, responsive & reduced-motion styles
  icon.svg              # SVG favicon (returns 200 OK)
  page.tsx              # / — Station Home (HTTP 200)
  frequencies/page.tsx  # /frequencies — Active Band Plan (HTTP 200)
  archive/page.tsx      # /archive — Recovered Logs & Guestbook (HTTP 200)
  not-found.tsx         # Custom 404 experience (true HTTP 404 for all missing routes)
components/
  CarrierReceiver.tsx   # Interactive shortwave tuner, SVG oscilloscope, Web Audio, secret beacon
  Navigation.tsx        # Plain <a> full-document escape links (works even without JS)
  RecoverySearch.tsx    # Levenshtein URL fuzzy matching ("It knows the way back")
  SignalGuestbook.tsx   # Local station tape guestbook ("Guestbook of the lost")
lib/
  routes.ts             # Active route registry & aliases
  routeMatcher.ts       # Levenshtein distance & segment scoring
  transmissions.ts      # Deterministic path -> frequency & operator fragment mapper
```

---

## How True HTTP 404 Routing Works

- Next.js App Router automatically serves [`app/not-found.tsx`](app/not-found.tsx) with **HTTP status `404`** for any unmatched single-segment (`/ghost`) or nested (`/deep/lost/page`) URL.
- There is no `[...slug]` catch-all route and no redirect to `/404`, preventing accidental `200 OK` or `302` responses.
- Escape links use standard `<a href="/">` elements so exiting the 404 state performs a clean full-document navigation even in a fresh tab with zero browser history or with JavaScript disabled.

---

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for Station Home, or visit any missing path like `/ghost` or `/deep/lost/page`.

For a production build check:

```bash
npm run typecheck
npm run build
npm run start
```

---

## Verification Checklist (Local & Deployed)

Run these checks against your production URL before submission:

```bash
# Expect 200 OK
curl -I https://your-deployed-url.example/
curl -I https://your-deployed-url.example/frequencies

# Expect HTTP 404 (never 200 or 302)
curl -I https://your-deployed-url.example/this-route-does-not-exist
curl -I https://your-deployed-url.example/deep/lost/page
```

Manual browser checks:
1. Open DevTools -> **Network** -> filter by **Doc**, visit `/ghost` and `/deep/lost/page`, hard-reload, and confirm status `404` with zero console errors.
2. Open any escape link in a fresh tab with zero browser history.
3. Verify keyboard-only `Tab` navigation, `ArrowLeft`/`ArrowRight` dial tuning, `K` shortcut for the `403.10 MHz` calibration beacon, `360px` viewport width, and `prefers-reduced-motion`.

---

## Project Story, Asset Credits & AI Disclosure

- **World & Story:** Built under *FILE 04-A (Haunted / The Last Transmission)* as *Post K-404*, an automated atmospheric listening station whose unused addresses still hold faint carrier drift.
- **Third-Party Assets:** Zero external fonts, images, or audio files—UI typography uses system/monospace stacks, graphics are inline SVG, and sound is synthesized live via the browser Web Audio API. Open-source runtime packages: `next`, `react`, `react-dom`, `typescript`.
- **AI Disclosure:** Update this section before submitting to list all AI tools used by your team (e.g., Antigravity / Gemini for Next.js App Router scaffolding, UI architecture, copywriting, and accessibility checks) and what each assisted with.
