// lib/routeMatcher.ts

import { routes, type Route } from './routes';

export type Match = {
  route: Route;
  score: number;
};

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const shortLen = short.length;
  const longLen = long.length;

  let prev = new Array<number>(shortLen + 1);
  let curr = new Array<number>(shortLen + 1);

  for (let j = 0; j <= shortLen; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= longLen; i += 1) {
    curr[0] = i;
    const longChar = long.charCodeAt(i - 1);

    for (let j = 1; j <= shortLen; j += 1) {
      const cost = longChar === short.charCodeAt(j - 1) ? 0 : 1;
      const deletion = (prev[j] ?? 0) + 1;
      const insertion = (curr[j - 1] ?? 0) + 1;
      const substitution = (prev[j - 1] ?? 0) + cost;
      curr[j] = Math.min(deletion, insertion, substitution);
    }

    
    [prev, curr] = [curr, prev];
  }

  return prev[shortLen] ?? shortLen;
}

export function similarity(a: string, b: string): number {
  if (a.length === 0 || b.length === 0) return 0;
  const maxLen = Math.max(a.length, b.length);
  return 1 - levenshtein(a, b) / maxLen;
}

export function toSegments(rawPath: string): string[] {
  if (!rawPath) return [];

  const queryIndex = rawPath.indexOf('?');
  const hashIndex = rawPath.indexOf('#');
  let cutIndex = rawPath.length;
  if (queryIndex !== -1) cutIndex = Math.min(cutIndex, queryIndex);
  if (hashIndex !== -1) cutIndex = Math.min(cutIndex, hashIndex);

  const pathOnly = rawPath.slice(0, cutIndex);
  let decoded = pathOnly;
  try {
    decoded = decodeURIComponent(pathOnly);
  } catch {
    // Keep the un-decoded path when percent-encoding is malformed (e.g. "%E0%A4%A").
    decoded = pathOnly;
  }

  return decoded
    .toLowerCase()
    .split('/')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

function getRouteTargets(route: Route): string[] {
  const targets = new Set<string>();
  const trimmedPath = route.path.replace(/^\/+/, '').trim().toLowerCase();
  if (trimmedPath.length > 0) targets.add(trimmedPath);

  const label = route.label.trim().toLowerCase();
  if (label.length > 0) targets.add(label);

  if (route.aliases) {
    for (const alias of route.aliases) {
      const normalized = alias.trim().toLowerCase();
      if (normalized.length > 0) targets.add(normalized);
    }
  }

  return Array.from(targets);
}

export function findMatches(
  rawPath: string,
  options?: { limit?: number; threshold?: number; list?: Route[] },
): Match[] {
  const limit = options?.limit ?? 3;
  const threshold = options?.threshold ?? 0.5;
  const list = options?.list ?? routes;

  if (limit <= 0) return [];

  const segments = toSegments(rawPath);
  if (segments.length === 0) return [];

  const inputs = Array.from(new Set([segments.join('/'), ...segments]));
  const matches: Match[] = [];

  for (const route of list) {
    const targets = getRouteTargets(route);
    let bestScore = 0;

    for (const input of inputs) {
      for (const target of targets) {
        // Upper bound proof: distance >= |a - b|, so similarity <= minLen / maxLen.
        // Skipping pairs below threshold or bestScore avoids DP work on huge inputs.
        const minLen = Math.min(input.length, target.length);
        const maxLen = Math.max(input.length, target.length);
        const upperBound = maxLen === 0 ? 0 : minLen / maxLen;
        if (upperBound < threshold || upperBound <= bestScore) {
          continue;
        }

        const score = similarity(input, target);
        if (score > bestScore) {
          bestScore = score;
          if (bestScore === 1) break;
        }
      }
      if (bestScore === 1) break;
    }

    if (bestScore >= threshold) {
      matches.push({ route, score: bestScore });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, limit);
}