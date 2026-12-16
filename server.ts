import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // Lightweight CORS relay strictly for web browser preview; on Android APK, CapacitorHttp calls HLTB directly on-device.
  app.post('/api/hltb-relay', async (req, res) => {
    try {
      const { url, method = 'GET', headers = {}, body } = req.body as {
        url?: string;
        method?: string;
        headers?: Record<string, string>;
        body?: unknown;
      };
      if (typeof url !== 'string' || !url.startsWith('https://howlongtobeat.com/')) {
        res.status(400).json({ error: 'Invalid HLTB target URL' });
        return;
      }

      const upstreamHeaders: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json, text/html, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: 'https://howlongtobeat.com/',
        Origin: 'https://howlongtobeat.com',
      };

      for (const [k, v] of Object.entries(headers)) {
        if (typeof v === 'string' && !/^host|content-length|connection$/i.test(k)) {
          upstreamHeaders[k] = v;
        }
      }

      const upstream = await fetch(url, {
        method: method === 'POST' ? 'POST' : 'GET',
        headers: upstreamHeaders,
        body: method === 'POST' && body !== undefined
          ? typeof body === 'string'
            ? body
            : JSON.stringify(body)
          : undefined,
      });

      const text = await upstream.text();
      res.status(upstream.status).json({
        status: upstream.status,
        body: text,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'HLTB relay error',
      });
    }
  });

  // Metacritic score resolver (Steam Store Search metascore + Metacritic JSON-LD fallback)
  app.get('/api/metacritic', async (req, res) => {
    const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    if (!rawTitle) {
      res.status(400).json({ error: 'Missing title' });
      return;
    }

    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[™®©:’'.,\-!?]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const slugify = (s: string) =>
      s
        .toLowerCase()
        .replace(/['’]/g, '')
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    try {
      const steamRes = await fetch(
        `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(rawTitle)}&l=english&cc=US`,
        { signal: AbortSignal.timeout(5500) }
      );
      if (steamRes.ok) {
        const json = (await steamRes.json()) as {
          items?: Array<{ name?: string; metascore?: string | number }>;
        };
        const items = Array.isArray(json.items) ? json.items : [];
        const normQ = normalize(rawTitle);
        let bestWeight = -1;
        let bestMeta: number | null = null;

        for (const item of items) {
          const val =
            typeof item.metascore === 'number'
              ? item.metascore
              : typeof item.metascore === 'string'
                ? Number.parseInt(item.metascore, 10)
                : NaN;
          if (!Number.isFinite(val) || val <= 0 || val > 100) continue;
          const normN = normalize(item.name ?? '');
          if (!normN) continue;

          let weight = 0;
          if (normN === normQ) weight = 100;
          else if (normN.startsWith(normQ) || normQ.startsWith(normN)) {
            weight = Math.max(40, 85 - Math.abs(normN.length - normQ.length) * 2);
          } else if (normN.includes(normQ) || normQ.includes(normN)) {
            weight = 50;
          } else {
            const qW = normQ.split(' ').filter(Boolean);
            const nW = normN.split(' ').filter(Boolean);
            const hits = qW.filter((w) => nW.includes(w)).length;
            if (qW.length > 0 && hits === qW.length) {
              weight = 60 - Math.abs(nW.length - qW.length) * 5;
            }
          }

          if (weight > bestWeight) {
            bestWeight = weight;
            bestMeta = val;
          }
        }

        if (bestWeight >= 40 && bestMeta !== null) {
          res.json({ score: bestMeta, source: 'steam' });
          return;
        }
      }
    } catch {
      // continue to Metacritic fallback
    }

    try {
      const slug = slugify(rawTitle);
      if (slug) {
        const mcRes = await fetch(`https://www.metacritic.com/game/${slug}/`, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'text/html,*/*',
          },
          signal: AbortSignal.timeout(5500),
        });
        if (mcRes.ok) {
          const html = await mcRes.text();
          const match = html.match(/"ratingValue"\s*:\s*(\d{2,3})/);
          if (match) {
            const val = Number.parseInt(match[1], 10);
            if (val >= 1 && val <= 100) {
              res.json({ score: val, source: 'metacritic' });
              return;
            }
          }
        }
      }
    } catch {
      // ignore
    }

    res.json({ score: null, source: null });
  });

  // Game cover art resolver (Steam vertical 600x900 library box-art + Wikipedia PageImages fallback)
  app.get('/api/game-cover', async (req, res) => {
    const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    if (!rawTitle) {
      res.status(400).json({ error: 'Missing title' });
      return;
    }

    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[™®©:’'.,\-!?]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const scoreTitle = (candidate: string, query: string): number => {
      const normN = normalize(candidate);
      const normQ = normalize(query);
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
    };

    try {
      const steamRes = await fetch(
        `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(rawTitle)}&l=english&cc=US`,
        { signal: AbortSignal.timeout(5500) }
      );
      if (steamRes.ok) {
        const json = (await steamRes.json()) as {
          items?: Array<{ id?: number; name?: string; tiny_image?: string }>;
        };
        const items = Array.isArray(json.items) ? json.items : [];
        let bestWeight = -1;
        let bestItem: { id: number; tiny_image?: string } | null = null;

        for (const item of items) {
          if (typeof item.id !== 'number' || !item.name) continue;
          const weight = scoreTitle(item.name, rawTitle);
          if (weight > bestWeight) {
            bestWeight = weight;
            bestItem = { id: item.id, tiny_image: item.tiny_image };
          }
        }

        if (bestWeight >= 45 && bestItem) {
          const portraitUrl = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${bestItem.id}/library_600x900.jpg`;
          try {
            const headRes = await fetch(portraitUrl, {
              method: 'HEAD',
              signal: AbortSignal.timeout(3000),
            });
            if (headRes.ok) {
              res.json({ coverUrl: portraitUrl, source: 'steam-portrait' });
              return;
            }
          } catch {
            // fall through to header / tiny_image
          }

          const headerUrl = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${bestItem.id}/header.jpg`;
          try {
            const headRes = await fetch(headerUrl, {
              method: 'HEAD',
              signal: AbortSignal.timeout(3000),
            });
            if (headRes.ok) {
              res.json({ coverUrl: headerUrl, source: 'steam-header' });
              return;
            }
          } catch {
            // fallback to tiny_image
          }

          if (bestItem.tiny_image) {
            res.json({ coverUrl: bestItem.tiny_image, source: 'steam-tiny' });
            return;
          }
        }
      }
    } catch {
      // continue to Wikipedia fallback
    }

    try {
      const wikiUrl = new URL('https://en.wikipedia.org/w/api.php');
      wikiUrl.searchParams.set('action', 'query');
      wikiUrl.searchParams.set('generator', 'search');
      wikiUrl.searchParams.set('gsrsearch', `${rawTitle} video game`);
      wikiUrl.searchParams.set('gsrlimit', '5');
      wikiUrl.searchParams.set('prop', 'pageimages');
      wikiUrl.searchParams.set('piprop', 'thumbnail');
      wikiUrl.searchParams.set('pithumbsize', '500');
      wikiUrl.searchParams.set('format', 'json');
      wikiUrl.searchParams.set('origin', '*');

      const wikiRes = await fetch(wikiUrl.toString(), {
        headers: {
          'User-Agent': 'BacklogTrimmer/1.0 (https://backlogtrimmer.local)',
        },
        signal: AbortSignal.timeout(5500),
      });
      if (wikiRes.ok) {
        const wikiJson = (await wikiRes.json()) as {
          query?: {
            pages?: Record<
              string,
              { title?: string; index?: number; thumbnail?: { source?: string } }
            >;
          };
        };
        const pages = Object.values(wikiJson.query?.pages ?? {}).sort(
          (a, b) => (a.index ?? 99) - (b.index ?? 99)
        );
        for (const page of pages) {
          if (!page.thumbnail?.source) continue;
          const cleanWikiTitle = (page.title ?? '').replace(/\s*\([^)]+\)\s*$/, '');
          if (scoreTitle(cleanWikiTitle, rawTitle) >= 40) {
            res.json({ coverUrl: page.thumbnail.source, source: 'wikipedia' });
            return;
          }
        }
        const firstThumb = pages.find((p) => p.thumbnail?.source)?.thumbnail?.source;
        if (firstThumb) {
          res.json({ coverUrl: firstThumb, source: 'wikipedia' });
          return;
        }
      }
    } catch {
      // ignore
    }

    res.json({ coverUrl: null, source: null });
  });

  // Game description resolver with built-in automatic Italian translator (Steam + Wikipedia + SimplyTranslate — zero AI)
  app.get('/api/game-description', async (req, res) => {
    const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    if (!rawTitle) {
      res.status(400).json({ error: 'Missing title' });
      return;
    }

    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[™®©:’'.,\-!?]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const scoreTitle = (candidate: string, query: string): number => {
      const normN = normalize(candidate);
      const normQ = normalize(query);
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
    };

    const stripHtml = (raw: string) =>
      raw
        .replace(/<[^>]*>/g, ' ')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const isLikelyItalian = (text: string): boolean => {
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
    };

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

    const localizeGenres = (genres: string[]) =>
      genres.map((g) => GENRE_IT_MAP[g.trim().toLowerCase()] ?? g);

    const translateToItalian = async (
      text: string
    ): Promise<{ translatedText: string; sourceLanguage?: string } | null> => {
      const trimmed = text.trim();
      if (!trimmed) return null;

      // 1. SimplyTranslate (iciba engine — reliable server-side, free, zero AI)
      try {
        const stUrl = `https://simplytranslate.org/api/translate/?engine=iciba&from=auto&to=it&text=${encodeURIComponent(
          trimmed.slice(0, 1200)
        )}`;
        const stRes = await fetch(stUrl, {
          headers: { 'User-Agent': 'BacklogTrimmer/1.0' },
          signal: AbortSignal.timeout(6000),
        });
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
      } catch {
        // try next translator
      }

      // 2. Google Translate public GTX endpoint fallback
      try {
        const gtUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=it&dt=t&q=${encodeURIComponent(
          trimmed.slice(0, 1200)
        )}`;
        const gtRes = await fetch(gtUrl, {
          signal: AbortSignal.timeout(5000),
        });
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
      } catch {
        // try next translator
      }

      // 3. MyMemory free fallback
      try {
        const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
          trimmed.slice(0, 500)
        )}&langpair=en|it`;
        const mmRes = await fetch(mmUrl, {
          signal: AbortSignal.timeout(5000),
        });
        if (mmRes.ok) {
          const mmJson = (await mmRes.json()) as {
            responseData?: { translatedText?: string };
          };
          const out = mmJson.responseData?.translatedText?.trim();
          if (out && out.toLowerCase() !== trimmed.toLowerCase()) {
            return { translatedText: out, sourceLanguage: 'en' };
          }
        }
      } catch {
        // ignore
      }

      return null;
    };

    const finalizeResponse = async (payload: {
      description: string;
      genres: string[];
      developer?: string;
      releaseDate?: string;
      source: 'steam' | 'wikipedia-it' | 'wikipedia-en';
      forceItalian?: boolean;
    }) => {
      const genresIt = localizeGenres(payload.genres);
      if (payload.forceItalian || isLikelyItalian(payload.description)) {
        return {
          description: payload.description,
          originalDescription: undefined,
          translated: false,
          sourceLanguage: 'it',
          genres: genresIt,
          developer: payload.developer,
          releaseDate: payload.releaseDate,
          source: payload.source,
        };
      }

      const translated = await translateToItalian(payload.description);
      if (translated && translated.sourceLanguage !== 'it') {
        return {
          description: translated.translatedText,
          originalDescription: payload.description,
          translated: true,
          sourceLanguage: translated.sourceLanguage ?? 'en',
          genres: genresIt,
          developer: payload.developer,
          releaseDate: payload.releaseDate,
          source: payload.source,
        };
      }

      return {
        description: payload.description,
        originalDescription: undefined,
        translated: false,
        sourceLanguage: undefined,
        genres: genresIt,
        developer: payload.developer,
        releaseDate: payload.releaseDate,
        source: payload.source,
      };
    };

    try {
      const steamSearchRes = await fetch(
        `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
          rawTitle
        )}&l=italian&cc=IT`,
        { signal: AbortSignal.timeout(5500) }
      );
      if (steamSearchRes.ok) {
        const json = (await steamSearchRes.json()) as {
          items?: Array<{ id?: number; name?: string }>;
        };
        const items = Array.isArray(json.items) ? json.items : [];
        let bestWeight = -1;
        let bestId: number | null = null;
        for (const item of items) {
          if (typeof item.id !== 'number' || !item.name) continue;
          const weight = scoreTitle(item.name, rawTitle);
          if (weight > bestWeight) {
            bestWeight = weight;
            bestId = item.id;
          }
        }

        if (bestWeight >= 45 && bestId !== null) {
          for (const lang of ['italian', 'english'] as const) {
            try {
              const detailRes = await fetch(
                `https://store.steampowered.com/api/appdetails?appids=${bestId}&l=${lang}`,
                { signal: AbortSignal.timeout(5500) }
              );
              if (!detailRes.ok) continue;
              const detailJson = (await detailRes.json()) as Record<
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
              >;
              const entry = detailJson[String(bestId)];
              if (!entry?.success || !entry.data) continue;
              const description = stripHtml(entry.data.short_description ?? '');
              if (!description) continue;

              const finalPayload = await finalizeResponse({
                description,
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
              });
              res.json(finalPayload);
              return;
            } catch {
              // try next language or fallback
            }
          }
        }
      }
    } catch {
      // continue to Wikipedia
    }

    const gameHintRegex =
      /videogioc|video game|gioco|playstation|nintendo|xbox|microsoft windows|steam|rpg|action|sviluppato|developed/i;

    for (const lang of ['it', 'en'] as const) {
      try {
        const wikiUrl = new URL(`https://${lang}.wikipedia.org/w/api.php`);
        wikiUrl.searchParams.set('action', 'query');
        wikiUrl.searchParams.set('generator', 'search');
        wikiUrl.searchParams.set(
          'gsrsearch',
          `${rawTitle} ${lang === 'it' ? 'videogioco' : 'video game'}`
        );
        wikiUrl.searchParams.set('gsrlimit', '5');
        wikiUrl.searchParams.set('prop', 'extracts');
        wikiUrl.searchParams.set('exintro', '1');
        wikiUrl.searchParams.set('explaintext', '1');
        wikiUrl.searchParams.set('exsentences', '4');
        wikiUrl.searchParams.set('format', 'json');
        wikiUrl.searchParams.set('origin', '*');

        const wikiRes = await fetch(wikiUrl.toString(), {
          headers: {
            'User-Agent': 'BacklogTrimmer/1.0 (https://backlogtrimmer.local)',
          },
          signal: AbortSignal.timeout(5500),
        });
        if (!wikiRes.ok) continue;
        const wikiJson = (await wikiRes.json()) as {
          query?: {
            pages?: Record<string, { title?: string; index?: number; extract?: string }>;
          };
        };
        const pages = Object.values(wikiJson.query?.pages ?? {}).sort(
          (a, b) => (a.index ?? 99) - (b.index ?? 99)
        );

        for (const page of pages) {
          const extract = page.extract?.trim();
          if (!extract || extract.length < 40) continue;
          const cleanWikiTitle = (page.title ?? '').replace(/\s*\([^)]+\)\s*$/, '');
          if (
            scoreTitle(cleanWikiTitle, rawTitle) >= 40 &&
            gameHintRegex.test(`${page.title ?? ''} ${extract}`)
          ) {
            const finalPayload = await finalizeResponse({
              description: extract,
              genres: [],
              source: lang === 'it' ? 'wikipedia-it' : 'wikipedia-en',
              forceItalian: lang === 'it',
            });
            res.json(finalPayload);
            return;
          }
        }

        for (const page of pages) {
          const extract = page.extract?.trim();
          if (!extract || extract.length < 40) continue;
          const cleanWikiTitle = (page.title ?? '').replace(/\s*\([^)]+\)\s*$/, '');
          if (scoreTitle(cleanWikiTitle, rawTitle) >= 45) {
            const finalPayload = await finalizeResponse({
              description: extract,
              genres: [],
              source: lang === 'it' ? 'wikipedia-it' : 'wikipedia-en',
              forceItalian: lang === 'it',
            });
            res.json(finalPayload);
            return;
          }
        }
      } catch {
        // try next fallback
      }
    }

    res.json({
      description: null,
      translated: false,
      genres: [],
      source: null,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      plugins: [
        {
          name: 'disable-vite-hmr-ws-client',
          enforce: 'post',
          transform(code, id) {
            if (id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
              return code.replace(
                /const transport = normalizeModuleRunnerTransport\([\s\S]*?\}\)\(\)\);/,
                'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, async send() {} });'
              );
            }
          },
        },
      ],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Backlog Trimmer running on http://0.0.0.0:${port}`);
  });
}

startServer();
