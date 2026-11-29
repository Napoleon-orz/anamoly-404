// lib/numbersStation.ts

const GARBLE_GLYPHS = ['#', '%', '▒', '/', '\\', '?', '_', '+'] as const;
const SECRET_LINE =
  'THE OPERATOR WAS NEVER AT THE DESK THE DESK WAS WAITING FOR YOU';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Stable unsigned 32-bit FNV-1a hash. Deterministic across server and client.
 */
export function hashString(s: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Maps a path to 30.0..50.0 MHz (one decimal) while excluding 40.0..40.8 MHz
 * so no generated target frequency ever falls within 0.4 MHz of reserved 40.4.
 */
export function pathToFrequency(path: string): number {
  // 300..399 (100 steps) + 409..500 (92 steps) = 192 valid 0.1 MHz channels.
  const idx = hashString(path) % 192;
  const tenths = idx < 100 ? 300 + idx : 409 + (idx - 100);
  return tenths / 10;
}

/**
 * Maps a path deterministically to a Caesar key in 1..25.
 */
export function pathToKey(path: string): number {
  return (hashString(path) % 25) + 1;
}

/**
 * Safely decodes and normalizes a URL path to uppercase A-Z and single spaces,
 * truncating on a word boundary when possible. Falls back to "NOWHERE".
 */
export function sanitiseForBroadcast(path: string, maxLen = 24): string {
  if (maxLen <= 0) return 'NOWHERE';

  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    // Keep raw input when percent-encoding is malformed (e.g. "%E0%A4%A").
    decoded = path;
  }

  const cleaned = decoded.toUpperCase().replace(/[^A-Z]+/g, ' ').trim();
  if (!cleaned) return 'NOWHERE';
  if (cleaned.length <= maxLen) return cleaned;

  const slice = cleaned.slice(0, maxLen);
  if (cleaned[maxLen] === ' ') return slice.trim();

  const lastSpace = slice.lastIndexOf(' ');
  return lastSpace > 0 ? slice.slice(0, lastSpace) : slice;
}

/**
 * Encodes uppercase A-Z and spaces into two-digit groups.
 * Index 0 is the two-digit key hint; letters shift by key mod 26; space is "00".
 */
export function encodeMessage(text: string, key: number): string[] {
  const shift = ((Math.trunc(key) % 26) + 26) % 26;
  const groups: string[] = [pad2(shift)];

  for (const ch of text.toUpperCase()) {
    if (ch === ' ') {
      groups.push('00');
    } else if (ch >= 'A' && ch <= 'Z') {
      const n = ch.charCodeAt(0) - 64;
      const encoded = ((n - 1 + shift) % 26) + 1;
      groups.push(pad2(encoded));
    }
  }

  return groups;
}

/**
 * Decodes transmitted digit groups using guessKey, skipping index 0 (the key hint).
 */
export function decodeGroups(groups: string[], guessKey: number): string {
  if (groups.length <= 1) return '';
  const shift = ((Math.trunc(guessKey) % 26) + 26) % 26;
  let decoded = '';

  for (let i = 1; i < groups.length; i += 1) {
    const group = groups[i] ?? '';
    if (group === '00') {
      decoded += ' ';
      continue;
    }

    const value = Number.parseInt(group, 10);
    if (Number.isFinite(value) && value >= 1 && value <= 26) {
      const letterIndex = (((value - 1 - shift) % 26) + 26) % 26;
      decoded += String.fromCharCode(65 + letterIndex);
    }
  }

  return decoded;
}

/**
 * Gradually resolves the true transcript as guessKey nears trueKey on the 1..25 ring.
 * Circular distance d (0..12) gates per-letter hash v (0..12): v >= d reveals the true letter.
 */
export function resolveWithNoise(
  groups: string[],
  trueKey: number,
  guessKey: number,
  seed: number,
): string {
  const trueText = decodeGroups(groups, trueKey);
  if (!trueText) return '';

  const normTrue = (((Math.trunc(trueKey) - 1) % 25) + 25) % 25;
  const normGuess = (((Math.trunc(guessKey) - 1) % 25) + 25) % 25;
  const rawDiff = Math.abs(normGuess - normTrue);
  const d = Math.min(rawDiff, 25 - rawDiff);

  if (d === 0) return trueText;

  let out = '';
  for (let i = 0; i < trueText.length; i += 1) {
    const ch = trueText[i] ?? ' ';
    if (ch === ' ') {
      out += ' ';
      continue;
    }

    const v = hashString(`${seed}:${i}`) % 13;
    if (v >= d) {
      out += ch;
    } else {
      const glyphIndex = hashString(`${seed}:g:${i}`) % GARBLE_GLYPHS.length;
      out += GARBLE_GLYPHS[glyphIndex] ?? '#';
    }
  }

  return out;
}

/**
 * Smooth carrier signal strength in [0, 1]; locks at 1 within 0.1 MHz of targetFreq.
 */
export function signalStrength(freq: number, targetFreq: number): number {
  if (!Number.isFinite(freq) || !Number.isFinite(targetFreq)) return 0;

  const diff = Math.abs(freq - targetFreq);
  // Small epsilon prevents IEEE-754 step drift (e.g. |37.2 - 37.1| > 0.1) from breaking lock.
  if (diff <= 0.1 + 1e-6) return 1;

  const bandwidth = 2.0;
  const t = Math.min(1, (diff - 0.1) / bandwidth);
  return 0.5 * (1 + Math.cos(Math.PI * t));
}

const SECRET_FREQUENCIES: Record<number, string> = {
  300: 'THE LOWEST FREQUENCY IS WHERE THEY SLEEP KEEP IT QUIET',
  333: 'THREE LISTENERS ON THIS LINE ONE OF THEM IS YOU',
  404: SECRET_LINE,
  444: 'DO NOT TURN AROUND JUST KEEP TUNING',
  500: 'THE DIAL ENDS HERE BUT THE LINE DOES NOT',
};

/**
 * Hidden transmissions parked on a few frequencies. Returns null on every other channel.
 */
export function secretForFrequency(freq: number): string | null {
  if (!Number.isFinite(freq)) return null;
  return SECRET_FREQUENCIES[Math.round(freq * 10)] ?? null;
}

function hourLine(hour: number | null | undefined): string {
  if (hour === null || hour === undefined || !Number.isFinite(hour)) {
    return 'WE KEPT THE LINE OPEN ANYWAY';
  }
  if (hour < 5) return 'IT IS VERY LATE YOU SHOULD NOT BE AWAKE';
  if (hour < 12) return 'YOU ARE UP EARLY SO ARE WE';
  if (hour < 18) return 'THE DAY IS ALMOST OVER FOR SOMEONE';
  return 'THE LIGHTS ARE ON WHERE YOU ARE WE CAN TELL';
}

/**
 * Builds the visit- and hour-aware broadcast lines (strictly A-Z and spaces) plus the 40.4 MHz secret.
 * The final line is always "GO HOME": the UI turns it into the way back.
 * `hour` is the visitor's local hour (0-23), read on-device; omit it for the server render.
 */
export function buildMessage(
  path: string,
  visit: number,
  hour?: number | null,
): { lines: string[]; secret: string } {
  const p = sanitiseForBroadcast(path);
  let firstLine: string;

  if (visit >= 3) {
    firstLine = `YOU KEEP COMING BACK TO ${p} WHY`;
  } else if (visit === 2) {
    firstLine = 'YOU CAME BACK WE KNEW YOU WOULD';
  } else {
    firstLine = `WE HEARD YOU ASK FOR ${p}`;
  }

  return {
    lines: [
      firstLine,
      hourLine(hour),
      'THERE IS NO PAGE HERE THERE IS ONLY US',
      'THE WAY BACK IS WHERE YOU STARTED',
      'GO HOME',
    ],
    secret: SECRET_LINE,
  };
}
