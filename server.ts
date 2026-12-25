import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_RESPONSE_BYTES = 25 * 1024 * 1024; // 25 MB limit for large M3U / XMLTV files
const FETCH_TIMEOUT_MS = 15000;

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateIp(lower.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Yanlış URL formatı.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Yalnız HTTP və HTTPS ünvanları dəstəklənir.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Yerli şəbəkə ünvanlarına giriş bloklanıb.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Şəxsi və ya daxili IP ünvanlarına giriş bloklanıb.');
    }
  } else {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) {
      throw new Error('Server ünvanı tapılmadı (DNS xətası).');
    }
    for (const rec of records) {
      if (isPrivateIp(rec.address)) {
        throw new Error('Şəxsi və ya daxili IP ünvanlarına giriş bloklanıb.');
      }
    }
  }
  return parsed;
}

async function readStreamWithLimit(response: globalThis.Response, limit: number): Promise<string> {
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > limit) {
    throw new Error('Fayl həcmi maksimum limiti (25 MB) aşır.');
  }
  if (!response.body) {
    return await response.text();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        throw new Error('Fayl həcmi maksimum limiti (25 MB) aşır.');
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Safe CORS proxy for M3U playlists, XMLTV EPG files, and Xtream Codes player_api.php
  // Note: credentials in URLs are never logged.
  app.post('/api/proxy-fetch', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'text';

    if (!rawUrl) {
      res.status(400).json({ ok: false, error: 'URL daxil edilməyib.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const targetUrl = await assertSafeExternalUrl(rawUrl);

      const upstream = await fetch(targetUrl.toString(), {
        method: mode === 'head' ? 'HEAD' : 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'AuraPlayIPTV/1.0 (Android TV)',
          Accept: mode === 'json' ? 'application/json' : '*/*',
        },
      });

      // Handle up to 1 safe redirect manually after validating target
      let finalRes = upstream;
      if (upstream.status >= 300 && upstream.status < 400) {
        const loc = upstream.headers.get('location');
        if (loc) {
          const nextUrl = new URL(loc, targetUrl).toString();
          await assertSafeExternalUrl(nextUrl);
          finalRes = await fetch(nextUrl, {
            method: mode === 'head' ? 'HEAD' : 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent': 'AuraPlayIPTV/1.0 (Android TV)',
              Accept: mode === 'json' ? 'application/json' : '*/*',
            },
          });
        }
      }

      if (!finalRes.ok) {
        res.status(200).json({
          ok: false,
          status: finalRes.status,
          error: `Server xətası: HTTP ${finalRes.status} ${finalRes.statusText}`,
        });
        return;
      }

      if (mode === 'head') {
        res.json({
          ok: true,
          status: finalRes.status,
          contentType: finalRes.headers.get('content-type') || '',
          contentLength: finalRes.headers.get('content-length') || null,
        });
        return;
      }

      const body = await readStreamWithLimit(finalRes, MAX_RESPONSE_BYTES);
      res.json({
        ok: true,
        status: finalRes.status,
        contentType: finalRes.headers.get('content-type') || '',
        body,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'Bağlantı vaxtı bitdi (15 saniyə).'
            : err.message
          : 'Bilinməyən şəbəkə xətası.';
      res.status(200).json({ ok: false, error: message });
    } finally {
      clearTimeout(timer);
    }
  });

  // Check if built dist exists for production, otherwise mount Vite dev middleware
  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AuraPlay IPTV server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
