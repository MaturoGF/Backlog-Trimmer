import { Capacitor, CapacitorHttp } from '@capacitor/core';
import {
  GameLookupItem,
  saveGameToLocalCatalog,
  searchGameCatalog,
} from './gameCatalogSearch';

const HLTB_ORIGIN = 'https://howlongtobeat.com';
const HLTB_REFERER = 'https://howlongtobeat.com/';
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const ENDPOINT_CACHE_KEY = 'lunatic_hltb_endpoint_v1';
const TOKEN_CACHE_KEY = 'lunatic_hltb_token_v1';
const ENDPOINT_TTL_MS = 12 * 60 * 60 * 1000;
const TOKEN_TTL_MS = 40 * 60 * 1000;

interface CachedEndpoint {
  endpoint: string;
  ts: number;
}

interface HltbAuthToken {
  token: string;
  hpKey?: string;
  hpVal?: string;
  ts: number;
}

interface TransportResponse {
  status: number;
  text: string;
}

export interface HltbSearchResponse {
  results: GameLookupItem[];
  source: 'hltb' | 'catalog';
  note?: string;
}

function secondsToRoundedHours(seconds: unknown): number {
  const num = typeof seconds === 'number' ? seconds : Number(seconds);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const hours = num / 3600;
  if (hours < 2) return Math.max(0.5, Math.round(hours * 2) / 2);
  return Math.round(hours * 10) / 10;
}

function readStorageJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStorageJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

/**
 * Performs HTTP requests to howlongtobeat.com using the exact same direct device-to-HLTB
 * flow as Decky Loader / Playnite on Android (via CapacitorHttp), and falls back to the
 * lightweight same-origin CORS relay when running in a standard desktop/mobile web browser.
 */
async function hltbTransport(
  url: string,
  options: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: unknown;
  } = {}
): Promise<TransportResponse> {
  const method = options.method ?? 'GET';
  const baseHeaders: Record<string, string> = {
    'User-Agent': DESKTOP_UA,
    Accept: 'application/json, text/html, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    Origin: HLTB_ORIGIN,
    Referer: HLTB_REFERER,
    ...(options.headers ?? {}),
  };

  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      url,
      method,
      headers: baseHeaders,
      data: options.body,
      connectTimeout: 8000,
      readTimeout: 8000,
    });
    const text =
      typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? '');
    return { status: res.status, text };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9000);
  try {
    const relayRes = await fetch('/api/hltb-relay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        method,
        headers: baseHeaders,
        body: options.body,
      }),
      signal: controller.signal,
    });
    const payload = (await relayRes.json()) as {
      status?: number;
      body?: string;
    };
    return {
      status: payload.status ?? relayRes.status,
      text: typeof payload.body === 'string' ? payload.body : '',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Step 1 (Decky/Playnite process): Inspect howlongtobeat.com HTML & Next.js chunks
 * to discover the current active search API path if it rotates.
 */
async function discoverSearchEndpoints(): Promise<string[]> {
  const cached = readStorageJson<CachedEndpoint>(ENDPOINT_CACHE_KEY);
  const candidates: string[] = [];

  if (cached && Date.now() - cached.ts < ENDPOINT_TTL_MS && cached.endpoint) {
    candidates.push(cached.endpoint);
  }

  try {
    const home = await hltbTransport(`${HLTB_ORIGIN}/`);
    if (home.status >= 200 && home.status < 400 && !home.text.includes('Client Challenge')) {
      const scriptMatches = [
        ...home.text.matchAll(/src=["']([^"']*\/_next\/static\/chunks\/[^"']+\.js)["']/g),
      ].map((m) => m[1]);

      // Prioritize _app or search-relevant chunks first
      const orderedScripts = [
        ...scriptMatches.filter((s) => /_app|search|layout|main|page/i.test(s)),
        ...scriptMatches.filter((s) => !/_app|search|layout|main|page/i.test(s)),
      ].slice(0, 10);

      for (const scriptPath of orderedScripts) {
        const scriptUrl = scriptPath.startsWith('http')
          ? scriptPath
          : `${HLTB_ORIGIN}${scriptPath}`;
        const jsRes = await hltbTransport(scriptUrl);
        if (jsRes.status !== 200 || !jsRes.text) continue;

        // Pattern used by HLTB bundles: fetch("/api/..." + ..., { method: "POST" ... }) or /api/s/<hash>
        const apiHits = [
          ...jsRes.text.matchAll(
            /fetch\s*\(\s*["'](\/api\/(?:search|find|finder|s)(?:\/[a-zA-Z0-9_-]+)*)["']/g
          ),
          ...jsRes.text.matchAll(
            /["'](\/api\/(?:finder|search\/site|search\/[a-zA-Z0-9_-]{4,}|s\/[a-zA-Z0-9_-]{4,}))["']/g
          ),
        ];

        for (const hit of apiHits) {
          const path = hit[1].replace(/\/init$/, '');
          if (path && !candidates.includes(path)) {
            candidates.push(path);
          }
        }

        if (candidates.length > 0) {
          writeStorageJson(ENDPOINT_CACHE_KEY, {
            endpoint: candidates[0],
            ts: Date.now(),
          } satisfies CachedEndpoint);
          break;
        }
      }
    }
  } catch {
    // Fall back smoothly to known routes
  }

  const defaults = ['/api/finder', '/api/search/site', '/api/find', '/api/search'];
  for (const d of defaults) {
    if (!candidates.includes(d)) candidates.push(d);
  }
  return candidates;
}

/**
 * Step 2 (Decky/Playnite process): Request session auth token & honeypot key/val
 * from HLTB's /init?t=<timestamp> endpoint.
 */
async function fetchAuthToken(searchEndpoint: string): Promise<HltbAuthToken | null> {
  const cached = readStorageJson<HltbAuthToken>(TOKEN_CACHE_KEY);
  if (cached && Date.now() - cached.ts < TOKEN_TTL_MS && cached.token) {
    return cached;
  }

  const cleanEndpoint = searchEndpoint.replace(/\/+$/, '');
  const initPaths = [
    `${cleanEndpoint}/init?t=${Date.now()}`,
    `/api/search/init?t=${Date.now()}`,
    `/api/finder/init?t=${Date.now()}`,
    `/api/search/site/init?t=${Date.now()}`,
  ];

  for (const path of initPaths) {
    try {
      const res = await hltbTransport(`${HLTB_ORIGIN}${path}`);
      if (res.status !== 200 || !res.text || res.text.trim().startsWith('<')) continue;
      const json = JSON.parse(res.text) as {
        token?: string;
        hpKey?: string;
        hpVal?: string;
      };
      if (typeof json.token === 'string' && json.token.length > 0) {
        const auth: HltbAuthToken = {
          token: json.token,
          hpKey: typeof json.hpKey === 'string' ? json.hpKey : undefined,
          hpVal: typeof json.hpVal === 'string' ? json.hpVal : undefined,
          ts: Date.now(),
        };
        writeStorageJson(TOKEN_CACHE_KEY, auth);
        return auth;
      }
    } catch {
      // try next init endpoint
    }
  }
  return null;
}

function mapHltbRecord(raw: Record<string, unknown>, queryTitle: string): GameLookupItem | null {
  const id = raw.game_id ?? raw.id;
  const name =
    typeof raw.game_name === 'string'
      ? raw.game_name
      : typeof raw.title === 'string'
        ? raw.title
        : '';
  if (!name) return null;

  const mainHours = secondsToRoundedHours(raw.comp_main ?? raw.gameplay_main);
  const rawExtra = secondsToRoundedHours(raw.comp_plus ?? raw.gameplay_main_extra);
  const rawComp = secondsToRoundedHours(raw.comp_100 ?? raw.gameplay_completionist);

  const extraHours =
    rawExtra > 0
      ? rawExtra
      : mainHours > 0
        ? Math.round(Math.max(mainHours + 1, mainHours * 1.35) * 2) / 2
        : 0;
  const completionistHours =
    rawComp > 0
      ? rawComp
      : extraHours > 0
        ? Math.round(Math.max(extraHours + 1, extraHours * 1.35) * 2) / 2
        : 0;

  const yearRaw = Number(raw.release_world ?? raw.releaseYear ?? 0);
  const releaseYear = yearRaw >= 1970 && yearRaw <= 2035 ? yearRaw : undefined;

  const platform =
    typeof raw.profile_platform === 'string' && raw.profile_platform.trim()
      ? raw.profile_platform.split(',').slice(0, 3).map((s) => s.trim()).join(', ')
      : 'Console / PC';

  return {
    gameId: id ? `hltb-${id}` : undefined,
    queryTitle,
    matchedTitle: name.trim(),
    releaseYear,
    mainHours,
    extraHours,
    completionistHours,
    hasPlaytime: mainHours > 0,
    platform,
    source: 'hltb',
  };
}

function buildSearchPayload(query: string, auth: HltbAuthToken | null): Record<string, unknown> {
  const searchTerms = query
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const payload: Record<string, unknown> = {
    searchType: 'games',
    searchTerms,
    searchPage: 1,
    size: 20,
    searchOptions: {
      games: {
        userId: 0,
        platform: '',
        sortCategory: 'popular',
        rangeCategory: 'main',
        rangeTime: { min: null, max: null },
        gameplay: {
          perspective: '',
          flow: '',
          genre: '',
          difficulty: '',
        },
        rangeYear: { min: '', max: '' },
        modifier: '',
      },
      users: { sortCategory: 'postcount' },
      lists: { sortCategory: 'popular' },
      filter: '',
      sort: 0,
      randomizer: 0,
    },
    useCache: true,
  };

  if (auth?.hpKey && auth?.hpVal) {
    payload[auth.hpKey] = auth.hpVal;
  }

  return payload;
}

/**
 * Fallback HTML __NEXT_DATA__ parse (also used by Playnite when search JSON token rotates).
 */
async function searchViaHtmlPage(query: string): Promise<GameLookupItem[]> {
  try {
    const res = await hltbTransport(
      `${HLTB_ORIGIN}/?q=${encodeURIComponent(query.trim())}`
    );
    if (res.status !== 200 || !res.text || res.text.includes('Client Challenge')) {
      return [];
    }
    const nextDataMatch = res.text.match(
      /<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i
    );
    if (!nextDataMatch) return [];
    const parsed = JSON.parse(nextDataMatch[1]) as {
      props?: {
        pageProps?: {
          searchResults?: { data?: Array<Record<string, unknown>> };
          results?: { data?: Array<Record<string, unknown>> };
        };
      };
    };
    const dataList =
      parsed.props?.pageProps?.searchResults?.data ??
      parsed.props?.pageProps?.results?.data ??
      [];
    const mapped: GameLookupItem[] = [];
    for (const row of dataList) {
      const item = mapHltbRecord(row, query);
      if (item) mapped.push(item);
    }
    return mapped;
  } catch {
    return [];
  }
}

/**
 * Main Decky Loader / Playnite style HLTB lookup:
 * 1. Queries HowLongToBeat directly from device (CapacitorHttp on Android, relay on web preview).
 * 2. Caches matched HLTB durations locally so they work offline afterwards.
 * 3. Smoothly falls back to local curated catalog / offline matches if unreachable.
 */
export async function searchHowLongToBeat(query: string): Promise<HltbSearchResponse> {
  const clean = query.trim();
  if (!clean) return { results: [], source: 'catalog' };

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (!isOffline) {
    try {
      const endpoints = await discoverSearchEndpoints();
      for (const endpoint of endpoints) {
        const auth = await fetchAuthToken(endpoint);
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (auth?.token) headers['x-auth-token'] = auth.token;
        if (auth?.hpKey) headers['x-hp-key'] = auth.hpKey;
        if (auth?.hpVal) headers['x-hp-val'] = auth.hpVal;

        const payload = buildSearchPayload(clean, auth);
        const res = await hltbTransport(`${HLTB_ORIGIN}${endpoint}`, {
          method: 'POST',
          headers,
          body: payload,
        });

        if (res.status === 401 || res.status === 403) {
          // Invalidate cached token/endpoint once and try next candidate
          try {
            localStorage.removeItem(TOKEN_CACHE_KEY);
          } catch {
            // ignore
          }
          continue;
        }

        if (res.status === 200 && res.text && !res.text.trim().startsWith('<')) {
          const parsed = JSON.parse(res.text) as {
            data?: Array<Record<string, unknown>>;
          };
          const rows = Array.isArray(parsed.data) ? parsed.data : [];
          const mapped: GameLookupItem[] = [];
          for (const row of rows) {
            const item = mapHltbRecord(row, clean);
            if (item) {
              mapped.push(item);
              if (item.hasPlaytime) {
                saveGameToLocalCatalog({
                  title: item.matchedTitle,
                  releaseYear: item.releaseYear,
                  mainHours: item.mainHours,
                  extraHours: item.extraHours,
                  completionistHours: item.completionistHours,
                  platform: item.platform,
                });
              }
            }
          }

          writeStorageJson(ENDPOINT_CACHE_KEY, {
            endpoint,
            ts: Date.now(),
          } satisfies CachedEndpoint);

          if (mapped.length > 0) {
            return { results: mapped, source: 'hltb' };
          }
        }
      }

      // Secondary HTML __NEXT_DATA__ parse fallback
      const htmlResults = await searchViaHtmlPage(clean);
      if (htmlResults.length > 0) {
        for (const item of htmlResults) {
          if (item.hasPlaytime) {
            saveGameToLocalCatalog({
              title: item.matchedTitle,
              releaseYear: item.releaseYear,
              mainHours: item.mainHours,
              extraHours: item.extraHours,
              completionistHours: item.completionistHours,
              platform: item.platform,
            });
          }
        }
        return { results: htmlResults, source: 'hltb' };
      }
    } catch {
      // Fall through cleanly to local offline catalog
    }
  }

  const localResults = await searchGameCatalog(clean);
  return {
    results: localResults,
    source: 'catalog',
    note: isOffline
      ? 'Modalità offline: risultati dal catalogo locale.'
      : 'HowLongToBeat non raggiungibile da questa rete: mostrati risultati dal catalogo locale.',
  };
}

export async function syncGamesWithHowLongToBeat(
  games: Array<{ id: string; title: string; mainHours: number; extraHours: number; completionistHours?: number }>
): Promise<{
  updated: Record<string, { mainHours: number; extraHours: number; completionistHours: number; releaseYear?: number }>;
  hltbHits: number;
}> {
  const updated: Record<
    string,
    { mainHours: number; extraHours: number; completionistHours: number; releaseYear?: number }
  > = {};
  let hltbHits = 0;

  for (const game of games) {
    try {
      const res = await searchHowLongToBeat(game.title);
      if (res.source !== 'hltb' || res.results.length === 0) continue;
      const best =
        res.results.find(
          (r) => r.matchedTitle.toLowerCase() === game.title.trim().toLowerCase() && r.hasPlaytime
        ) ?? res.results.find((r) => r.hasPlaytime);
      if (!best) continue;
      hltbHits += 1;
      if (
        best.mainHours !== game.mainHours ||
        best.extraHours !== game.extraHours ||
        best.completionistHours !== (game.completionistHours ?? game.extraHours)
      ) {
        updated[game.id] = {
          mainHours: best.mainHours,
          extraHours: best.extraHours,
          completionistHours: best.completionistHours,
          releaseYear: best.releaseYear,
        };
      }
    } catch {
      // continue to next title
    }
  }

  return { updated, hltbHits };
}
