import { getHome, routes } from '@/lib/routes';

export default function Navigation() {
  const home = getHome();
  const otherRoutes = routes.filter((route) => route.path !== home.path);

  return (
    <nav className="nav" aria-label="Ways back from the dead air. They are still lit.">
      {/* Plain <a> forces a full document load so recovery works even with JS disabled. */}
      <a href={home.path} className="nav-home">
        Walk back the way you came
      </a>

      {otherRoutes.length > 0 && (
        <ul className="nav-list">
          {otherRoutes.map((route) => (
            <li key={route.path} className="nav-item">
              <a href={route.path} className="nav-link">
                {route.label}
              </a>
              {route.hint && <span className="nav-hint">{route.hint}</span>}
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}