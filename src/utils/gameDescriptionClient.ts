import { Capacitor, CapacitorHttp } from '@capacitor/core';

export interface GameDescriptionInfo {
  description: string | null;
  originalDescription?: string;
  translated?: boolean;
  sourceLanguage?: string;
  genres: string[];
  developer?: string;
  releaseDate?: string;
  source: 'steam' | 'wikipedia-it' | 'wikipedia-en' | null;
}

const DESC_CACHE_KEY = 'backlog_trimmer_descriptions_v2';
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface CachedDescriptionEntry {
  info: GameDescriptionInfo;
  ts: number;
}

const GENRE_IT_MAP: Record<string, string> = {
  action: 'Azione',
  adventure: 'Avventura',
  rpg: 'GDR',
  strategy: 'Strategia',
  simulation: 'Simulazione',
  sports: 'Sport',
  racing: 'Corse',
  indie: 'Indie',
  casual: 'Casual',
  'free to play': 'Free-to-play',
  'early access': 'Accesso anticipato',
  'massively multiplayer': 'MMO',
  platformer: 'Platform',
  puzzle: 'Rompicapo',
};

function localizeGenres(genres: string[]): string[] {
  return genres.map((g) => GENRE_IT_MAP[g.trim().toLowerCase()] ?? g);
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

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isLikelyItalianText(text: string): boolean {
  const itMatches =
    text.match(
      /\b(il|lo|la|i|gli|le|un|uno|una|di|del|della|delle|dei|degli|che|per|con|su|tra|fra|nel|nella|nei|nelle|sul|sulla|dal|dalla|al|alla|è|sono|puoi|tuo|tua|tuoi|tue|questo|questa|mondo|gioco|gioca|storia|avventura|scopri|combatti|esplora|attraverso|mentre|dove|dopo|prima|senza|più|anche|come|tutti|tutto|videogioco|sviluppato|pubblicato)\b/gi
    )?.length ?? 0;
  const enMatches =
    text.match(
      /\b(the|and|of|to|in|is|are|was|were|you|your|with|for|that|this|from|on|an|as|by|at|it|its|into|through|which|who|where|when|while|about|play|game|world|explore|battle|fight|discover|experience|story|adventure|set|featuring|become)\b/gi
    )?.length ?? 0;
  const itAccentCount = text.match(/[àèéìòù]/gi)?.length ?? 0;
  return itMatches + itAccentCount >= 2 && itMatches + itAccentCount > enMatches;
}

function readDescCache(): Record<string, CachedDescriptionEntry> {
  try {
    const raw = localStorage.getItem(DESC_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CachedDescriptionEntry>;
  } catch {
    return {};
  }
}

function writeDescCache(key: string, info: GameDescriptionInfo): void {
  try {
    const cache = readDescCache();
    cache[key] = { info, ts: Date.now() };
    localStorage.setItem(DESC_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota errors
  }
}

function parseJsonData<T>(data: unknown): T | null {
  if (!data) return null;
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as T;
    } catch {
      return null;
    }
  }
  return data as T;
}

async function translateClientSideToItalian(
  text: string
): Promise<{ translatedText: string; sourceLanguage?: string } | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const isNative = Capacitor.isNativePlatform();

  // 1. Google Translate public GTX endpoint (works directly on mobile/browser IPs)
  try {
    const gtUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=it&dt=t&q=${encodeURIComponent(
      trimmed.slice(0, 1200)
    )}`;
    if (isNative) {
      const gtRes = await CapacitorHttp.request({
        url: gtUrl,
        method: 'GET',
        connectTimeout: 5500,
        readTimeout: 5500,
      });
      if (gtRes.status === 200) {
        const gtJson = parseJsonData<[Array<[string, string]>, unknown, string?]>(gtRes.data);
        if (Array.isArray(gtJson?.[0])) {
          const joined = gtJson[0].map((part) => part?.[0] ?? '').join('').trim();
          if (joined && joined.toLowerCase() !== trimmed.toLowerCase()) {
            return {
              translatedText: joined,
              sourceLanguage: typeof gtJson[2] === 'string' ? gtJson[2] : 'en',
            };
          }
        }
      }
    } else {
      const controller = new AbortController();
      const t = window.setTimeout(() => controller.abort(), 5000);
      const gtRes = await fetch(gtUrl, { signal: controller.signal });
      window.clearTimeout(t);
      if (gtRes.ok) {
        const gtJson = (await gtRes.json()) as [Array<[string, string]>, unknown, string?];
        if (Array.isArray(gtJson?.[0])) {
          const joined = gtJson[0].map((part) => part?.[0] ?? '').join('').trim();
          if (joined && joined.toLowerCase() !== trimmed.toLowerCase()) {
            return {
              translatedText: joined,
              sourceLanguage: typeof gtJson[2] === 'string' ? gtJson[2] : 'en',
            };
          }
        }
      }
    }
  } catch {
    // fallback to SimplyTranslate / MyMemory
  }

  // 2. SimplyTranslate (iciba engine)
  try {
    const stUrl = `https://simplytranslate.org/api/translate/?engine=iciba&from=auto&to=it&text=${encodeURIComponent(
      trimmed.slice(0, 1200)
    )}`;
    if (isNative) {
      const stRes = await CapacitorHttp.request({
        url: stUrl,
        method: 'GET',
        connectTimeout: 6000,
        readTimeout: 6000,
      });
      if (stRes.status === 200) {
        const stJson = parseJsonData<{ translated_text?: string; source_language?: string }>(
          stRes.data
        );
        const out = stJson?.translated_text?.trim();
        if (out && out.toLowerCase() !== trimmed.toLowerCase()) {
          return {
            translatedText: out,
            sourceLanguage: stJson?.source_language || 'en',
          };
        }
      }
    } else {
      const controller = new AbortController();
      const t = window.setTimeout(() => controller.abort(), 5500);
      const stRes = await fetch(stUrl, { signal: controller.signal });
      window.clearTimeout(t);
      if (stRes.ok) {
        const stJson = (await stRes.json()) as {
          translated_text?: string;
          source_language?: string;
        };
        const out = stJson.translated_text?.trim();
        if (out && out.toLowerCase() !== trimmed.toLowerCase()) {
          return {
            translatedText: out,
            sourceLanguage: stJson.source_language || 'en',
          };
        }
      }
    }
  } catch {
    // fallback to MyMemory
  }

  // 3. MyMemory public API
  try {
    const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      trimmed.slice(0, 500)
    )}&langpair=en|it`;
    if (isNative) {
      const mmRes = await CapacitorHttp.request({
        url: mmUrl,
        method: 'GET',
        connectTimeout: 5500,
        readTimeout: 5500,
      });
      if (mmRes.status === 200) {
        const mmJson = parseJsonData<{ responseData?: { translatedText?: string } }>(mmRes.data);
        const out = mmJson?.responseData?.translatedText?.trim();
        if (out && out.toLowerCase() !== trimmed.toLowerCase()) {
          return { translatedText: out, sourceLanguage: 'en' };
        }
      }
    } else {
      const controller = new AbortController();
      const t = window.setTimeout(() => controller.abort(), 5000);
      const mmRes = await fetch(mmUrl, { signal: controller.signal });
      window.clearTimeout(t);
      if (mmRes.ok) {
        const mmJson = (await mmRes.json()) as {
          responseData?: { translatedText?: string };
        };
        const out = mmJson.responseData?.translatedText?.trim();
        if (out && out.toLowerCase() !== trimmed.toLowerCase()) {
          return { translatedText: out, sourceLanguage: 'en' };
        }
      }
    }
  } catch {
    // ignore
  }

  return null;
}

async function ensureItalianInfo(info: GameDescriptionInfo): Promise<GameDescriptionInfo> {
  const genres = localizeGenres(info.genres ?? []);
  if (!info.description) {
    return { ...info, genres };
  }
  if (info.translated || info.source === 'wikipedia-it' || isLikelyItalianText(info.description)) {
    return { ...info, genres };
  }

  const translated = await translateClientSideToItalian(info.description);
  if (translated && translated.sourceLanguage !== 'it') {
    return {
      ...info,
      genres,
      description: translated.translatedText,
      originalDescription: info.description,
      translated: true,
      sourceLanguage: translated.sourceLanguage ?? 'en',
    };
  }

  return { ...info, genres };
}

async function fetchNativeSteamDescription(title: string): Promise<GameDescriptionInfo | null> {
  try {
    const searchUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
      title
    )}&l=italian&cc=IT`;
    const searchRes = await CapacitorHttp.request({
      url: searchUrl,
      method: 'GET',
      connectTimeout: 6000,
      readTimeout: 6000,
    });
    if (searchRes.status !== 200) return null;
    const searchJson = parseJsonData<{ items?: Array<{ id?: number; name?: string }> }>(
      searchRes.data
    );
    const items = Array.isArray(searchJson?.items) ? searchJson.items : [];
    let bestWeight = -1;
    let bestId: number | null = null;
    for (const item of items) {
      if (typeof item.id !== 'number' || !item.name) continue;
      const w = scoreTitle(item.name, title);
      if (w > bestWeight) {
        bestWeight = w;
        bestId = item.id;
      }
    }
    if (bestWeight < 45 || bestId === null) return null;

    for (const lang of ['italian', 'english'] as const) {
      const detailsRes = await CapacitorHttp.request({
        url: `https://store.steampowered.com/api/appdetails?appids=${bestId}&l=${lang}`,
        method: 'GET',
        connectTimeout: 6000,
        readTimeout: 6000,
      });
      if (detailsRes.status !== 200) continue;
      const detailsJson = parseJsonData<
        Record<
          string,
          {
            success?: boolean;
            data?: {
              short_description?: string;
              genres?: Array<{ description?: string }>;
              developers?: string[];
              release_date?: { date?: string };
            };
          }
        >
      >(detailsRes.data);
      const entry = detailsJson?.[String(bestId)];
      if (!entry?.success || !entry.data) continue;
      const desc = stripHtml(entry.data.short_description ?? '');
      if (!desc) continue;

      return {
        description: desc,
        genres: Array.isArray(entry.data.genres)
          ? entry.data.genres
              .map((g) => g.description?.trim() ?? '')
              .filter(Boolean)
              .slice(0, 3)
          : [],
        developer:
          Array.isArray(entry.data.developers) && entry.data.developers[0]
            ? entry.data.developers[0]
            : undefined,
        releaseDate: entry.data.release_date?.date,
        source: 'steam',
      };
    }
  } catch {
    // fall through to Wikipedia
  }
  return null;
}

async function fetchNativeWikiDescription(
  title: string,
  lang: 'it' | 'en'
): Promise<GameDescriptionInfo | null> {
  try {
    const querySuffix = lang === 'it' ? 'videogioco' : 'video game';
    const wikiUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      `${title} ${querySuffix}`
    )}&gsrlimit=5&prop=extracts&exintro=1&explaintext=1&exsentences=4&format=json&origin=*`;

    const wikiRes = await CapacitorHttp.request({
      url: wikiUrl,
      method: 'GET',
      connectTimeout: 6000,
      readTimeout: 6000,
    });
    if (wikiRes.status !== 200) return null;
    const wikiJson = parseJsonData<{
      query?: {
        pages?: Record<string, { title?: string; index?: number; extract?: string }>;
      };
    }>(wikiRes.data);
    const pages = Object.values(wikiJson?.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );

    const gameHintRegex =
      /videogioc|video game|gioco|playstation|nintendo|xbox|microsoft windows|steam|rpg|action|sviluppato|developed/i;

    for (const page of pages) {
      const extract = page.extract?.trim();
      if (!extract || extract.length < 40) continue;
      const cleanTitle = (page.title ?? '').replace(/\s*\([^)]+\)\s*$/, '');
      if (scoreTitle(cleanTitle, title) >= 40 && gameHintRegex.test(`${page.title ?? ''} ${extract}`)) {
        return {
          description: extract,
          genres: [],
          source: lang === 'it' ? 'wikipedia-it' : 'wikipedia-en',
        };
      }
    }

    for (const page of pages) {
      const extract = page.extract?.trim();
      if (!extract || extract.length < 40) continue;
      const cleanTitle = (page.title ?? '').replace(/\s*\([^)]+\)\s*$/, '');
      if (scoreTitle(cleanTitle, title) >= 45) {
        return {
          description: extract,
          genres: [],
          source: lang === 'it' ? 'wikipedia-it' : 'wikipedia-en',
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function fetchNativeGameDescription(title: string): Promise<GameDescriptionInfo> {
  const steamInfo = await fetchNativeSteamDescription(title);
  if (steamInfo) return ensureItalianInfo(steamInfo);

  const wikiIt = await fetchNativeWikiDescription(title, 'it');
  if (wikiIt) return wikiIt;

  const wikiEn = await fetchNativeWikiDescription(title, 'en');
  if (wikiEn) return ensureItalianInfo(wikiEn);

  return { description: null, genres: [], source: null };
}

export async function fetchGameDescription(title: string): Promise<GameDescriptionInfo> {
  const clean = title.trim();
  if (!clean) return { description: null, genres: [], source: null };

  const cacheKey = normalizeTitle(clean);
  const cache = readDescCache();
  const cached = cache[cacheKey];
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.info.description) {
    return cached.info;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return cached?.info ?? { description: null, genres: [], source: null };
  }

  let info: GameDescriptionInfo = { description: null, genres: [], source: null };

  if (Capacitor.isNativePlatform()) {
    info = await fetchNativeGameDescription(clean);
  } else {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 9000);
      const res = await fetch(`/api/game-description?title=${encodeURIComponent(clean)}`, {
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (res.ok) {
        const payload = (await res.json()) as Partial<GameDescriptionInfo>;
        info = await ensureItalianInfo({
          description: typeof payload.description === 'string' ? payload.description : null,
          originalDescription:
            typeof payload.originalDescription === 'string'
              ? payload.originalDescription
              : undefined,
          translated: Boolean(payload.translated),
          sourceLanguage:
            typeof payload.sourceLanguage === 'string' ? payload.sourceLanguage : undefined,
          genres: Array.isArray(payload.genres) ? payload.genres : [],
          developer: typeof payload.developer === 'string' ? payload.developer : undefined,
          releaseDate: typeof payload.releaseDate === 'string' ? payload.releaseDate : undefined,
          source:
            payload.source === 'steam' ||
            payload.source === 'wikipedia-it' ||
            payload.source === 'wikipedia-en'
              ? payload.source
              : null,
        });
      }
    } catch {
      info = { description: null, genres: [], source: null };
    }
  }

  if (info.description) {
    writeDescCache(cacheKey, info);
  }
  return info;
}
