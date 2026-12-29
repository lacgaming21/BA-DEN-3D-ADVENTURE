import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { NextFunction, Request, Response } from 'express';

export type SupportedEncoding = 'br' | 'gzip' | null;

export const MIN_COMPRESS_BYTES = 256;
export const MAX_STATIC_CACHE_ENTRIES = 64;
export const MAX_STATIC_CACHE_FILE_BYTES = 4 * 1024 * 1024;

const COMPRESSIBLE_CONTENT_TYPE_RE =
  /^(?:text\/(?:html|plain|css|javascript|xml|csv)|application\/(?:javascript|x-javascript|json|manifest\+json|xml|rss\+xml|atom\+xml|wasm)|image\/svg\+xml)(?:\s*;|$)/i;

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.wasm': 'application/wasm',
};

const HASHED_ASSET_RE = /^\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(?:js|mjs|css|woff2?|png|jpe?g|webp|svg|avif)$/i;

/**
 * Strict Content-Security-Policy tailored to this app:
 * - No 'unsafe-inline' or 'unsafe-eval' in script-src (blocks injected JS / XSS).
 * - Allows same-origin assets, Google Fonts, data/blob images & textures,
 *   same-origin WebSocket (/ws), and optional Genie 4 WebRTC API endpoint.
 * - Does not restrict frame-ancestors so preview embeds continue to work.
 */
export function buildContentSecurityPolicy(): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "media-src 'self' blob: data:",
    "connect-src 'self' ws: wss: https://generativelanguage.googleapis.com https://fonts.googleapis.com https://fonts.gstatic.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

export function isCompressibleContentType(contentType: string | number | string[] | undefined): boolean {
  if (!contentType) return false;
  const raw = Array.isArray(contentType) ? contentType.join('; ') : String(contentType);
  return COMPRESSIBLE_CONTENT_TYPE_RE.test(raw.trim());
}

/**
 * Selects the best supported Content-Encoding ('br', 'gzip', or null) from Accept-Encoding,
 * respecting RFC 9110 quality factors (q=0 disables an encoding).
 */
export function selectContentEncoding(acceptEncodingHeader: string | string[] | undefined): SupportedEncoding {
  if (!acceptEncodingHeader) return null;
  const raw = Array.isArray(acceptEncodingHeader)
    ? acceptEncodingHeader.join(',')
    : acceptEncodingHeader;

  let brQ = -1;
  let gzipQ = -1;
  let wildcardQ = -1;

  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const segments = trimmed.split(';').map((s) => s.trim().toLowerCase());
    const token = segments[0];
    let q = 1;
    for (let i = 1; i < segments.length; i += 1) {
      const param = segments[i];
      if (param.startsWith('q=')) {
        const parsed = Number(param.slice(2));
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
          q = parsed;
        } else {
          q = 0;
        }
      }
    }
    if (token === 'br') brQ = q;
    else if (token === 'gzip' || token === 'x-gzip') gzipQ = Math.max(gzipQ, q);
    else if (token === '*') wildcardQ = q;
  }

  const effectiveBr = brQ >= 0 ? brQ : wildcardQ > 0 ? wildcardQ : 0;
  const effectiveGzip = gzipQ >= 0 ? gzipQ : wildcardQ > 0 ? wildcardQ : 0;

  if (effectiveBr <= 0 && effectiveGzip <= 0) return null;
  if (effectiveBr >= effectiveGzip && effectiveBr > 0) return 'br';
  return 'gzip';
}

export function getCacheControlForStaticPath(urlPath: string): string {
  const cleanPath = urlPath.split('?')[0] || '/';
  if (cleanPath === '/' || cleanPath.endsWith('.html')) {
    return 'public, max-age=60, s-maxage=300, stale-while-revalidate=600';
  }
  if (HASHED_ASSET_RE.test(cleanPath)) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=86400, stale-while-revalidate=604800';
}

export function appendVaryHeader(res: Response, value: string) {
  const existing = res.getHeader('Vary');
  if (!existing) {
    res.setHeader('Vary', value);
    return;
  }
  const current = Array.isArray(existing) ? existing.join(', ') : String(existing);
  const tokens = current
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (!tokens.includes(value.toLowerCase())) {
    res.setHeader('Vary', `${current}, ${value}`);
  }
}

export function etagMatchesIfNoneMatch(
  ifNoneMatchHeader: string | string[] | undefined,
  etag: string,
): boolean {
  if (!ifNoneMatchHeader) return false;
  const raw = Array.isArray(ifNoneMatchHeader) ? ifNoneMatchHeader.join(',') : ifNoneMatchHeader;
  if (raw.trim() === '*') return true;
  const normalizedTarget = etag.replace(/^W\//i, '').trim();
  return raw
    .split(',')
    .map((t) => t.trim().replace(/^W\//i, ''))
    .some((t) => t === normalizedTarget);
}

export interface EncodedAsset {
  contentType: string;
  cacheControl: string;
  hash: string;
  raw: Buffer;
  gzip: Buffer;
  br: Buffer;
}

export function encodeAssetBuffers(raw: Buffer, contentType: string, cacheControl: string): EncodedAsset {
  const hash = crypto.createHash('sha256').update(raw).digest('base64url').slice(0, 16);
  const gzip = zlib.gzipSync(raw, { level: 6 });
  const br = zlib.brotliCompressSync(raw, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
    },
  });
  return { contentType, cacheControl, hash, raw, gzip, br };
}

export function sendEncodedAsset(req: Request, res: Response, asset: EncodedAsset): void {
  const encoding = selectContentEncoding(req.headers['accept-encoding']);
  const useEncoding: SupportedEncoding =
    encoding === 'br' && asset.br.length < asset.raw.length
      ? 'br'
      : encoding === 'gzip' && asset.gzip.length < asset.raw.length
        ? 'gzip'
        : null;

  const body =
    useEncoding === 'br' ? asset.br : useEncoding === 'gzip' ? asset.gzip : asset.raw;
  const etag = useEncoding ? `W/"${asset.hash}-${useEncoding}"` : `W/"${asset.hash}"`;

  res.setHeader('Content-Type', asset.contentType);
  res.setHeader('Cache-Control', asset.cacheControl);
  res.setHeader('ETag', etag);
  appendVaryHeader(res, 'Accept-Encoding');

  if (etagMatchesIfNoneMatch(req.headers['if-none-match'], etag)) {
    res.status(304).end();
    return;
  }

  if (useEncoding) {
    res.setHeader('Content-Encoding', useEncoding);
  }
  res.setHeader('Content-Length', String(body.length));
  if (req.method === 'HEAD') {
    res.status(200).end();
    return;
  }
  res.status(200).end(body);
}

/**
 * Security headers middleware applied to all HTTP responses (HTML, static assets, APIs).
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Content-Security-Policy', buildContentSecurityPolicy());
  next();
}

/**
 * Zero-dependency dynamic response compression middleware using Node's built-in node:zlib.
 * Compresses HTML, JS, CSS, JSON, SVG, and plain text with Brotli or gzip.
 */
export function createCompressionMiddleware() {
  return function compressionMiddleware(req: Request, res: Response, next: NextFunction): void {
    if (req.method === 'HEAD' || req.headers.range) {
      next();
      return;
    }
    const encoding = selectContentEncoding(req.headers['accept-encoding']);
    if (!encoding) {
      next();
      return;
    }

    const origWrite = res.write.bind(res) as typeof res.write;
    const origEnd = res.end.bind(res) as typeof res.end;

    let stream: zlib.BrotliCompress | zlib.Gzip | null = null;
    let decided = false;
    let compressing = false;
    let destroyed = false;

    const cleanupStream = () => {
      destroyed = true;
      if (stream && !stream.destroyed) {
        stream.destroy();
      }
      stream = null;
    };
    res.on('close', cleanupStream);

    const canCompress = (initialChunkLen: number): boolean => {
      if (res.headersSent) return false;
      if (res.statusCode === 204 || res.statusCode === 206 || res.statusCode === 304) return false;
      if (res.getHeader('Content-Encoding')) return false;
      const contentType = res.getHeader('Content-Type');
      if (!isCompressibleContentType(contentType)) return false;

      const contentLenHeader = res.getHeader('Content-Length');
      if (contentLenHeader !== undefined) {
        const declared = Number(contentLenHeader);
        if (Number.isFinite(declared) && declared < MIN_COMPRESS_BYTES) {
          return false;
        }
      } else if (initialChunkLen > 0 && initialChunkLen < MIN_COMPRESS_BYTES) {
        return false;
      }
      return true;
    };

    const initCompressor = () => {
      res.setHeader('Content-Encoding', encoding);
      res.removeHeader('Content-Length');
      appendVaryHeader(res, 'Accept-Encoding');

      stream =
        encoding === 'br'
          ? zlib.createBrotliCompress({
              params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
            })
          : zlib.createGzip({ level: 6 });

      stream.on('data', (compressedChunk: Buffer) => {
        if (!destroyed) {
          origWrite(compressedChunk);
        }
      });
      stream.on('end', () => {
        if (!destroyed) {
          origEnd();
        }
      });
      stream.on('error', () => {
        if (!destroyed) {
          origEnd();
        }
      });
    };

    const toBuffer = (chunk: unknown, enc?: BufferEncoding): Buffer | null => {
      if (chunk === undefined || chunk === null || typeof chunk === 'function') return null;
      if (Buffer.isBuffer(chunk)) return chunk;
      if (chunk instanceof Uint8Array) return Buffer.from(chunk);
      if (typeof chunk === 'string') return Buffer.from(chunk, enc ?? 'utf8');
      return null;
    };

    res.write = ((chunk: unknown, encOrCb?: unknown, cb?: unknown): boolean => {
      const enc = typeof encOrCb === 'string' ? (encOrCb as BufferEncoding) : undefined;
      const callback =
        typeof encOrCb === 'function'
          ? (encOrCb as (err?: Error | null) => void)
          : typeof cb === 'function'
            ? (cb as (err?: Error | null) => void)
            : undefined;
      const buf = toBuffer(chunk, enc);

      if (!decided) {
        decided = true;
        if (buf && isCompressibleContentType(res.getHeader('Content-Type')) && !res.headersSent) {
          const contentLenHeader = res.getHeader('Content-Length');
          const declared = contentLenHeader !== undefined ? Number(contentLenHeader) : NaN;
          const statusOk = res.statusCode !== 204 && res.statusCode !== 206 && res.statusCode !== 304;
          if (
            statusOk &&
            !res.getHeader('Content-Encoding') &&
            (!Number.isFinite(declared) || declared >= MIN_COMPRESS_BYTES)
          ) {
            compressing = true;
            initCompressor();
          }
        }
      }

      if (compressing && stream && buf) {
        return stream.write(buf, callback);
      }
      return origWrite(chunk as string, enc as BufferEncoding, callback);
    }) as typeof res.write;

    res.end = ((chunk?: unknown, encOrCb?: unknown, cb?: unknown): Response => {
      const enc = typeof encOrCb === 'string' ? (encOrCb as BufferEncoding) : undefined;
      const callback =
        typeof encOrCb === 'function'
          ? (encOrCb as () => void)
          : typeof cb === 'function'
            ? (cb as () => void)
            : undefined;
      const buf = toBuffer(chunk, enc);

      if (!decided) {
        decided = true;
        if (buf && canCompress(buf.length)) {
          compressing = true;
          const compressed =
            encoding === 'br'
              ? zlib.brotliCompressSync(buf, {
                  params: {
                    [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
                    [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length,
                  },
                })
              : zlib.gzipSync(buf, { level: 6 });

          if (compressed.length < buf.length) {
            res.setHeader('Content-Encoding', encoding);
            res.setHeader('Content-Length', String(compressed.length));
            appendVaryHeader(res, 'Accept-Encoding');
            return origEnd(compressed, callback);
          }
          appendVaryHeader(res, 'Accept-Encoding');
          return origEnd(buf, callback);
        }
      }

      if (compressing && stream) {
        if (buf && buf.length > 0) {
          stream.end(buf);
        } else {
          stream.end();
        }
        if (callback) {
          stream.once('end', callback);
        }
        return res;
      }

      return origEnd(chunk as string, enc as BufferEncoding, callback);
    }) as typeof res.end;

    next();
  };
}

/**
 * Bounded in-memory cache of pre-compressed static files under dist/ so repeat
 * requests for HTML/JS/CSS return immediately without hitting disk or re-running zlib.
 */
export function createPrecompressedStaticMiddleware(distDir: string) {
  const resolvedDist = path.resolve(distDir);
  const cache = new Map<string, { mtimeMs: number; asset: EncodedAsset }>();

  const evictIfNeeded = () => {
    if (cache.size <= MAX_STATIC_CACHE_ENTRIES) return;
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  };

  return function precompressedStaticMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): void {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.headers.range) {
      next();
      return;
    }
    const rawPath = (req.path || '/').split('?')[0];
    if (rawPath.startsWith('/api/') || rawPath === '/ws' || rawPath === '/' || rawPath.endsWith('.html')) {
      next();
      return;
    }

    const ext = path.extname(rawPath).toLowerCase();
    const contentType = MIME_BY_EXT[ext];
    if (!contentType) {
      next();
      return;
    }

    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(rawPath);
    } catch {
      next();
      return;
    }

    const candidate = path.resolve(resolvedDist, `.${decodedPath}`);
    if (!candidate.startsWith(resolvedDist + path.sep)) {
      next();
      return;
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(candidate);
      if (!stat.isFile() || stat.size < MIN_COMPRESS_BYTES || stat.size > MAX_STATIC_CACHE_FILE_BYTES) {
        next();
        return;
      }
    } catch {
      next();
      return;
    }

    const cached = cache.get(candidate);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      sendEncodedAsset(req, res, cached.asset);
      return;
    }

    try {
      const raw = fs.readFileSync(candidate);
      const asset = encodeAssetBuffers(raw, contentType, getCacheControlForStaticPath(rawPath));
      cache.set(candidate, { mtimeMs: stat.mtimeMs, asset });
      evictIfNeeded();
      sendEncodedAsset(req, res, asset);
    } catch {
      next();
    }
  };
}
