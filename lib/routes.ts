export type Route = {
  path: string;
  label: string;
  hint?: string;
  aliases?: string[];
};
const HOME_ROUTE: Route = {
  path: '/',
  label: 'Station Home',
  hint: 'It is still lit. Go back while it still answers.',
  aliases: ['home', 'index', 'main', 'station'],
};
export const routes: Route[] = [HOME_ROUTE];
export function getHome(): Route {
  return routes.find((route) => route.path === '/') ?? HOME_ROUTE;
}
