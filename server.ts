import dotenv from 'dotenv';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { Readable } from 'node:stream';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const MAX_TEXT_BYTES = 12 * 1024 * 1024; // 12 MB for large M3U / XMLTV feeds
const MAX_MEDIA_BYTES = 32 * 1024 * 1024; // 32 MB safety cap for single segment
const MAX_REDIRECTS = 5;

function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast & reserved
    return false;
  }
  if (version === 6) {
    const normalized = ip.toLowerCase();
    if (
      normalized === '::' ||
      normalized === '::1' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80:') ||
      normalized.startsWith('ff')
    ) {
      return true;
    }
    const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) {
      return isPrivateIp(mapped[1]);
    }
    return false;
  }
  return true;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) {
    throw new Error('Etibarsız URL ünvanı.');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL formatı düzgün deyil.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Yalnız HTTP və HTTPS ünvanlarına icazə verilir.');
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Daxili şəbəkə ünvanlarına giriş bloklanıb.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Şəxsi və ya lokal IP ünvanlarına giriş bloklanıb.');
    }
    return parsed;
  }
  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records.length) {
    throw new Error('Domen ünvanı tapılmadı.');
  }
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('Təhlükəsizlik səbəbilə daxili IP ünvanı bloklanıb.');
    }
  }
  return parsed;
}

function buildSafeHeaders(referer?: string, userAgent?: string, range?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': DEFAULT_USER_AGENT,
    Accept: '*/*',
  };
  if (userAgent && typeof userAgent === 'string' && userAgent.length <= 256) {
    headers['User-Agent'] = userAgent.replace(/[\r\n]/g, '').trim();
  }
  if (referer && typeof referer === 'string' && referer.length <= 512) {
    try {
      const refUrl = new URL(referer.trim());
      if (refUrl.protocol === 'http:' || refUrl.protocol === 'https:') {
        headers['Referer'] = refUrl.href;
        headers['Origin'] = refUrl.origin;
      }
    } catch {
      // ignore invalid referer
    }
  }
  if (range && typeof range === 'string' && /^bytes=\d*-\d*$/.test(range.trim())) {
    headers['Range'] = range.trim();
  }
  return headers;
}

async function fetchWithSafeRedirects(
  initialUrl: string,
  headers: Record<string, string>,
  timeoutMs = 12000
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  let currentUrl = initialUrl;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const validated = await validateExternalUrl(currentUrl);
    const response = await fetch(validated.href, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return { response, finalUrl: validated.href };
      }
      currentUrl = new URL(location, validated.href).href;
      continue;
    }
    return { response, finalUrl: validated.href };
  }
  throw new Error('Çoxsaylı yönləndirmə (redirect) limiti aşıldı.');
}

function makeProxyUrl(targetUrl: string, referer?: string, userAgent?: string): string {
  const params = new URLSearchParams();
  params.set('url', targetUrl);
  if (referer) params.set('referer', referer);
  if (userAgent) params.set('ua', userAgent);
  return `/api/hls-proxy?${params.toString()}`;
}

function rewriteHlsManifest(
  manifest: string,
  baseUrl: string,
  referer?: string,
  userAgent?: string
): string {
  const lines = manifest.split(/\r?\n/);
  const rewritten = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.startsWith('#')) {
      // Rewrite URI="..." attributes inside tags such as #EXT-X-KEY, #EXT-X-MAP, #EXT-X-MEDIA
      return line.replace(/URI="([^"]+)"/gi, (_match, rawUri: string) => {
        try {
          const resolved = new URL(rawUri, baseUrl).href;
          if (!resolved.startsWith('http://') && !resolved.startsWith('https://')) {
            return `URI="${rawUri}"`;
          }
          return `URI="${makeProxyUrl(resolved, referer, userAgent)}"`;
        } catch {
          return `URI="${rawUri}"`;
        }
      });
    }
    try {
      const resolved = new URL(trimmed, baseUrl).href;
      if (!resolved.startsWith('http://') && !resolved.startsWith('https://')) {
        return line;
      }
      return makeProxyUrl(resolved, referer, userAgent);
    } catch {
      return line;
    }
  });
  return rewritten.join('\n');
}

async function readTextWithLimit(response: globalThis.Response, maxBytes: number): Promise<string> {
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    throw new Error('Cavab həcmi icazə verilən maksimum limiti aşır.');
  }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('Cavab həcmi icazə verilən maksimum limiti aşır.');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf-8');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'AuraPlay IPTV Proxy' });
  });

  // Fetch remote M3U playlist, XMLTV EPG, or Xtream API JSON without browser CORS blocks
  app.get('/api/fetch-text', async (req: Request, res: Response) => {
    const target = typeof req.query.url === 'string' ? req.query.url : '';
    const referer = typeof req.query.referer === 'string' ? req.query.referer : undefined;
    const ua = typeof req.query.ua === 'string' ? req.query.ua : undefined;

    try {
      const headers = buildSafeHeaders(referer, ua);
      const { response, finalUrl } = await fetchWithSafeRedirects(target, headers, 15000);
      if (!response.ok) {
        res.status(response.status).json({
          ok: false,
          status: response.status,
          error: `Uzaq server HTTP ${response.status} xətası qaytardı.`,
          finalUrl,
        });
        return;
      }
      const text = await readTextWithLimit(response, MAX_TEXT_BYTES);
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('X-Final-Url', finalUrl);
      res.setHeader('Cache-Control', 'no-store');
      res.send(text);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Məlumat yüklənərkən xəta baş verdi.';
      res.status(400).json({ ok: false, error: message });
    }
  });

  // Proxy HLS manifests (.m3u8) and segments (.ts, .m4s, .aac, .key) with URI rewriting
  app.get('/api/hls-proxy', async (req: Request, res: Response) => {
    const target = typeof req.query.url === 'string' ? req.query.url : '';
    const referer = typeof req.query.referer === 'string' ? req.query.referer : undefined;
    const ua = typeof req.query.ua === 'string' ? req.query.ua : undefined;
    const range = typeof req.headers.range === 'string' ? req.headers.range : undefined;

    try {
      const headers = buildSafeHeaders(referer, ua, range);
      const { response, finalUrl } = await fetchWithSafeRedirects(target, headers, 12000);

      res.setHeader('Cache-Control', 'no-store');

      if (!response.ok && response.status !== 206) {
        res.status(response.status).json({
          ok: false,
          status: response.status,
          error: `Axın serveri HTTP ${response.status} qaytardı.`,
        });
        return;
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const lowerUrl = finalUrl.toLowerCase().split('?')[0];
      const looksLikePlaylist =
        contentType.includes('mpegurl') ||
        contentType.includes('m3u') ||
        lowerUrl.endsWith('.m3u8') ||
        lowerUrl.endsWith('.m3u');

      if (looksLikePlaylist) {
        const text = await readTextWithLimit(response, 4 * 1024 * 1024);
        if (text.trimStart().startsWith('#EXTM3U')) {
          const rewritten = rewriteHlsManifest(text, finalUrl, referer, ua);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.send(rewritten);
          return;
        }
        res.status(502).json({
          ok: false,
          error: 'Server etibarlı #EXTM3U HLS manifesti qaytarmadı.',
        });
        return;
      }

      const contentLength = Number(response.headers.get('content-length') || 0);
      if (contentLength > MAX_MEDIA_BYTES) {
        res.status(413).json({ ok: false, error: 'Media seqmentinin həcmi limiti aşır.' });
        return;
      }

      res.status(response.status);
      if (contentType) res.setHeader('Content-Type', contentType);
      const acceptRanges = response.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = response.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      if (contentLength > 0) res.setHeader('Content-Length', String(contentLength));

      if (!response.body) {
        res.end();
        return;
      }
      const nodeStream = Readable.fromWeb(response.body as unknown as import('node:stream/web').ReadableStream);
      req.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).end();
        } else {
          res.end();
        }
      });
      nodeStream.pipe(res);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Axın proksisi xətası.';
      if (!res.headersSent) {
        res.status(502).json({ ok: false, error: message });
      }
    }
  });

  // Live probe endpoint: checks HTTP status, redirects, CORS headers, #EXTM3U validity, and first segment
  app.get('/api/probe-stream', async (req: Request, res: Response) => {
    const target = typeof req.query.url === 'string' ? req.query.url : '';
    const referer = typeof req.query.referer === 'string' ? req.query.referer : undefined;
    const ua = typeof req.query.ua === 'string' ? req.query.ua : undefined;
    const started = Date.now();

    try {
      const headers = buildSafeHeaders(referer, ua);
      const { response, finalUrl } = await fetchWithSafeRedirects(target, headers, 8000);
      const status = response.status;
      const cors = response.headers.get('access-control-allow-origin') || null;
      const contentType = response.headers.get('content-type') || '';
      const isHttpCleartext = finalUrl.startsWith('http://');

      if (!response.ok) {
        res.json({
          ok: false,
          url: target,
          finalUrl,
          status,
          cors,
          contentType,
          isHttpCleartext,
          needsProxy: false,
          manifestValid: false,
          segmentStatus: null,
          latencyMs: Date.now() - started,
          reason:
            status === 403
              ? 'Giriş qadağandır (HTTP 403 — geo-blok və ya token/referer tələb olunur).'
              : status === 404
                ? 'Axın tapılmadı (HTTP 404).'
                : `Server HTTP ${status} xətası qaytardı.`,
        });
        return;
      }

      const text = await readTextWithLimit(response, 1024 * 1024);
      const manifestValid = text.includes('#EXTM3U');
      let segmentStatus: number | null = null;
      let segmentContentType = '';
      let segmentCors: string | null = null;
      let codecs: string | null = null;
      let resolution: string | null = null;

      if (manifestValid) {
        const codecMatch = text.match(/CODECS="([^"]+)"/i);
        if (codecMatch) codecs = codecMatch[1];
        const resMatch = text.match(/RESOLUTION=(\d+x\d+)/i);
        if (resMatch) resolution = resMatch[1];

        const firstRef = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find((l) => l && !l.startsWith('#'));

        if (firstRef) {
          try {
            let nextUrl = new URL(firstRef, finalUrl).href;
            const r2 = await fetchWithSafeRedirects(nextUrl, headers, 7000);
            const r2ct = (r2.response.headers.get('content-type') || '').toLowerCase();
            if (r2.response.ok && (r2ct.includes('mpegurl') || nextUrl.includes('.m3u8'))) {
              const b2 = await readTextWithLimit(r2.response, 1024 * 1024);
              const segRef = b2
                .split(/\r?\n/)
                .map((l) => l.trim())
                .find((l) => l && !l.startsWith('#'));
              if (segRef) {
                const segUrl = new URL(segRef, r2.finalUrl).href;
                const r3 = await fetchWithSafeRedirects(
                  segUrl,
                  buildSafeHeaders(referer, ua, 'bytes=0-1023'),
                  7000
                );
                segmentStatus = r3.response.status;
                segmentContentType = r3.response.headers.get('content-type') || '';
                segmentCors = r3.response.headers.get('access-control-allow-origin');
                r3.response.body?.cancel().catch(() => {});
              }
            } else {
              segmentStatus = r2.response.status;
              segmentContentType = r2ct;
              segmentCors = r2.response.headers.get('access-control-allow-origin');
              r2.response.body?.cancel().catch(() => {});
            }
          } catch {
            segmentStatus = 0;
          }
        }
      }

      const corsMissing =
        !cors || (cors !== '*' && !cors.startsWith('https://')) || (segmentStatus !== null && segmentStatus > 0 && segmentCors !== '*' && !segmentCors?.startsWith('https://'));
      const needsProxy = isHttpCleartext || corsMissing;

      const segmentOk = segmentStatus === null || (segmentStatus >= 200 && segmentStatus < 300);
      res.json({
        ok: manifestValid && segmentOk,
        url: target,
        finalUrl,
        status,
        cors,
        contentType,
        isHttpCleartext,
        needsProxy,
        manifestValid,
        segmentStatus,
        segmentContentType,
        segmentCors,
        codecs,
        resolution,
        latencyMs: Date.now() - started,
        reason: !manifestValid
          ? 'Cavab etibarlı HLS (#EXTM3U) formatında deyil.'
          : !segmentOk
            ? `Video seqmenti açıla bilmədi (HTTP ${segmentStatus || 'şəbəkə xətası'}).`
            : needsProxy
              ? 'Axın əlçatandır, lakin CORS və ya HTTP səbəbilə proksi/ExoPlayer tələb olunur.'
              : 'Axın birbaşa və etibarlı şəkildə əlçatandır.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Bağlantı zamanı xəta.';
      res.json({
        ok: false,
        url: target,
        finalUrl: target,
        status: 0,
        cors: null,
        contentType: '',
        isHttpCleartext: target.startsWith('http://'),
        needsProxy: false,
        manifestValid: false,
        segmentStatus: null,
        latencyMs: Date.now() - started,
        reason: message,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AuraPlay IPTV server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AuraPlay IPTV server:', err);
  process.exit(1);
});
