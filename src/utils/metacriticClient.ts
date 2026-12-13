import { Capacitor, CapacitorHttp } from '@capacitor/core';

const METACRITIC_CACHE_KEY = 'backlog_trimmer_metacritic_v1';
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

interface CachedScoreEntry {
  score: number | null;
  ts: number;
}

function normalizeTitle(str: string): string {
  return str
    .toLowerCase()
    .replace(/[™®©:’'.,\-!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugifyMetacriticTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function pickBestSteamScore(
  queryTitle: string,
  items: Array<{ name?: string; metascore?: string | number }>
): number | null {
  const normQuery = normalizeTitle(queryTitle);
  let bestScore = -1;
  let matchedMetascore: number | null = null;

  for (const item of items) {
    const rawMeta =
      typeof item.metascore === 'number'
        ? item.metascore
        : typeof item.metascore === 'string'
          ? Number.parseInt(item.metascore, 10)
          : NaN;
    if (!Number.isFinite(rawMeta) || rawMeta <= 0 || rawMeta > 100) continue;

    const normName = normalizeTitle(item.name ?? '');
    if (!normName) continue;

    let matchScore = 0;
    if (normName === normQuery) {
      matchScore = 100;
    } else if (normName.startsWith(normQuery) || normQuery.startsWith(normName)) {
      const lengthDiff = Math.abs(normName.length - normQuery.length);
      matchScore = Math.max(40, 85 - lengthDiff * 2);
    } else if (normName.includes(normQuery) || normQuery.includes(normName)) {
      matchScore = 50;
    } else {
      const qWords = normQuery.split(' ').filter(Boolean);
      const nWords = normName.split(' ').filter(Boolean);
      const hits = qWords.filter((w) => nWords.includes(w)).length;
      if (qWords.length > 0 && hits === qWords.length) {
        matchScore = 60 - Math.abs(nWords.length - qWords.length) * 5;
      }
    }

    if (matchScore > bestScore) {
      bestScore = matchScore;
      matchedMetascore = rawMeta;
    }
  }

  return bestScore >= 40 ? matchedMetascore : null;
}

function readCache(): Record<string, CachedScoreEntry> {
  try {
    const raw = localStorage.getItem(METACRITIC_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CachedScoreEntry>;
  } catch {
    return {};
  }
}

function writeCacheEntry(key: string, score: number | null): void {
  try {
    const cache = readCache();
    cache[key] = { score, ts: Date.now() };
    localStorage.setItem(METACRITIC_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota errors
  }
}

async function fetchNativeMetacriticScore(title: string): Promise<number | null> {
  try {
    const steamUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
      title
    )}&l=english&cc=US`;
    const steamRes = await CapacitorHttp.request({
      url: steamUrl,
      method: 'GET',
      connectTimeout: 6000,
      readTimeout: 6000,
    });
    if (steamRes.status === 200 && steamRes.data) {
      const data =
        typeof steamRes.data === 'string'
          ? (JSON.parse(steamRes.data) as { items?: Array<{ name?: string; metascore?: string }> })
          : (steamRes.data as { items?: Array<{ name?: string; metascore?: string }> });
      const items = Array.isArray(data?.items) ? data.items : [];
      const picked = pickBestSteamScore(title, items);
      if (picked !== null) return picked;
    }
  } catch {
    // fallback to metacritic page
  }

  try {
    const slug = slugifyMetacriticTitle(title);
    if (!slug) return null;
    const mcRes = await CapacitorHttp.request({
      url: `https://www.metacritic.com/game/${slug}/`,
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,*/*',
      },
      connectTimeout: 6000,
      readTimeout: 6000,
    });
    if (mcRes.status === 200 && typeof mcRes.data === 'string') {
      const match = mcRes.data.match(/"ratingValue"\s*:\s*(\d{2,3})/);
      if (match) {
        const val = Number.parseInt(match[1], 10);
        if (val >= 1 && val <= 100) return val;
      }
    }
  } catch {
    // ignore network failure
  }

  return null;
}

export async function fetchMetacriticScore(title: string): Promise<number | null> {
  const clean = title.trim();
  if (!clean) return null;

  const cacheKey = normalizeTitle(clean);
  const cache = readCache();
  const cached = cache[cacheKey];
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.score !== null) {
    return cached.score;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return cached?.score ?? null;
  }

  let score: number | null = null;
  if (Capacitor.isNativePlatform()) {
    score = await fetchNativeMetacriticScore(clean);
  } else {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 7000);
      const res = await fetch(`/api/metacritic?title=${encodeURIComponent(clean)}`, {
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (res.ok) {
        const payload = (await res.json()) as { score?: number | null };
        if (typeof payload.score === 'number' && payload.score >= 1 && payload.score <= 100) {
          score = payload.score;
        }
      }
    } catch {
      score = null;
    }
  }

  if (score !== null) {
    writeCacheEntry(cacheKey, score);
  }
  return score;
}

export async function enrichGamesWithMetacritic(
  games: Array<{ id: string; title: string; metacriticScore?: number }>
): Promise<Record<string, number>> {
  const missing = games.filter((g) => typeof g.metacriticScore !== 'number');
  if (missing.length === 0) return {};

  const updates: Record<string, number> = {};
  const batch = missing.slice(0, 12);

  await Promise.all(
    batch.map(async (g) => {
      const score = await fetchMetacriticScore(g.title);
      if (typeof score === 'number') {
        updates[g.id] = score;
      }
    })
  );

  return updates;
}
