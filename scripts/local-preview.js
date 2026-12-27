#!/usr/bin/env node
/**
 * Local review server for the OMNI Exchange membership preview.
 *
 *   node scripts/local-preview.js              # flag off (same as production)
 *   node scripts/local-preview.js --enable-preview
 *
 * Serves a same-origin mock of the membership preview read API.
 * Display-only kingdom sessions are not accepted.
 * Never proxies writes to the live backend.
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

function sendJson(res, status, payload) {
  send(res, status, JSON.stringify(payload), TYPES['.json']);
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

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, name), 'utf8'));
}

function header(req, name) {
  return String(req.headers[name] || '').trim();
}

function memberSession(req) {
  const auth = header(req, 'authorization');
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return header(req, 'x-omni-member-session');
}

function googleToken(req) {
  return header(req, 'x-omni-google-id-token') || header(req, 'x-omni-google-credential');
}

function localSampleReview(req) {
  return ENABLE && header(req, 'x-omni-local-sample-review') === '1';
}

function hasProof(req) {
  return !!(memberSession(req) || googleToken(req) || localSampleReview(req));
}

function isLocalSteward(req) {
  if (localSampleReview(req)) return true;
  const role = header(req, 'x-omni-local-steward-role');
  // Role headers from the browser are ignored. Steward proof must be a real credential
  // checked by the live backend. This local mock only opens for labeled sample review
  // or when a later local backend proxy is added. A display-only session is never proof.
  if (role) return false;
  return false;
}

const server = http.createServer(function (req, res) {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = url.pathname;

  if (pathname === '/api/membership-preview/session/revoke' && req.method === 'POST') {
    if (!ENABLE) {
      sendJson(res, 404, { detail: 'Not Found' });
      return;
    }
    sendJson(res, 200, { ok: true, revoked: true, local_mock: true });
    return;
  }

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

  if (pathname === '/api/membership-preview/status') {
    if (!ENABLE) {
      sendJson(res, 404, { detail: 'Not Found' });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      preview: true,
      sample: true,
      flag: 'OMNI_MEMBERSHIP_PREVIEW',
      store: 'separate_preview_store',
      live_member_store_writes: false,
      stripe_calls: false,
      local_mock: true,
    });
    return;
  }

  if (pathname === '/api/membership-preview/admin/ledger') {
    if (!ENABLE) {
      sendJson(res, 404, { detail: 'Not Found' });
      return;
    }
    if (!isLocalSteward(req)) {
      sendJson(res, 401, { detail: 'Steward authorization required' });
      return;
    }
    sendJson(res, 200, readFixture('ledger.json'));
    return;
  }

  if (pathname === '/api/membership-preview/me') {
    if (!ENABLE) {
      sendJson(res, 404, { detail: 'Not Found' });
      return;
    }
    if (!localSampleReview(req) && !memberSession(req) && !googleToken(req)) {
      sendJson(res, 401, { detail: 'Sign-in required' });
      return;
    }
    const usage = readFixture('usage.json');
    const sample = usage.prev_ada || usage.prev_ben;
    sendJson(res, 200, { ok: true, sample: true, member: sample.member });
    return;
  }

  if (pathname === '/api/membership-preview/me/usage') {
    if (!ENABLE) {
      sendJson(res, 404, { detail: 'Not Found' });
      return;
    }
    if (!hasProof(req) || (!memberSession(req) && !googleToken(req) && !localSampleReview(req))) {
      sendJson(res, 401, { detail: 'Sign-in required' });
      return;
    }
    const usage = readFixture('usage.json');
    sendJson(res, 200, usage.prev_ben);
    return;
  }

  if (pathname.indexOf('/api/membership-preview') === 0) {
    sendJson(res, ENABLE ? 401 : 404, { detail: ENABLE ? 'Steward authorization required' : 'Not Found' });
    return;
  }

  if (pathname.indexOf('/local-preview/') === 0) {
    if (!ENABLE || !localSampleReview(req)) {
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
