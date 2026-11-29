"use client";

// Shared Hotel Sunnyside shell and page content for the App Router.

import { FormEvent, useEffect, useRef, useState } from "react";

const CSS = `:root { --wall: #cdc7a0; --wall2: #bdb78e; --tile: #e6e2c6; --carpet: #8a8156; --ink: #26241a; --soft: #48452e; --red: #9e1b2a; --red-d: #7a1320; --line: #8f8a63; --dark: #23210f; }
* { box-sizing: border-box; }
::selection { background: var(--red); color: #fff; }
body { margin: 0; font: 16px/1.7 Arial, Helvetica, sans-serif; color: var(--ink);
  background: repeating-linear-gradient(90deg, rgba(60,55,20,.07) 0 2px, transparent 2px 46px), var(--wall); }
/* the building: vignette + a rare, faint light flicker (off for reduced motion) */
body::before { content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 50; background: radial-gradient(ellipse at 50% 30%, transparent 45%, rgba(30,28,5,.4) 100%); }
body::after { content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 51; background: #fffbe0; opacity: 0; animation: buzz 9s infinite; }
@keyframes buzz { 0%, 100% { opacity: 0; } 61% { opacity: 0; } 61.6% { opacity: .05; } 62.4% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { body::after { animation: none; } * { transition: none !important; } }
a { color: inherit; text-decoration: none; }
h1, h2, h3 { line-height: 1.15; margin: 0 0 .6rem; letter-spacing: -.01em; }
.container { max-width: 1080px; margin: 0 auto; padding: 0 1.5rem; }
.narrow { max-width: 700px; }
:focus-visible { outline: 3px solid var(--red); outline-offset: 2px; }
.skip { position: absolute; left: -999px; } .skip:focus { left: 8px; top: 8px; background: #fff; padding: .5rem; z-index: 99; }

/* Header: a ceiling tile */
.navbar { position: sticky; top: 0; z-index: 10; background-color: var(--tile); border-bottom: 3px solid var(--line);
  background-image: linear-gradient(90deg, rgba(0,0,0,.09) 1px, transparent 1px), linear-gradient(rgba(0,0,0,.09) 1px, transparent 1px); background-size: 90px 90px; }
.navbar-inner { max-width: 1080px; margin: 0 auto; padding: .8rem 1.5rem; display: flex; align-items: center; gap: 1.6rem; flex-wrap: wrap; }
.logo { display: flex; align-items: center; gap: .55rem; font-weight: 700; font-size: 1.05rem; letter-spacing: .08em; text-transform: uppercase; }
.logo-mark { display: grid; place-items: center; width: 28px; height: 28px; background: var(--red); color: #f4f0d4; font-size: .95rem; }
.logo.light { color: #e8e3bd; }
.navbar nav { display: flex; gap: 1.3rem; flex: 1; flex-wrap: wrap; }
.navbar nav a { font-size: .92rem; color: var(--soft); padding: .25rem 0; border-bottom: 2px solid transparent; }
.navbar nav a:hover { color: var(--ink); border-color: var(--line); }
.navbar nav a.active { color: var(--red); border-color: var(--red); font-weight: 700; }
.clock-label { font: .78rem/1 "Courier New", monospace; color: var(--soft); letter-spacing: .08em; }
.search { display: flex; align-items: center; gap: .5rem; padding: 0 .7rem; border: 1px solid var(--line); background: #f2eed2; color: var(--soft); }
.search:focus-within { border-color: var(--red); }
.search input { border: 0; background: none; padding: .5rem 0; outline: none; font: inherit; font-size: .9rem; width: 150px; color: var(--ink); }
.profile { position: relative; }
.avatar { display: grid; place-items: center; width: 38px; height: 38px; border: 1px solid var(--line); background: #f2eed2; color: var(--ink); font: inherit; font-weight: 700; cursor: pointer; }
.avatar:hover { background: #fff8d0; }
.dropdown { position: absolute; right: 0; top: 44px; min-width: 170px; background: #f2eed2; border: 1px solid var(--line); box-shadow: 4px 4px 0 rgba(0,0,0,.15); display: flex; flex-direction: column; }
.dropdown[hidden] { display: none; }
.dropdown a, .dropdown button { display: block; padding: .65rem 1rem; border: 0; background: none; text-align: left; cursor: pointer; font: inherit; font-size: .9rem; }
.dropdown a:hover, .dropdown button:hover { background: #fff8d0; }

/* Buttons */
.btn { display: inline-block; padding: .75rem 1.4rem; border: 2px solid var(--ink); font: 700 .92rem Arial, sans-serif; letter-spacing: .04em; cursor: pointer; background: transparent; color: var(--ink); }
.btn.primary { background: var(--red); border-color: var(--red); color: #fff; }
.btn.primary:hover { background: var(--red-d); }
.btn.ghost:hover { background: rgba(0,0,0,.07); }
.btn.dark { background: var(--dark); border-color: var(--dark); color: #f2eed2; }

/* Hero: lit ceiling, everything very normal */
.hero { position: relative; padding: 6.5rem 0 7rem; background:
  radial-gradient(ellipse 380px 70px at 50% 0, #fffdea, transparent 70%),
  linear-gradient(90deg, rgba(0,0,0,.07) 1px, transparent 1px) 0 0 / 120px 120px,
  linear-gradient(rgba(0,0,0,.07) 1px, transparent 1px) 0 0 / 120px 120px, var(--tile); }
.hero::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 34px; background: repeating-linear-gradient(90deg, #7d754c 0 6px, var(--carpet) 6px 12px); }
.eyebrow { display: inline-block; font: .78rem "Courier New", monospace; letter-spacing: .14em; text-transform: uppercase; color: var(--soft); border: 1px solid var(--line); padding: .25rem .7rem; margin-bottom: 1.3rem; }
.hero h1 { font-size: clamp(2.3rem, 6vw, 4rem); font-weight: 700; text-shadow: 2px 0 rgba(158,27,42,.22), -2px 0 rgba(30,100,90,.18); }
.hero p { max-width: 540px; font-size: 1.1rem; color: var(--soft); margin: 1rem 0 2rem; min-height: 3.4em; }
.hero-actions { display: flex; gap: .8rem; flex-wrap: wrap; }

.stats { background: var(--carpet); color: #f4f0d4; border-bottom: 3px solid #6b6340; }
.stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 1rem; padding-top: 1.8rem; padding-bottom: 1.8rem; }
.stats-grid div { display: flex; flex-direction: column; }
.stats-grid strong { font: 700 1.8rem "Courier New", monospace; }
.stats-grid span { font-size: .85rem; opacity: .85; }

.section { padding: 4.5rem 0; }
.section h2 { font-size: 2rem; }
.lead { color: var(--soft); font-size: 1.08rem; margin-bottom: 2.2rem; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 1.2rem; align-items: start; }
.card { background: var(--tile); border: 1px solid var(--line); border-left: 6px solid var(--red); padding: 1.5rem; box-shadow: 4px 4px 0 rgba(0,0,0,.1); }
.card:nth-child(3n+2) { margin-top: 14px; }
.card:nth-child(3n) { margin-top: 5px; }
.card-icon { font: .75rem "Courier New", monospace; letter-spacing: .12em; color: var(--red); margin-bottom: .6rem; }
.card h3 { font-size: 1.1rem; }
.card p { margin: 0; color: var(--soft); font-size: .95rem; }

.cta { background: var(--wall2); border-top: 2px solid var(--line); border-bottom: 2px solid var(--line); padding: 3.2rem 0; }
.cta-inner { display: flex; justify-content: space-between; align-items: center; gap: 2rem; flex-wrap: wrap; }
.cta h2 { font-size: 1.5rem; margin: 0; } .cta p { margin: .3rem 0 0; color: var(--soft); }
.cta form { display: flex; gap: .6rem; flex-wrap: wrap; }
input[type=email], .contact input, .contact textarea { padding: .75rem 1rem; border: 1px solid var(--line); background: #f6f2d8; font: inherit; color: var(--ink); }
.contact { display: flex; flex-direction: column; gap: .9rem; }

.footer { background: var(--dark); color: #e8e3bd; padding-top: 2.6rem; }
.footer-inner { max-width: 1080px; margin: 0 auto; padding: 0 1.5rem 2rem; display: flex; justify-content: space-between; gap: 2rem; flex-wrap: wrap; }
.muted { color: #a9a47f; max-width: 340px; margin-top: .7rem; font-size: .92rem; }
.footer-links { display: flex; gap: 1.3rem; flex-wrap: wrap; font-size: .92rem; color: #cfc9a2; }
.footer-links a:hover { color: #fff; }
.footer-bottom { border-top: 1px solid rgba(255,255,255,.12); padding: 1.1rem 1.5rem; text-align: center; color: #918c68; font: .8rem "Courier New", monospace; }
@media (max-width: 760px) { .hero { padding: 4.5rem 0 5.5rem; } .search { flex: 1; } .search input { width: 100%; } }

html { scroll-behavior: smooth; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
section[id] { scroll-margin-top: 84px; }
.alt { background: rgba(255,255,255,.14); border-top: 2px solid var(--line); border-bottom: 2px solid var(--line); }
`;

const SECTIONS = [
  { title: "Home", id: "home", keywords: ["home", "start", "main", "lobby"] },
  { title: "Rooms", id: "rooms", keywords: ["rooms", "room", "stay", "facilities", "floor plan"] },
  { title: "About", id: "about", keywords: ["about", "history", "team", "company"] },
  { title: "Contact", id: "contact", keywords: ["contact", "help", "support", "reception", "email"] },
];

// These links lead nowhere on purpose: Next.js answers them with a real 404.
const DEAD_ENDS = [
  { title: "Level 1", href: "/level-1" },
  { title: "Exit", href: "/exit" },
];

const STATS = [
  { value: "1,204", label: "Rooms available" },
  { value: "0", label: "Windows" },
  { value: "1", label: "Exit (unmarked)" },
  { value: "24/7", label: "Hours, always" },
];

const ROOMS = [
  { tag: "ROOM 0", title: "The Lobby", text: "Carpeted, humming, and identical to yesterday." },
  { tag: "ROOM 11", title: "Standard Room", text: "Cosy and quiet. We have never had a Room 10." },
  { tag: "HALLWAY", title: "Wellness Walk", text: "Walk as far as you like. The hallway will keep up." },
  { tag: "DESK", title: "Reception", text: "Our staff are always on duty. You may not see them." },
  { tag: "LIGHTING", title: "Ambient Light", text: "Fluorescent and never switched off. Please do not look for the switch." },
  { tag: "PLAN", title: "Floor Plan", text: "Available on request. We recommend not requesting it." },
];

const SUB_NORMAL = "Everything is exactly where you left it. Please stay calm, and please stay here.";
const SUB_IDLE = "We noticed you stopped moving. Are you still there?";

type HotelPage = "home" | "rooms" | "about" | "contact";

export default function HotelSite({ page }: { page: HotelPage }) {
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [checkedIn, setCheckedIn] = useState(false);
  const [sub, setSub] = useState(SUB_NORMAL);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = `Hotel Sunnyside — ${page.charAt(0).toUpperCase()}${page.slice(1)}`;
  }, []);

  // Uncanny touch: if you stop moving, the page notices. It reverts when you move again.
  useEffect(() => {
    let timer = 0;
    const arm = () => {
      setSub(SUB_NORMAL);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setSub(SUB_IDLE), 25000);
    };
    const events = ["pointermove", "keydown", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, arm, { passive: true }));
    arm();
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, arm));
    };
  }, []);

  // Close the profile menu when clicking elsewhere
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    const match = SECTIONS.find(
      (s) => s.title.toLowerCase() === q || s.keywords.some((k) => k.includes(q) || q.includes(k))
    );
    setQuery("");
    if (match) {
      window.location.assign(match.id === "home" ? "/" : `/${match.id}`);
    } else {
      // Full page navigation to a URL that doesn't exist, so the server answers with a real 404
      window.location.assign("/search/" + encodeURIComponent(q));
    }
  };

  const onFormAlert = (message: string) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    alert(message);
    form.reset();
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <a className="skip" href="#main">Skip to content</a>

      <header className="navbar">
        <div className="navbar-inner">
          <a href="/" className="logo"><span className="logo-mark">S</span>Hotel Sunnyside</a>
          <nav aria-label="Main">
            {SECTIONS.map((s) => <a key={s.id} className={(page === s.id || (page === "home" && s.id === "home")) ? "active" : ""} href={s.id === "home" ? "/" : `/${s.id}`}>{s.title}</a>)}
            {DEAD_ENDS.map((d) => <a key={d.href} href={d.href}>{d.title}</a>)}
          </nav>
          <span className="clock-label" aria-label="Local time">11:47 PM</span>
          <form className="search" role="search" onSubmit={onSearch}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" />
            </svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search the building" aria-label="Search" />
          </form>
          <div className="profile" ref={menuRef}>
            <button className="avatar" aria-label="Guest menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
              {checkedIn ? "G" : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
                </svg>
              )}
            </button>
            {menuOpen && (
              <div className="dropdown">
                {checkedIn ? (
                  <>
                    <a href="/profile">Your room</a>
                    <a href="/settings">Preferences</a>
                    <button onClick={() => { setCheckedIn(false); setMenuOpen(false); alert("You may check out any time you like."); }}>Check out</button>
                  </>
                ) : (
                  <button onClick={() => { setCheckedIn(true); setMenuOpen(false); }}>Check in</button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main">
        {page === "home" && <section className="hero" id="home">
          <div className="container">
            <span className="eyebrow">Level 0 · Open 24 hours</span>
            <h1>Welcome back<br />to Hotel Sunnyside.</h1>
            <p>{sub}</p>
            <div className="hero-actions">
              <a className="btn primary" href="/rooms">Enter the lobby</a>
              <a className="btn ghost" href="/contact">Request a room</a>
            </div>
          </div>
        </section>}

        {page === "home" && <section className="stats">
          <div className="container stats-grid">
            {STATS.map((s) => (
              <div key={s.label}><strong>{s.value}</strong><span>{s.label}</span></div>
            ))}
          </div>
        </section>}

        {page === "rooms" && <section className="section" id="rooms">
          <div className="container">
            <h2>A pleasant place to stay</h2>
            <p className="lead">Our facilities are always exactly as you remember them.</p>
            <div className="grid">
              {ROOMS.map((r) => (
                <article className="card" key={r.title}>
                  <div className="card-icon">{r.tag}</div>
                  <h3>{r.title}</h3>
                  <p>{r.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>}

        {page === "about" && <section className="section alt" id="about">
          <div className="container narrow">
            <h2>About Hotel Sunnyside</h2>
            <p className="lead">We have welcomed guests since before the building was finished.</p>
            <p>Our records are very clear about our history and slightly unclear about everything else. Our guests tell us they feel at home almost immediately, and many have difficulty remembering when they arrived.</p>
            <p>If you notice anything unusual, it is almost certainly normal. If you can’t find what you’re looking for, try the search bar. If you can’t find the search bar, please stay where you are.</p>
          </div>
        </section>}

        {page === "home" && <section className="cta">
          <div className="container cta-inner">
            <div>
              <h2>Leave your email at the front desk</h2>
              <p>We’ll write to you when you’ve gone.</p>
            </div>
            <form onSubmit={onFormAlert("Thank you. We already had it.")}>
              <input type="email" placeholder="Email address" aria-label="Email address" required />
              <button className="btn dark" type="submit">Subscribe</button>
            </form>
          </div>
        </section>}

        {page === "contact" && <section className="section" id="contact">
          <div className="container narrow">
            <h2>Contact reception</h2>
            <p className="lead">Dial extension 0. There is no extension 1.</p>
            <form className="contact" onSubmit={onFormAlert("Message received. Please stay by the phone.")}>
              <input placeholder="Your name" aria-label="Your name" required />
              <input type="email" placeholder="Email address" aria-label="Email address" required />
              <textarea placeholder="How can we help?" aria-label="Message" rows={5} required />
              <button className="btn primary" type="submit">Send message</button>
            </form>
          </div>
        </section>}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <div>
            <div className="logo light"><span className="logo-mark">S</span>Hotel Sunnyside</div>
            <p className="muted">Hospitality for guests who intend to stay. Visitors today: 0 (you are not counted).</p>
          </div>
          <div className="footer-links">
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
            <a href="/careers">Careers</a>
            <a href="/level-1">Level 1</a>
            <a href="/exit">Exit</a>
          </div>
        </div>
        <div className="footer-bottom">© 2026 Hotel Sunnyside. You were already a guest.</div>
      </footer>
    </>
  );
}
