import { CatalogEntry, LOCAL_GAME_CATALOG } from '../data/gameCatalog';

export interface GameLookupItem {
  gameId?: string;
  queryTitle: string;
  matchedTitle: string;
  releaseYear?: number;
  mainHours: number;
  extraHours: number;
  completionistHours: number;
  hasPlaytime: boolean;
  platform: string;
  source?: 'hltb' | 'catalog';
}

const CUSTOM_CATALOG_KEY = 'lunatic_custom_catalog_v1';

function loadUserCatalog(): CatalogEntry[] {
  try {
    const raw = localStorage.getItem(CUSTOM_CATALOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CatalogEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CatalogEntry).matchedTitle === 'string' &&
        typeof (item as CatalogEntry).mainHours === 'number'
    );
  } catch {
    return [];
  }
}

export function saveGameToLocalCatalog(entry: {
  title: string;
  releaseYear?: number;
  mainHours: number;
  extraHours: number;
  completionistHours?: number;
  platform: string;
}): void {
  const cleanTitle = entry.title.trim();
  if (!cleanTitle) return;
  try {
    const existing = loadUserCatalog();
    const normalized = cleanTitle.toLowerCase();
    const filtered = existing.filter(
      (item) => item.matchedTitle.trim().toLowerCase() !== normalized
    );
    const next: CatalogEntry[] = [
      {
        id: `usr-${Date.now()}`,
        matchedTitle: cleanTitle,
        releaseYear: entry.releaseYear,
        mainHours: entry.mainHours,
        extraHours: entry.extraHours,
        completionistHours: entry.completionistHours ?? entry.extraHours,
        platform: entry.platform || 'Console / PC',
      },
      ...filtered,
    ].slice(0, 120);
    localStorage.setItem(CUSTOM_CATALOG_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function scoreMatch(title: string, query: string): number {
  const t = title.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const q = query.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 85;
  if (t.includes(q)) return 70;

  const qWords = q.split(' ').filter(Boolean);
  const tWords = t.split(' ').filter(Boolean);
  const matchedWords = qWords.filter((w) => tWords.some((tw) => tw.includes(w)));
  if (matchedWords.length === qWords.length && qWords.length > 0) return 60;
  if (matchedWords.length > 0) return (matchedWords.length / qWords.length) * 45;
  return 0;
}

/**
 * Queries Wikipedia's open CORS API directly from client device (no backend server required)
 * as a lightweight metadata discovery fallback when a title isn't in the offline catalog.
 */
async function searchWikipediaGameTitles(query: string): Promise<GameLookupItem[]> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const url = new URL('https://en.wikipedia.org/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('list', 'search');
    url.searchParams.set('srsearch', `${query} video game`);
    url.searchParams.set('srlimit', '6');
    url.searchParams.set('format', 'json');
    url.searchParams.set('origin', '*');

    const res = await fetch(url.toString(), { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return [];

    const data = (await res.json()) as {
      query?: {
        search?: Array<{
          pageid: number;
          title: string;
          snippet?: string;
        }>;
      };
    };

    const items = data.query?.search ?? [];
    const results: GameLookupItem[] = [];

    for (const item of items) {
      const cleanTitle = item.title
        .replace(/\s*\((?:\d{4}\s+)?video game\)/i, '')
        .trim();
      const snippetText = (item.snippet ?? '').replace(/<[^>]+>/g, ' ');
      const looksLikeGame =
        /video game|action role-playing|platformer|adventure game|shooter|metroidvania|indie game|developed by|published by/i.test(
          `${item.title} ${snippetText}`
        );
      if (!looksLikeGame || !cleanTitle) continue;

      const yearMatch = `${item.title} ${snippetText}`.match(/\b(19[89]\d|20[0-2]\d)\b/);
      const releaseYear = yearMatch ? Number.parseInt(yearMatch[1], 10) : undefined;

      results.push({
        gameId: `wiki-${item.pageid}`,
        queryTitle: query,
        matchedTitle: cleanTitle,
        releaseYear,
        mainHours: 0,
        extraHours: 0,
        completionistHours: 0,
        hasPlaytime: false,
        platform: 'Console / PC',
      });
    }

    return results;
  } catch {
    return [];
  }
}

export async function searchGameCatalog(query: string): Promise<GameLookupItem[]> {
  const clean = query.trim();
  if (!clean) return [];

  const combined = [...loadUserCatalog(), ...LOCAL_GAME_CATALOG];
  const seen = new Set<string>();
  const scored: Array<{ score: number; item: GameLookupItem }> = [];

  for (const entry of combined) {
    const key = entry.matchedTitle.toLowerCase();
    if (seen.has(key)) continue;
    const score = scoreMatch(entry.matchedTitle, clean);
    if (score >= 25) {
      seen.add(key);
      scored.push({
        score,
        item: {
          gameId: entry.id,
          queryTitle: clean,
          matchedTitle: entry.matchedTitle,
          releaseYear: entry.releaseYear,
          mainHours: entry.mainHours,
          extraHours: entry.extraHours,
          completionistHours: entry.completionistHours,
          hasPlaytime: entry.mainHours > 0,
          platform: entry.platform,
        },
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const localMatches = scored.slice(0, 10).map((s) => s.item);

  // If we have a strong exact/prefix local match or offline, return immediately
  const hasStrongMatch = scored.length > 0 && scored[0].score >= 85;
  if (hasStrongMatch || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return localMatches;
  }

  // Otherwise augment with CORS-safe client-side title discovery (zero server required)
  const webMatches = await searchWikipediaGameTitles(clean);
  const dedupedWeb = webMatches.filter(
    (w) => !seen.has(w.matchedTitle.toLowerCase())
  );

  return [...localMatches, ...dedupedWeb].slice(0, 12);
}
