# Station 404 · Dead Air

An interactive, horror-flavoured 404 page. Instead of a plain "page not found", the visitor lands on a broken radio receiver. They tune a frequency dial and a decoding-key dial to pull a hidden message out of static. Small watchers lurk at the edges of the screen. The message ends with a way home.

The whole experience lives in one client component: `components/InteractiveElements.tsx`.

---

## Contents

1. [How the page works](#how-the-page-works)
2. [Feature reference](#feature-reference)
3. [Accessibility and reduced motion](#accessibility-and-reduced-motion)
4. [Files this component depends on](#files-this-component-depends-on)
5. [Tunable constants](#tunable-constants)
6. [Usage](#usage)
7. [Changelog](#changelog)

---

## How the page works

1. The visitor hits a URL that doesn't exist. The component reads the requested path.
2. That path is turned into a **target frequency** (somewhere on the 30–50 MHz dial) and a **true key** (1–25). The same missing URL always gives the same puzzle.
3. The visitor tunes the **frequency dial** until the signal strength rises. Static garbles the text while the signal is weak.
4. Once the signal is strong, the visitor adjusts the **decoding key** until the numbers resolve into readable text.
5. When the signal is locked **and** the key is correct, the message is revealed and a **Go home** link appears.
6. Impatient visitors can press **Show me the message** to skip the puzzle.

---

## Feature reference

### 1. Per-URL puzzle

| Item | Behaviour |
|---|---|
| Target frequency | Derived from the requested path via `pathToFrequency(pathname)` |
| True key | Derived from the path via `pathToKey(pathname)` (range 1–25) |
| Starting frequency | `45.2` MHz if the target is below 40, otherwise `34.8` MHz, so you always start on the far side of the target |
| Path source | `useRequestedPath()` |

Different broken URLs get different puzzles. The same URL always gets the same one.

### 2. Tuning dial (frequency)

- A range slider from **30.0 to 50.0 MHz** in **0.1 MHz** steps. Values are snapped to one decimal place.
- A live **numeric readout** shows the current frequency (e.g. `45.2 MHz`).
- A **scale** with 21 tick marks (30 to 50) and a moving **needle**, positioned from the `--freq-pct` CSS variable.
- **Needle drift:** the dial wobbles slightly (about ±0.05 MHz on a 12-second sine cycle) through the `--drift-mhz` CSS variable, so the receiver feels unsteady. Drift pauses while the visitor is dragging the dial, and is turned off entirely under reduced motion.

### 3. Signal-strength meter

- `signalStrength(freq, targetFreq)` returns a value from 0 to 1.
- The meter bar fills to that percentage.

| Strength | State | Label |
|---|---|---|
| below 0.85 | weak | `weak signal` |
| 0.85 or more | strong | `strong signal` |
| 1 or more | locked | `clear` |

- The meter is exposed as `role="meter"` with `aria-valuenow` and a text value.

### 4. Decoding key dial

- A second slider from **1 to 25**.
- It only matters once the signal is **strong**. Moving it in static shows the operator note *"the key does nothing in static."*
- **Cheat guard:** while the signal is not yet locked, if the key slider happens to sit on the correct key, the page quietly displays a different key, `(trueKey % 25) + 1`. A visitor therefore can't land on the key first and then only tune the frequency. They must lock the frequency before the right key counts.
- Unlocking requires both **signal locked** and **key correct**.
- A hint under the slider reads: *"The first group is the key. Whoever sent it wanted you to have it."*

### 5. The broadcast (numbers-station display)

- The message is built by `buildMessage(pathname, visit, hour)`. It changes with the **path**, the **visit count** and the **hour of day**.
- Each line is encoded with the true key (`encodeMessage`) into groups of digits, shown like a numbers-station broadcast.
- The **first digit group is the key hint**, and it is styled and linked to the hint text for screen readers. The remaining groups are the cipher text.
- A faint margin whisper reads *"do not read the numbers aloud."*

### 6. Static garbling (weak signal)

- While the signal is not strong, each line is replaced by glyph noise (`# % ▒ / \ ? _ +`).
- The noise is deterministic per character (`hashString`), so it doesn't flicker randomly.
- Once the signal is strong, lines are shown through `resolveWithNoise`, which resolves them toward readable text according to how close your current key guess is.

### 7. Ghost words

- Every **7th tick** of a 1.5-second timer (about every 10 seconds), one garbled line briefly contains a hidden word for one tick (about 1.5 seconds).
- Possible words: `BEHIND`, `LISTEN`, `STILL HERE`, `WE SEE`, `CLOSER`, `STAY`.
- Ghost words only appear while the page is unsolved, the signal is not strong, and motion is allowed.
- The timer pauses while the tab is hidden.

### 8. Canvas static

- A 320×180 `<canvas>` draws grayscale noise from a seeded xorshift generator, seeded by the pathname.
- It redraws at roughly **12 fps** (every 83 ms) and pauses while the tab is hidden.
- Its opacity is `(1 − strength) × 0.6`, so the static fades out as you tune in.
- Under reduced motion, one still frame is drawn.

### 9. Message reveal

- When unlocked or skipped, the lines **settle left-to-right** over 18 steps of 50 ms (about 0.9 s) using `staggerLine`, with unsettled characters shown as glyph noise.
- The **last line** becomes a **Go home** link to `/`.
- A closing postscript appears: *"We were not going to stop you. We never do."*
- The status text changes to *"Signal clear. It was waiting."*
- With reduced motion, the full text appears instantly.

### 10. Buttons

| Button | Action |
|---|---|
| **Show me the message** | Skips the puzzle and reveals the message. Has `aria-pressed`. |
| **Reset** | Restores the starting frequency and key, clears skip, the stuck-help state, the operator note and the reveal. |

### 11. Hidden channels (keyboard codes)

Typing three digits anywhere on the page jumps the dial to a secret frequency:

| Type | Jumps to |
|---|---|
| `404` | 40.4 MHz |
| `333` | 33.3 MHz |
| `444` | 44.4 MHz |

- The code is ignored while typing in an input, textarea, select or editable field, and while Ctrl, Cmd or Alt is held.
- Any non-digit key clears the buffer.
- `secretForFrequency(freq)` returns an optional hidden transmission. When the current frequency has one, it is shown under the transcript, and a screen-reader announcement says a hidden transmission is playing.
- At **40.4 MHz** a worn mark on the dial lights up. After 6 seconds there, an operator note asks *"why are you still listening to 40.4?"*

### 12. Operator notes

Short messages shown in the status line for 5.5 seconds each:

| Trigger | Note |
|---|---|
| Leaving the tab and coming back before solving | *You left the receiver unattended.* |
| Tuning past the target (strength drops from 0.85 or more to below 0.65) | *you just passed it.* |
| Sitting on 40.4 MHz for 6 seconds | *why are you still listening to 40.4?* |
| Moving the key slider in static | *the key does nothing in static.* |

Default status text: *"Nothing yet. Keep tuning. It knows you are trying."*

### 13. Visit counter

- The number of visits is stored in `localStorage` under `station404:visits` and incremented on each mount.
- It feeds into `buildMessage`, so the message can change for returning visitors. If `localStorage` is unavailable, the visit count falls back to 1.
- The current hour is also passed to `buildMessage`.

### 14. "Stuck" help

If the visitor does nothing (no `pointerdown` or `keydown`) for **15 seconds** while unsolved:

- A small **guide watcher** appears beside the active dial label, with an arrow and a whisper. The whisper reads `← lower` or `higher →`, for the frequency dial while the signal is weak and for the key dial once it is strong.
- A fixed **"this way out"** guide appears beside the home link (`.nav-home`) if one exists, otherwise beside the primary button. It is clamped to the viewport and repositions on scroll and resize.
- Any click or keypress resets the 15-second timer and hides the guides.

### 15. Cursor echo

- A small dot trails the real cursor with easing: 0.1 normally, slowing to 0.03 after about 2.8 seconds of stillness.
- Only active on devices with a **fine pointer** (mouse or trackpad), and only when motion is allowed.

### 16. Watchers (ambient creatures)

Thin, off-kilter humanoid silhouettes that appear around the edges of the viewport. They are decorative and hidden from assistive tech.

**Appearance**
- **4 SVG variants:** tall with a raised arm; crouched with a wide stance; razor-thin with one arm missing; long-armed and leaning back. Each has a different distribution of crooked limbs and finger twigs.
- **14 spawn zones** along the top, bottom, left and right edges. A new watcher avoids repeating the previous zone.
- Two glowing **eyes** are drawn on top of the body, with their own opacity.

**Lifecycle**

| Phase | What happens |
|---|---|
| `materialising` | Fades in over about 3.2 s up to 0.82 opacity. Eyes glow in slightly ahead of the body. |
| `watching` | Fully visible. Eyes follow the cursor and the body drifts slowly. |
| `frozen` | Triggered when the cursor comes within 110 px. The watcher goes unnaturally still. If the cursor stays within 110 px, the body dissolves (in under a second). If the cursor retreats beyond 180 px, it goes back to `watching`. |
| `eyes-linger` | The body is gone and only the eyes remain, fading over about 1.6 s. |
| `gone` | Fully invisible, then removed from state. |

**Behaviour**
- The first watcher appears **2–4 seconds** after load.
- When no watcher is alive, a new one spawns after more than 8 seconds. A rare second watcher can appear after 25 seconds.
- **Eye tracking:** pupils shift up to about ±1.4 px toward the cursor. Look speed is faster while the cursor moves (0.04) and much slower when idle (0.008).
- **Idle twitch:** when the cursor has been still, the gaze wanders to a random target every 4–10 seconds.
- **Organic drift:** a small decaying sine/cosine offset moves each watcher (`--w-drift-x`, `--w-drift-y`).
- **Spontaneous vanish:** after 15 seconds, there is a small per-frame chance a watcher begins fading its body over about 2.2 s, leaving only its eyes.
- Watchers are not rendered under reduced motion. The cursor-driven behaviour only works with a fine pointer, so touch devices get the ambient watchers without the proximity reactions.

### 17. Sound

`useWatcherAudio(watchers, reducedMotion)` connects the watcher states to a sound engine. According to the comment in the code, audio starts on the first user gesture. The sound design itself lives in `lib/useSoundEngine`, not in this component.

### 18. Screen-reader announcements

A polite live region announces key moments:

- *Signal clear. A way home has appeared. It was waiting.*
- *Signal locked. Something noticed.*
- *A hidden transmission is playing on this frequency.*
- *A small watcher points toward the tuning dial and the way home.*

---

## Accessibility and reduced motion

- Both sliders are labelled and expose human-readable `aria-valuetext` (e.g. `41.2 megahertz, strong signal` and `key 7`).
- The signal meter uses `role="meter"`.
- While the message is garbled, a **screen-reader-only copy of the real text** is rendered, so assistive tech users are not locked out of the content.
- Watchers, the cursor echo, guide icons and decorative text are `aria-hidden`.
- When the system setting `prefers-reduced-motion: reduce` is on:
  - no watchers and no cursor echo
  - no ghost words
  - no needle drift
  - static canvas is a single still frame
  - the reveal is instant
  - audio is told reduced motion is on

---

## Files this component depends on

| Import | Used for |
|---|---|
| `@/lib/useRequestedPath` | Gets the requested (missing) path |
| `@/lib/useSoundEngine` → `useWatcherAudio` | Audio tied to watcher phases |
| `@/lib/numbersStation` | `buildMessage`, `encodeMessage`, `hashString`, `pathToFrequency`, `pathToKey`, `resolveWithNoise`, `secretForFrequency`, `signalStrength` |

The component also relies on **CSS defined elsewhere** (not in this file), including classes such as `station`, `station-*`, `watcher-*`, `watchers-layer`, `cursor-echo`, `sr-only`, and the CSS variables `--w-body`, `--w-edge`, `--w-eye`, `--cabinet`, `--freq-pct`, `--drift-mhz`, `--w-drift-x` and `--w-drift-y`. If the page looks unstyled, check that the matching stylesheet is loaded.

It is a Client Component (`'use client'`).

---

## Tunable constants

Defined near the top of `InteractiveElements.tsx`:

| Constant | Default | Effect |
|---|---|---|
| `GHOST_WORDS` | 6 words | Words that can flash through the static |
| `GHOST_PERIOD` | 7 | A ghost word every N ticks |
| `GHOST_TICK_MS` | 1500 | Length of one tick |
| `STUCK_HELP_MS` | 15000 | Inactivity before help appears |
| `REVEAL_STEPS` | 18 | Steps in the reveal (× 50 ms) |
| `VISITS_STORAGE_KEY` | `station404:visits` | localStorage key for the visit counter |
| `CODE_FREQUENCIES` | `404`, `333`, `444` | Keyboard codes and the frequencies they jump to |
| `SPAWN_ZONES` | 14 zones | Where watchers can appear |

Inside the watcher engine: `PROXIMITY_FROZEN` (110 px), `PROXIMITY_NEAR` (180 px), `LOOK_SPEED_ACTIVE`, `LOOK_SPEED_IDLE`, `DRIFT_SPEED`, `MATERIALISE_MS` (3200) and `EYES_LINGER_MS` (1600).

---

## Usage

Render the component on your not-found page, for example:

```tsx
// app/not-found.tsx
import InteractiveElements from '@/components/InteractiveElements';

export default function NotFound() {
  return <InteractiveElements />;
}
```

---

## Changelog

**TypeScript build fix:** the build failed with `TS2322` at the watcher state machine because the early `if (w.phase === 'gone') return w;` narrowed the type of `phase`, so assigning `'gone'` later was rejected. `phase` is now declared with an explicit `WatcherState['phase']` type, and the old `as WatcherState['phase']` cast was removed. Behaviour is unchanged.
