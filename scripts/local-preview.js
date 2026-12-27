#!/usr/bin/env node
/**
 * Local review server for the OMNI Exchange membership preview.
 *
 *   node scripts/local-preview.js              # flag off (same as production)
 *   node scripts/local-preview.js --enable-preview
 *
 * Serves fictional sample JSON only. Never proxies writes to the live backend.
 * Never prints or embeds admin secrets or sample session tokens.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const FIXTURES = path.join(__dirname, 'fixtures');
const PORT = Number(process.env.PORT || 5500);
const ENABLE = process.argv.includes('--enable-preview');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function send(res, status, body, type) {
  res.writeHead(status, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function safeJoin(base, reqPath) {
  const decoded = decodeURIComponent((reqPath || '/').split('?')[0]);
  const cleaned = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  const full = path.join(base, cleaned);
  if (!full.startsWith(base)) return null;
  return full;
}

function serveFile(res, filePath) {
  fs.readFile(filePath, function (err, data) {
    if (err) {
      send(res, 404, 'Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    send(res, 200, data, TYPES[ext] || 'application/octet-stream');
  });
}

const server = http.createServer(function (req, res) {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = url.pathname;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Preview writes are not accepted. This local server never writes to the live backend.');
    return;
  }

  if (pathname === '/js/membership-preview-flag.js') {
    send(
      res,
      200,
      'window.OMNI_MEMBERSHIP_PREVIEW = ' + (ENABLE ? 'true' : 'false') + ';\n',
      TYPES['.js']
    );
    return;
  }

  if (pathname.indexOf('/local-preview/') === 0) {
    if (!ENABLE) {
      send(res, 404, 'Not Found');
      return;
    }
    const name = pathname.slice('/local-preview/'.length);
    if (!/^(ledger|usage|members|settings)\.json$/.test(name)) {
      send(res, 404, 'Not Found');
      return;
    }
    serveFile(res, path.join(FIXTURES, name));
    return;
  }

  let rel = pathname === '/' ? '/index.html' : pathname;
  if (!path.extname(rel) && fs.existsSync(path.join(ROOT, rel + '.html'))) {
    rel = rel + '.html';
  }
  const filePath = safeJoin(ROOT, rel);
  if (!filePath) {
    send(res, 400, 'Bad Request');
    return;
  }
  fs.stat(filePath, function (err, st) {
    if (err || !st.isFile()) {
      send(res, 404, 'Not Found');
      return;
    }
    serveFile(res, filePath);
  });
});

server.listen(PORT, '127.0.0.1', function () {
  process.stdout.write(
    'OMNI Exchange local review at http://127.0.0.1:' +
      PORT +
      (ENABLE
        ? '  [OMNI_MEMBERSHIP_PREVIEW on · fictional sample data]\n'
        : '  [OMNI_MEMBERSHIP_PREVIEW off]\n')
  );
});
