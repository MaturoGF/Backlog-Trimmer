import { Capacitor, CapacitorHttp } from '@capacitor/core';

const COVER_CACHE_KEY = 'backlog_trimmer_covers_v1';
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface CachedCoverEntry {
  coverUrl: string | null;
  ts: number;
}

function normalizeTitle(str: string): string {
  return str
    .toLowerCase()
    .replace(/[™®©:’'.,\-!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreTitle(candidate: string, query: string): number {
  const normN = normalizeTitle(candidate);
  const normQ = normalizeTitle(query);
  if (!normN || !normQ) return 0;
  if (normN === normQ) return 100;
  if (normN.startsWith(normQ) || normQ.startsWith(normN)) {
    return Math.max(40, 85 - Math.abs(normN.length - normQ.length) * 2);
  }
  if (normN.includes(normQ) || normQ.includes(normN)) return 50;
  const qW = normQ.split(' ').filter(Boolean);
  const nW = normN.split(' ').filter(Boolean);
  const hits = qW.filter((w) => nW.includes(w)).length;
  if (qW.length > 0 && hits === qW.length) {
    return 60 - Math.abs(nW.length - qW.length) * 5;
  }
  return 0;
}

function readCoverCache(): Record<string, CachedCoverEntry> {
  try {
    const raw = localStorage.getItem(COVER_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CachedCoverEntry>;
  } catch {
    return {};
  }
}

function writeCoverCacheEntry(key: string, coverUrl: string | null): void {
  try {
    const cache = readCoverCache();
    cache[key] = { coverUrl, ts: Date.now() };
    localStorage.setItem(COVER_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota errors
  }
}

async function fetchNativeGameCover(title: string): Promise<string | null> {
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
          ? (JSON.parse(steamRes.data) as {
              items?: Array<{ id?: number; name?: string; tiny_image?: string }>;
            })
          : (steamRes.data as {
              items?: Array<{ id?: number; name?: string; tiny_image?: string }>;
            });

      const items = Array.isArray(data?.items) ? data.items : [];
      let bestWeight = -1;
      let bestItem: { id: number; tiny_image?: string } | null = null;
      for (const item of items) {
        if (typeof item.id !== 'number' || !item.name) continue;
        const w = scoreTitle(item.name, title);
        if (w > bestWeight) {
          bestWeight = w;
          bestItem = { id: item.id, tiny_image: item.tiny_image };
        }
      }

      if (bestWeight >= 45 && bestItem) {
        const portraitUrl = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${bestItem.id}/library_600x900.jpg`;
        try {
          const headRes = await CapacitorHttp.request({
            url: portraitUrl,
            method: 'HEAD',
            connectTimeout: 3500,
            readTimeout: 3500,
          });
          if (headRes.status >= 200 && headRes.status < 300) return portraitUrl;
        } catch {
          // continue
        }
        return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${bestItem.id}/header.jpg`;
      }
    }
  } catch {
    // fall through to Wikipedia
  }

  try {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      `${title} video game`
    )}&gsrlimit=5&prop=pageimages&piprop=thumbnail&pithumbsize=500&format=json&origin=*`;
    const wikiRes = await CapacitorHttp.request({
      url: wikiUrl,
      method: 'GET',
      connectTimeout: 6000,
      readTimeout: 6000,
    });
    if (wikiRes.status === 200 && wikiRes.data) {
      const json =
        typeof wikiRes.data === 'string'
          ? (JSON.parse(wikiRes.data) as {
              query?: {
                pages?: Record<
                  string,
                  { title?: string; index?: number; thumbnail?: { source?: string } }
                >;
              };
            })
          : (wikiRes.data as {
              query?: {
                pages?: Record<
                  string,
                  { title?: string; index?: number; thumbnail?: { source?: string } }
                >;
              };
            });
      const pages = Object.values(json.query?.pages ?? {}).sort(
        (a, b) => (a.index ?? 99) - (b.index ?? 99)
      );
      const matched = pages.find((p) => {
        if (!p.thumbnail?.source) return false;
        const cleanWikiTitle = (p.title ?? '').replace(/\s*\([^)]+\)\s*$/, '');
        return scoreTitle(cleanWikiTitle, title) >= 40;
      });
      if (matched?.thumbnail?.source) return matched.thumbnail.source;
      const firstThumb = pages.find((p) => p.thumbnail?.source)?.thumbnail?.source;
      if (firstThumb) return firstThumb;
    }
  } catch {
    // ignore
  }

  return null;
}

export async function fetchGameCoverUrl(title: string): Promise<string | null> {
  const clean = title.trim();
  if (!clean) return null;

  const cacheKey = normalizeTitle(clean);
  const cache = readCoverCache();
  const cached = cache[cacheKey];
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.coverUrl) {
    return cached.coverUrl;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return cached?.coverUrl ?? null;
  }

  let coverUrl: string | null = null;
  if (Capacitor.isNativePlatform()) {
    coverUrl = await fetchNativeGameCover(clean);
  } else {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 7000);
      const res = await fetch(`/api/game-cover?title=${encodeURIComponent(clean)}`, {
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (res.ok) {
        const payload = (await res.json()) as { coverUrl?: string | null };
        if (typeof payload.coverUrl === 'string' && /^https?:\/\//i.test(payload.coverUrl)) {
          coverUrl = payload.coverUrl;
        }
      }
    } catch {
      coverUrl = null;
    }
  }

  if (coverUrl) {
    writeCoverCacheEntry(cacheKey, coverUrl);
  }
  return coverUrl;
}

export async function enrichGamesWithCovers(
  games: Array<{ id: string; title: string; coverUrl?: string }>
): Promise<Record<string, string>> {
  const missing = games.filter((g) => !g.coverUrl);
  if (missing.length === 0) return {};

  const updates: Record<string, string> = {};
  const batch = missing.slice(0, 12);

  await Promise.all(
    batch.map(async (g) => {
      const url = await fetchGameCoverUrl(g.title);
      if (url) {
        updates[g.id] = url;
      }
    })
  );

  return updates;
}
