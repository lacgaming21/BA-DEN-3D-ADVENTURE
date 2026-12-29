import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  buildContentSecurityPolicy,
  encodeAssetBuffers,
  etagMatchesIfNoneMatch,
  getCacheControlForStaticPath,
  isCompressibleContentType,
  selectContentEncoding,
} from './httpPerfAndSecurity';

test('buildContentSecurityPolicy enforces strict script-src without unsafe-inline or unsafe-eval', () => {
  const csp = buildContentSecurityPolicy();
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'(?:;|$)/);
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/);
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-eval'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
  assert.match(csp, /form-action 'self'/);
  assert.match(csp, /connect-src[^;]*wss:/);
  assert.match(csp, /font-src[^;]*https:\/\/fonts\.gstatic\.com/);
});

test('selectContentEncoding prefers br over gzip and respects q=0 exclusions', () => {
  assert.equal(selectContentEncoding('gzip, deflate, br'), 'br');
  assert.equal(selectContentEncoding('gzip, deflate'), 'gzip');
  assert.equal(selectContentEncoding('br;q=0, gzip;q=0.8'), 'gzip');
  assert.equal(selectContentEncoding('br;q=0, gzip;q=0'), null);
  assert.equal(selectContentEncoding('gzip;q=1.0, br;q=0.5'), 'gzip');
  assert.equal(selectContentEncoding(undefined), null);
  assert.equal(selectContentEncoding('*'), 'br');
});

test('isCompressibleContentType matches text/JS/JSON/SVG and skips binary media', () => {
  assert.equal(isCompressibleContentType('text/html; charset=utf-8'), true);
  assert.equal(isCompressibleContentType('application/javascript; charset=UTF-8'), true);
  assert.equal(isCompressibleContentType('application/json'), true);
  assert.equal(isCompressibleContentType('image/svg+xml'), true);
  assert.equal(isCompressibleContentType('image/png'), false);
  assert.equal(isCompressibleContentType('font/woff2'), false);
  assert.equal(isCompressibleContentType('video/mp4'), false);
  assert.equal(isCompressibleContentType(undefined), false);
});

test('getCacheControlForStaticPath applies short public cache to HTML and immutable cache to hashed assets', () => {
  assert.match(getCacheControlForStaticPath('/'), /public,.*s-maxage=/);
  assert.match(getCacheControlForStaticPath('/index.html'), /public,.*s-maxage=/);
  assert.equal(
    getCacheControlForStaticPath('/assets/index-DckOT5ws.js'),
    'public, max-age=31536000, immutable',
  );
  assert.equal(
    getCacheControlForStaticPath('/assets/index-CPmFxZ4S.css'),
    'public, max-age=31536000, immutable',
  );
  assert.match(getCacheControlForStaticPath('/assets/aistudio/photo.png'), /max-age=86400/);
});

test('encodeAssetBuffers compresses HTML cleanly with both gzip and brotli', () => {
  const sample = Buffer.from(
    '<!doctype html><html lang="vi"><head><title>Nui Ba Den</title></head><body>' +
      '<div>Khu Du Lich Nui Ba Den 986m</div>'.repeat(30) +
      '</body></html>',
  );
  const asset = encodeAssetBuffers(sample, 'text/html; charset=utf-8', getCacheControlForStaticPath('/'));
  assert.ok(asset.gzip.length < sample.length);
  assert.ok(asset.br.length < sample.length);
  assert.equal(zlib.gunzipSync(asset.gzip).toString('utf8'), sample.toString('utf8'));
  assert.equal(zlib.brotliDecompressSync(asset.br).toString('utf8'), sample.toString('utf8'));
});

test('etagMatchesIfNoneMatch handles weak tags, lists, and wildcard', () => {
  assert.equal(etagMatchesIfNoneMatch('W/"abc-br"', 'W/"abc-br"'), true);
  assert.equal(etagMatchesIfNoneMatch('"other", W/"abc-br"', 'W/"abc-br"'), true);
  assert.equal(etagMatchesIfNoneMatch('*', 'W/"abc-br"'), true);
  assert.equal(etagMatchesIfNoneMatch('W/"abc-gzip"', 'W/"abc-br"'), false);
  assert.equal(etagMatchesIfNoneMatch(undefined, 'W/"abc-br"'), false);
});
