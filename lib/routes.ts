export type Route = {
  path: string;
  label: string;
  frequency: string;
  hint?: string;
  aliases?: string[];
};

const HOME_ROUTE: Route = {
  path: '/',
  label: 'Station Home',
  frequency: '108.40 MHz',
  hint: 'Main atmospheric relay console and live transmitter status.',
  aliases: ['home', 'index', 'main', 'station', 'start', 'console'],
};

const FREQUENCIES_ROUTE: Route = {
  path: '/frequencies',
  label: 'Active Band Plan',
  frequency: '112.80 MHz',
  hint: 'Directory of allocated channels and working routes on this post.',
  aliases: [
    'freq',
    'frequency',
    'frequencies',
    'band',
    'bands',
    'channel',
    'channels',
    'map',
    'sitemap',
    'routes',
    'about',
  ],
};

const ARCHIVE_ROUTE: Route = {
  path: '/archive',
  label: 'Recovered Transmissions',
  frequency: '116.25 MHz',
  hint: 'Night-shift logbook and visitor distress calls left on dead air.',
  aliases: [
    'archive',
    'archives',
    'log',
    'logs',
    'history',
    'transmissions',
    'transmission',
    'guestbook',
    'notes',
    'contact',
  ],
};

export const routes: Route[] = [
  HOME_ROUTE,
  FREQUENCIES_ROUTE,
  ARCHIVE_ROUTE,
];

export function getHome(): Route {
  return routes.find((route) => route.path === '/') ?? HOME_ROUTE;
}
