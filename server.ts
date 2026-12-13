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

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
