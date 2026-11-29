import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
}

function getSnapshot(): string {
  return window.location.pathname;
}

// Server render and hydration see '' so markup matches; the real path swaps in right after.
function getServerSnapshot(): string {
  return '';
}

/** The URL path the visitor actually requested (what the 404 page is reacting to). */
export function useRequestedPath(): string {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
