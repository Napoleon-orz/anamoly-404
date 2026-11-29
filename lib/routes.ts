export type Route = {
  path: string;
  label: string;
  hint?: string;
  aliases?: string[];
};
const HOME_ROUTE: Route = {
  path: '/',
  label: 'Station Home',
  hint: 'Tune back to the last living frequency.',
  aliases: ['home', 'index', 'main', 'station'],
};
/**
 * Single source of truth for every real page in the station.
 * Only list pages that actually exist and return HTTP 200—listing
 * unimplemented routes here would loop users back into a 404.
 * "/" must remain the first entry.
 */
export const routes: Route[] = [HOME_ROUTE];
/**
 * Returns the "/" route. Falls back to HOME_ROUTE so the return type
 * stays strictly Route even with noUncheckedIndexedAccess enabled.
 */
export function getHome(): Route {
  return routes.find((route) => route.path === '/') ?? HOME_ROUTE;
}