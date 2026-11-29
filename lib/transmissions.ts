export type TransmissionFragment = {
  id: string;
  callsign: string;
  loggedAt: string;
  bearing: string;
  operatorNote: string;
  closingLine: string;
};

export const BAND_MIN = 403.0;
export const BAND_MAX = 406.0;
export const BAND_STEP = 0.05;
export const CALIBRATION_FREQ = 403.1;
export const LOCK_TOLERANCE = 0.051;

const FRAGMENTS: TransmissionFragment[] = [
  {
    id: 'LOG-04-A',
    callsign: 'RELAY K-404 // NORTH MAST',
    loggedAt: '02:14 UTC',
    bearing: '318 deg NW · Ionospheric scatter',
    operatorNote:
      'Tape reel #7 ran out before the morning relief arrived. Whatever URL you dialed was never assigned to a live transmitter—only static kept the slot warm.',
    closingLine: 'If you can read this phosphor trace, the return beacon at 108.40 MHz is still holding.',
  },
  {
    id: 'LOG-04-B',
    callsign: 'BUOY-19 // ESTUARY SUB-BAND',
    loggedAt: '03:41 UTC',
    bearing: '044 deg NE · Low cloud ducting',
    operatorNote:
      'The harbor fog swallowed the outer marker hours ago, yet the tape loop still answers wrong turns with a faint 60-cycle hum so nobody drifts past the breakwater.',
    closingLine: 'Step back to Station Home before the carrier fades out completely.',
  },
  {
    id: 'LOG-04-C',
    callsign: 'POST-09 // HIGHLAND REPEATER',
    loggedAt: '01:52 UTC',
    bearing: '205 deg SW · Ridge reflection',
    operatorNote:
      'Somebody scratched this dead frequency into the bakelite bezel in pencil. Pages move, towers decommission, and bookmarks rot—the silence stays polite.',
    closingLine: 'Use the band directory below to pick up an active transmission.',
  },
  {
    id: 'LOG-04-D',
    callsign: 'TAPE-11 // NIGHT DESK',
    loggedAt: '04:08 UTC',
    bearing: '112 deg ESE · Groundwave bleed',
    operatorNote:
      'We kept one emergency oscillator wired to unused addresses. Nobody lives on this route anymore, only a slow carrier reminding night travelers where the main console sits.',
    closingLine: 'Follow the home signal back to solid ground.',
  },
  {
    id: 'LOG-04-E',
    callsign: 'SUB-BAND // DEAD AIR ARCHIVE',
    loggedAt: '00:39 UTC',
    bearing: '271 deg W · Atmospheric drift',
    operatorNote:
      'Every mistyped path creates a brief ghost carrier between stations. You caught the echo just before squelch closed the circuit for good.',
    closingLine: 'All working channels remain live on the main dial.',
  },
  {
    id: 'LOG-04-F',
    callsign: 'NIGHT-SHIFT // MONITOR B',
    loggedAt: '03:03 UTC',
    bearing: '009 deg N · Polar skip',
    operatorNote:
      'Coffee went cold around midnight. Only the red recording lamp and this stray unallocated address stayed awake. Nothing here is broken on your end—the route simply never existed.',
    closingLine: 'Head back to Station Home whenever you are ready.',
  },
];

export const CALIBRATION_SECRET = {
  frequency: CALIBRATION_FREQ,
  code: 'MORSE // K-4-0-4',
  morse: '-.-  ....-  -----  ....-',
  title: 'Night Operator Calibration Memo (Unlisted)',
  body: 'You swept all the way down to the bottom guard-band at 403.10 MHz. Before locking the cabinet in 1994, the last engineer left a note inside the chassis: "When someone gets lost on dead air, never trap them in the dark. Leave the porch light on at /."',
};

function hashPath(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getTransmissionForPath(pathname: string): {
  targetFreq: number;
  startFreq: number;
  fragment: TransmissionFragment;
} {
  const normalized = pathname && pathname !== '/' ? pathname : '/dead-air';
  const hash = hashPath(normalized);

  // Target spans 403.50 .. 405.80 MHz in 0.05 steps (47 distinct slots), safely clear of 403.10 calibration beacon.
  const slot = hash % 47;
  const targetFreq = Number((403.5 + slot * BAND_STEP).toFixed(2));

  // Start the dial offset away from target so the visitor always has a tactile sweep to perform.
  const startFreq = targetFreq >= 404.6 ? 403.85 : 405.35;

  const fragment = FRAGMENTS[hash % FRAGMENTS.length] ?? FRAGMENTS[0];
  return { targetFreq, startFreq, fragment };
}

export function formatMHz(freq: number): string {
  return `${freq.toFixed(2)} MHz`;
}
