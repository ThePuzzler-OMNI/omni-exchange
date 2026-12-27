/**
 * OMNI Exchange — sister side of the One Mission kingdom handoff.
 *
 * Hub: https://onemissionnetworkandinstitute.org
 * Sign in:  GET  /api/kingdom/handoff/start?return=<absolute URL, no hash>
 * Sign out: GET  /api/kingdom/handoff/signout?return=<absolute URL, no hash>
 * Verify:   POST /api/kingdom/handoff/verify  JSON {token} as text/plain  (no cookies)
 *           text/plain keeps the browser on a CORS simple request. Azure Static
 *           Web Apps strips CORS headers on OPTIONS preflights to this path.
 *
 * After a verified handoff, the display name lives in localStorage under
 * "omni_kingdom_session" for 14 days. This is display state only.
 * The handoff token is never stored and never logged.
 *
 * Loaded by js/site-chrome.js. A page that does not load site-chrome can
 * include this file directly; it will mount into the header nav, or add
 * an account bar when the page has no chrome.
 */
(function (factory) {
  var api = factory();
  if (typeof window !== 'undefined' && window.document) {
    window.OmniKingdomAuth = api;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        api.boot();
      });
    } else {
      api.boot();
    }
  }
  if (typeof module === 'object' && module && module.exports && typeof window === 'undefined') {
    module.exports = api;
  }
})(function () {
  'use strict';

  var HUB = 'https://onemissionnetworkandinstitute.org';
  var PROFILE_URL = HUB + '/profile.html';
  var START_URL = HUB + '/api/kingdom/handoff/start';
  var SIGNOUT_URL = HUB + '/api/kingdom/handoff/signout';
  var VERIFY_URL = HUB + '/api/kingdom/handoff/verify';
  var STEWARD_SESSION_URL = HUB + '/api/kingdom/handoff/steward-session';
  var MEMBER_SESSION_URL = HUB + '/api/kingdom/handoff/member-session';
  var STEWARD_SESSION_KEY = 'omni_steward_session';
  var MEMBER_SESSION_KEY = 'omni_member_preview_session';
  var MEMBER_UNLINKED_KEY = 'omni_member_preview_unlinked';
  var SESSION_KEY = 'omni_kingdom_session';
  var SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
  var MAX_TOKEN_LEN = 4096;

  var AUTH_CSS =
    'header[data-site-chrome] .net-nav-desktop{display:flex;align-items:center;}' +
    '@media (max-width:767px){' +
    'header[data-site-chrome] .net-nav-desktop>a:not([data-omni-kingdom-link]){display:none;}' +
    '}' +
    '.omni-kingdom-auth{display:inline-flex;align-items:center;flex:0 0 auto;gap:0.15rem;white-space:nowrap;}' +
    'a[data-omni-kingdom-link]{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:44px;min-width:44px;padding:0 0.5rem;color:rgba(139,154,171,0.85);font:inherit;font-size:0.875rem;line-height:1.2;text-decoration:none;white-space:nowrap;flex:0 0 auto;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:rgba(196,163,90,0.28);}' +
    'a[data-omni-kingdom-link]:hover{color:#e8e4d9;}' +
    'a[data-omni-kingdom-link]:focus-visible{outline:2px solid rgba(196,163,90,0.7);outline-offset:2px;color:#e8e4d9;}' +
    'a[data-omni-kingdom-link="name"]{max-width:6.5rem;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:#e8e4d9;}' +
    '@media (max-width:479px){a[data-omni-kingdom-link="name"]{display:none;}}' +
    'nav.omni-kingdom-auth-bar{display:flex;justify-content:flex-end;align-items:center;min-height:3.5rem;padding:0 1.25rem;background:rgba(10,15,20,0.92);border-bottom:1px solid rgba(255,255,255,0.05);position:sticky;top:0;z-index:40;}' +
    'header .net-nav-desktop .omni-kingdom-auth,nav.omni-kingdom-auth-bar .omni-kingdom-auth{display:inline-flex;}';

  function charsOf(s) {
    if (typeof Array.from === 'function') return Array.from(s);
    return String(s).split('');
  }

  function decodePart(s) {
    try {
      return decodeURIComponent(s);
    } catch (e) {
      return s;
    }
  }

  function cleanName(name) {
    if (typeof name !== 'string') return '';
    var s = name.replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
    var chars = charsOf(s);
    if (chars.length > 80) s = chars.slice(0, 80).join('');
    return s;
  }

  function cleanProv(prov) {
    if (typeof prov !== 'string') return '';
    var s = prov.trim().toLowerCase();
    return /^[a-z0-9_-]{1,32}$/.test(s) ? s : '';
  }

  function firstName(name) {
    if (typeof name !== 'string' || name.indexOf('@') !== -1) return '';
    var s = cleanName(name);
    if (!s) return '';
    var part = s.split(' ')[0];
    var chars = charsOf(part);
    if (chars.length > 18) return chars.slice(0, 17).join('') + '\u2026';
    return part;
  }

  function returnUrl(loc) {
    if (!loc) return '';
    return String(loc.origin || '') + String(loc.pathname || '') + String(loc.search || '');
  }

  function isLocalHostName(hostname) {
    var h = String(hostname || '').toLowerCase();
    return h === 'localhost' || h === '127.0.0.1';
  }

  function hubBase(env) {
    env = env || {};
    var loc = env.location || (typeof window !== 'undefined' ? window.location : null) || {};
    if (!isLocalHostName(loc.hostname)) return HUB;
    var custom = env.hubOrigin;
    if (!custom && typeof window !== 'undefined') custom = window.OMNI_PREVIEW_HUB;
    custom = String(custom || '').replace(/\/$/, '');
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(custom)) return custom;
    return HUB;
  }

  function hubUrl(env, path) {
    return hubBase(env) + path;
  }

  function signInHref(loc) {
    return hubUrl({ location: loc }, '/api/kingdom/handoff/start') + '?return=' + encodeURIComponent(returnUrl(loc));
  }

  function signOutHref(loc) {
    return hubUrl({ location: loc }, '/api/kingdom/handoff/signout') + '?return=' + encodeURIComponent(returnUrl(loc));
  }

  function hashParam(loc, name) {
    var hash = String((loc && loc.hash) || '');
    if (hash.charAt(0) === '#') hash = hash.slice(1);
    if (!hash) return null;
    var parts = hash.split('&');
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part) continue;
      var eq = part.indexOf('=');
      var rawKey = eq === -1 ? part : part.slice(0, eq);
      if (decodePart(rawKey) !== name) continue;
      if (eq === -1) return '';
      return decodePart(part.slice(eq + 1));
    }
    return null;
  }

  function stripHashParams(loc, keys) {
    var path = String((loc && loc.pathname) || '') + String((loc && loc.search) || '');
    var hash = String((loc && loc.hash) || '');
    if (hash.charAt(0) === '#') hash = hash.slice(1);
    if (!hash) return path;
    var drop = {};
    var k;
    for (k = 0; k < keys.length; k++) drop[keys[k]] = true;
    var keep = [];
    var parts = hash.split('&');
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part) continue;
      var eq = part.indexOf('=');
      var rawKey = eq === -1 ? part : part.slice(0, eq);
      if (!drop[decodePart(rawKey)]) keep.push(part);
    }
    return keep.length ? path + '#' + keep.join('&') : path;
  }

  function clearSession(storage) {
    if (!storage) return;
    try {
      storage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function previewFlagOn(env) {
    env = env || {};
    if (env.previewEnabled === true) return true;
    if (env.previewEnabled === false) return false;
    try {
      if (typeof window !== 'undefined' && window.OmniMembershipPreview && window.OmniMembershipPreview.siteFlagEnabled) {
        return window.OmniMembershipPreview.siteFlagEnabled() === true;
      }
      if (typeof window !== 'undefined' && window.OmniMembershipPreview && window.OmniMembershipPreview.flagEnabled) {
        return window.OmniMembershipPreview.flagEnabled() === true;
      }
    } catch (e) {}
    return false;
  }

  function previewReady(env) {
    return Promise.resolve(previewFlagOn(env));
  }

  function expiryMs(value) {
    if (value == null || value === '') return 0;
    if (typeof value === 'string' && String(value).indexOf('T') !== -1) {
      var parsed = Date.parse(value);
      return isFinite(parsed) ? parsed : 0;
    }
    var n = Number(value);
    if (!isFinite(n) || n <= 0) return 0;
    return n < 1e12 ? n * 1000 : n;
  }

  function sessionStore(env) {
    if (env && env.sessionStorage) return env.sessionStorage;
    try {
      return window.sessionStorage;
    } catch (e) {
      return null;
    }
  }

  function clearStewardSession(storage) {
    if (!storage) return;
    try {
      storage.removeItem(STEWARD_SESSION_KEY);
    } catch (e) {}
  }

  function clearMemberPreviewSession(storage) {
    if (!storage) return;
    try {
      storage.removeItem(MEMBER_SESSION_KEY);
      storage.removeItem(MEMBER_UNLINKED_KEY);
    } catch (e) {}
  }

  function clearPreviewSessions(storage) {
    clearStewardSession(storage);
    clearMemberPreviewSession(storage);
  }

  function readStewardSession(storage, now) {
    if (!storage) return null;
    var raw;
    try {
      raw = storage.getItem(STEWARD_SESSION_KEY);
    } catch (e) {
      return null;
    }
    if (!raw) return null;
    var data;
    try {
      data = JSON.parse(raw);
    } catch (e2) {
      clearStewardSession(storage);
      return null;
    }
    var token = data && typeof data.session_token === 'string' ? data.session_token.trim() : '';
    var exp = Number(data && data.expires_at);
    var t = typeof now === 'number' ? now : Date.now();
    if (!token || !isFinite(exp) || exp <= t) {
      clearStewardSession(storage);
      return null;
    }
    return { session_token: token, expires_at: exp };
  }

  function writeStewardSession(storage, fields, now) {
    if (!storage || !fields) return null;
    var token = typeof fields.session_token === 'string' ? fields.session_token.trim() : '';
    if (!token) return null;
    var t = typeof now === 'number' ? now : Date.now();
    var exp = Number(fields.expires_at);
    if (!isFinite(exp) || exp <= 0) {
      var ttl = Number(fields.ttl_sec);
      exp = t + (isFinite(ttl) && ttl > 0 ? ttl : 900) * 1000;
    } else if (exp < 1e12) {
      exp = exp * 1000;
    }
    if (exp <= t) return null;
    var saved = { session_token: token, expires_at: exp };
    try {
      storage.setItem(STEWARD_SESSION_KEY, JSON.stringify(saved));
    } catch (e) {
      return null;
    }
    return saved;
  }

  function readMemberPreviewSession(storage, now) {
    if (!storage) return null;
    var raw;
    try {
      raw = storage.getItem(MEMBER_SESSION_KEY);
    } catch (e) {
      return null;
    }
    if (!raw) return null;
    var data;
    try {
      data = JSON.parse(raw);
    } catch (e2) {
      clearMemberPreviewSession(storage);
      return null;
    }
    var token = data && typeof data.session_token === 'string' ? data.session_token.trim() : '';
    var exp = expiryMs(data && data.expires_at);
    var t = typeof now === 'number' ? now : Date.now();
    if (!token || !exp || exp <= t) {
      clearMemberPreviewSession(storage);
      return null;
    }
    return { session_token: token, expires_at: exp, role: 'member' };
  }

  function writeMemberPreviewSession(storage, fields, now) {
    if (!storage || !fields) return null;
    var token = typeof fields.session_token === 'string' ? fields.session_token.trim() : '';
    if (!token || fields.role !== 'member') return null;
    if (fields.token_type && fields.token_type !== 'preview_member') return null;
    var t = typeof now === 'number' ? now : Date.now();
    var exp = expiryMs(fields.expires_at);
    if (!exp) {
      var ttl = Number(fields.ttl_sec);
      exp = t + (isFinite(ttl) && ttl > 0 ? ttl : 72 * 60 * 60) * 1000;
    }
    if (exp <= t) return null;
    var saved = { session_token: token, expires_at: exp, role: 'member', token_type: 'preview_member' };
    try {
      storage.setItem(MEMBER_SESSION_KEY, JSON.stringify(saved));
      storage.removeItem(MEMBER_UNLINKED_KEY);
    } catch (e) {
      return null;
    }
    return saved;
  }

  function markMemberUnlinked(storage) {
    if (!storage) return;
    try {
      storage.removeItem(MEMBER_SESSION_KEY);
      storage.setItem(MEMBER_UNLINKED_KEY, '1');
    } catch (e) {}
  }

  function fetchWithTimeout(env, url, opts, ms) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = null;
    var req = Object.assign({}, opts);
    if (ctrl) req.signal = ctrl.signal;
    var pending = env.fetch(url, req);
    var timeout = new Promise(function (resolve) {
      timer = setTimeout(function () {
        if (ctrl) {
          try {
            ctrl.abort();
          } catch (e) {}
        }
        resolve({ timedOut: true });
      }, ms);
    });
    return Promise.race([pending, timeout]).then(function (res) {
      if (timer) clearTimeout(timer);
      return res;
    });
  }

  function postHandoffSession(env, url, token) {
    return fetchWithTimeout(
      env,
      url,
      {
        method: 'POST',
        mode: 'cors',
        cache: 'no-store',
        credentials: 'omit',
        headers: {
          'Content-Type': 'text/plain',
          Accept: 'application/json',
        },
        body: JSON.stringify({ token: token }),
      },
      4000
    )
      .then(
        function (res) {
          var parsed = res && typeof res.json === 'function' ? res.json() : null;
          return Promise.resolve(parsed).then(
            function (data) {
              return { res: res, data: data };
            },
            function () {
              return { res: res, data: null };
            }
          );
        },
        function () {
          return { failed: true };
        }
      );
  }

  function requestStewardSession(env, token) {
    var store = sessionStore(env);
    if (!token || typeof env.fetch !== 'function') {
      return Promise.resolve(null);
    }
    return postHandoffSession(env, hubUrl(env, '/api/kingdom/handoff/steward-session'), token)
      .then(function (out) {
        if (!out || out.failed || !out.res || !out.res.ok || !out.data || out.data.ok !== true) {
          clearStewardSession(store);
          return null;
        }
        if (out.data.role !== 'steward') {
          clearStewardSession(store);
          return null;
        }
        if (out.data.token_type && out.data.token_type !== 'preview_steward') {
          clearStewardSession(store);
          return null;
        }
        return writeStewardSession(store, out.data, env.now);
      });
  }

  function requestMemberSession(env, token) {
    var store = sessionStore(env);
    if (!token || typeof env.fetch !== 'function') {
      return Promise.resolve(null);
    }
    return postHandoffSession(env, hubUrl(env, '/api/kingdom/handoff/member-session'), token).then(function (out) {
      if (out && out.res && out.res.status === 403) {
        markMemberUnlinked(store);
        return null;
      }
      if (!out || out.failed || !out.res || !out.res.ok || !out.data || out.data.ok !== true) {
        clearMemberPreviewSession(store);
        return null;
      }
      return writeMemberPreviewSession(store, out.data, env.now);
    });
  }

  function requestPreviewSessions(env, token) {
    return previewReady(env).then(function (on) {
      if (!on) return null;
      return Promise.all([requestStewardSession(env, token), requestMemberSession(env, token)]);
    });
  }

  function readSession(storage, now) {
    if (!storage) return null;
    var raw;
    try {
      raw = storage.getItem(SESSION_KEY);
    } catch (e) {
      return null;
    }
    if (!raw) return null;
    var data;
    try {
      data = JSON.parse(raw);
    } catch (e2) {
      clearSession(storage);
      return null;
    }
    if (!data || typeof data !== 'object') {
      clearSession(storage);
      return null;
    }
    var exp = Number(data.exp_local);
    var t = typeof now === 'number' ? now : Date.now();
    if (!isFinite(exp) || exp <= t) {
      clearSession(storage);
      return null;
    }
    return {
      name: typeof data.name === 'string' ? data.name : '',
      prov: typeof data.prov === 'string' ? data.prov : '',
      exp_local: exp,
    };
  }

  function writeSession(storage, fields, now) {
    if (!storage || !fields) return null;
    var t = typeof now === 'number' ? now : Date.now();
    var session = {
      name: cleanName(fields.name),
      prov: cleanProv(fields.prov),
      exp_local: t + SESSION_TTL_MS,
    };
    try {
      storage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (e) {
      return null;
    }
    return session;
  }

  function consumeHandoff(env) {
    env = env || {};
    var loc = env.location;
    if (!loc) return Promise.resolve({ status: 'none' });
    var token = hashParam(loc, 'omni_handoff');
    var error = hashParam(loc, 'omni_handoff_error');
    if (token == null && error == null) return Promise.resolve({ status: 'none' });
    if (typeof env.replaceUrl === 'function') {
      try {
        env.replaceUrl(stripHashParams(loc, ['omni_handoff', 'omni_handoff_error']));
      } catch (e) {}
    }
    if (!token) return Promise.resolve({ status: 'error' });
    if (token.length > MAX_TOKEN_LEN || typeof env.fetch !== 'function') {
      return Promise.resolve({ status: 'rejected' });
    }
    try {
      if (typeof window !== 'undefined') window.__omniHandoffPending = true;
    } catch (e) {}
    var verifyDone = false;
    var previewDone = false;
    var handoffFailed = false;
    function maybeNotify() {
      if (verifyDone && previewDone) notifyPreviewSessions();
    }
    var previewPending = requestPreviewSessions(env, token).then(
      function (value) {
        previewDone = true;
        if (handoffFailed) revokePreviewSessions(env);
        maybeNotify();
        return value;
      },
      function () {
        previewDone = true;
        if (handoffFailed) revokePreviewSessions(env);
        maybeNotify();
        return null;
      }
    );
    var verifyPending = env.fetch(hubUrl(env, '/api/kingdom/handoff/verify'), {
      method: 'POST',
      mode: 'cors',
      cache: 'no-store',
      credentials: 'omit',
      headers: {
        'Content-Type': 'text/plain',
        Accept: 'application/json',
      },
      body: JSON.stringify({ token: token }),
    });
    return verifyPending
      .then(
        function (res) {
          var parsed = res && typeof res.json === 'function' ? res.json() : null;
          return Promise.resolve(parsed).then(
            function (data) {
              return { res: res, data: data };
            },
            function () {
              return { res: res, data: null };
            }
          );
        },
        function () {
          return { failed: true };
        }
      )
      .then(function (out) {
        verifyDone = true;
        maybeNotify();
        return out;
      })
      .then(function (out) {
        if (!out || out.failed) {
          handoffFailed = true;
          revokePreviewSessions(env);
          return { status: 'unreachable' };
        }
        var res = out.res;
        var data = out.data;
        if (res && res.ok && data && data.ok === true) {
          var saved = writeSession(env.storage, { name: data.name, prov: data.prov }, env.now);
          return saved ? { status: 'signed-in' } : { status: 'rejected' };
        }
        handoffFailed = true;
        revokePreviewSessions(env);
        return { status: 'rejected' };
      })
      .then(function (result) {
        verifyDone = true;
        maybeNotify();
        return result;
      });
  }

  function notifyPreviewSessions() {
    try {
      if (typeof window !== 'undefined') window.__omniHandoffPending = false;
      if (typeof document !== 'undefined' && document.dispatchEvent && typeof Event === 'function') {
        document.dispatchEvent(new Event('omni-preview-sessions-ready'));
      }
    } catch (e) {}
  }

  function isPreviewToken(token) {
    return typeof token === 'string' && token.indexOf('preview_') === 0;
  }

  function rawPreviewToken(storage, key) {
    if (!storage) return '';
    try {
      var raw = storage.getItem(key);
      if (!raw) return '';
      var data = JSON.parse(raw);
      var token = data && typeof data.session_token === 'string' ? data.session_token.trim() : '';
      return isPreviewToken(token) ? token : '';
    } catch (e) {
      return '';
    }
  }

  function revokeUrl(env) {
    var loc = (env && env.location) || (typeof window !== 'undefined' ? window.location : null);
    var host = loc && String(loc.hostname || '').toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return '/api/membership-preview/session/revoke';
    return 'https://onemission-omni-chat.azurewebsites.net/api/membership-preview/session/revoke';
  }

  function revokePreviewToken(token, fetchFn, url) {
    if (!isPreviewToken(token) || typeof fetchFn !== 'function') return;
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (ctrl) {
        try {
          ctrl.abort();
        } catch (e) {}
      }
    }, 1500);
    try {
      fetchFn(url, {
        method: 'POST',
        mode: 'cors',
        cache: 'no-store',
        credentials: 'omit',
        keepalive: true,
        signal: ctrl ? ctrl.signal : undefined,
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/json',
        },
      })
        .catch(function () {})
        .then(function () {
          clearTimeout(timer);
        });
    } catch (e) {
      clearTimeout(timer);
    }
  }

  function revokePreviewSessions(env) {
    env = env || {};
    var store = sessionStore(env);
    var tokens = [];
    var memberToken = rawPreviewToken(store, MEMBER_SESSION_KEY);
    var stewardToken = rawPreviewToken(store, STEWARD_SESSION_KEY);
    if (memberToken) tokens.push(memberToken);
    if (stewardToken && stewardToken !== memberToken) tokens.push(stewardToken);
    clearPreviewSessions(store);
    var fetchFn =
      env.fetch ||
      (typeof window !== 'undefined' && typeof fetch === 'function' ? fetch.bind(window) : null);
    var url = revokeUrl(env);
    for (var i = 0; i < tokens.length; i++) revokePreviewToken(tokens[i], fetchFn, url);
  }

  function hasClass(el, name) {
    if (!el) return false;
    var c = el.className;
    if (c && typeof c === 'object' && typeof c.baseVal === 'string') c = c.baseVal;
    return (' ' + String(c || '').replace(/\s+/g, ' ') + ' ').indexOf(' ' + name + ' ') !== -1;
  }

  function chromeWillFill(doc) {
    if (!doc || typeof doc.querySelector !== 'function') return false;
    if (!doc.querySelector('script[src*="site-chrome.js"]')) return false;
    var root = doc.documentElement;
    if (root && root.getAttribute && root.getAttribute('data-site-chrome') === 'skip') return false;
    return true;
  }

  function createAccountBar(doc, parent) {
    var bar = doc.createElement('nav');
    bar.className = 'omni-kingdom-auth-bar';
    bar.setAttribute('aria-label', 'Account');
    var host = parent || doc.body;
    if (!host) return bar;
    if (host.firstChild) host.insertBefore(bar, host.firstChild);
    else host.appendChild(bar);
    return bar;
  }

  function findHost(doc) {
    if (!doc || typeof doc.querySelector !== 'function') return null;
    var primary = doc.querySelector('header .net-nav-desktop');
    if (primary) return primary;
    var header = doc.querySelector('header');
    if (header && header.hasAttribute && header.hasAttribute('data-site-chrome')) {
      var state = header.getAttribute('data-site-chrome');
      if (state !== 'ready' && state !== 'skip' && chromeWillFill(doc)) return null;
    } else if (!header && chromeWillFill(doc)) {
      return null;
    }
    if (header && header.querySelectorAll) {
      var navs = header.querySelectorAll('nav');
      for (var i = 0; i < navs.length; i++) {
        if (hasClass(navs[i], 'kingdom-bar') || hasClass(navs[i], 'omni-kingdom-auth-bar')) continue;
        return navs[i];
      }
    }
    var existing = doc.querySelector('nav.omni-kingdom-auth-bar');
    if (existing) return existing;
    if (header) return createAccountBar(doc, header);
    if (!doc.body) return null;
    return createAccountBar(doc, null);
  }

  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function paint(doc, options) {
    options = options || {};
    var loc = options.location;
    if (!doc || !loc) return null;
    var host = findHost(doc);
    if (!host) return null;
    var storage = options.storage || null;
    var session;
    var hadDisplay = false;
    if (storage) {
      try {
        hadDisplay = !!storage.getItem(SESSION_KEY);
      } catch (e) {}
    }
    if (Object.prototype.hasOwnProperty.call(options, 'session')) session = options.session;
    else session = readSession(storage);
    if (!session || typeof session !== 'object') session = null;
    if (hadDisplay && !session) {
      revokePreviewSessions({
        sessionStorage: sessionStore(options),
        fetch: options.fetch || (typeof window !== 'undefined' && typeof fetch === 'function' ? fetch.bind(window) : null),
        location: loc,
      });
    }

    var box = null;
    var all = doc.querySelectorAll ? doc.querySelectorAll('[data-omni-kingdom-auth]') : [];
    for (var i = 0; i < all.length; i++) {
      if (!hasClass(all[i], 'omni-kingdom-auth')) continue;
      if (all[i].parentNode === host && !box) box = all[i];
      else if (all[i].parentNode) all[i].parentNode.removeChild(all[i]);
    }
    if (!box) {
      box = doc.createElement('span');
      box.className = 'omni-kingdom-auth';
      box.setAttribute('data-omni-kingdom-auth', '');
      host.appendChild(box);
    }
    clearChildren(box);

    if (session) {
      var full = cleanName(session.name);
      var shortName = firstName(full);
      if (shortName) {
        var nameA = doc.createElement('a');
        nameA.setAttribute('data-omni-kingdom-link', 'name');
        nameA.className = 'omni-kingdom-name';
        nameA.href = PROFILE_URL;
        nameA.textContent = shortName;
        if (full && full !== shortName) nameA.setAttribute('title', full);
        box.appendChild(nameA);
      }
      var out = doc.createElement('a');
      out.setAttribute('data-omni-kingdom-link', 'out');
      out.href = signOutHref(loc);
      out.textContent = 'Sign out';
      out.addEventListener('click', function () {
        clearSession(storage);
        revokePreviewSessions({
          sessionStorage: sessionStore(options),
          fetch: options.fetch || (typeof window !== 'undefined' && typeof fetch === 'function' ? fetch.bind(window) : null),
          location: loc,
        });
      });
      box.appendChild(out);
    } else {
      var inn = doc.createElement('a');
      inn.setAttribute('data-omni-kingdom-link', 'in');
      inn.href = signInHref(loc);
      inn.textContent = 'Sign in';
      box.appendChild(inn);
    }
    return box;
  }

  function ensureCss(doc) {
    if (!doc || !doc.head || typeof doc.getElementById !== 'function') return;
    if (doc.getElementById('omni-kingdom-auth-css')) return;
    var style = doc.createElement('style');
    style.id = 'omni-kingdom-auth-css';
    style.setAttribute('id', 'omni-kingdom-auth-css');
    style.textContent = AUTH_CSS;
    doc.head.appendChild(style);
  }

  function browserStorage() {
    try {
      return window.localStorage;
    } catch (e) {
      return null;
    }
  }

  function browserEnv() {
    return {
      location: window.location,
      storage: browserStorage(),
      fetch: typeof window.fetch === 'function' ? window.fetch.bind(window) : null,
      replaceUrl: function (next) {
        try {
          history.replaceState(null, '', next);
        } catch (e) {}
      },
    };
  }

  function mount() {
    if (typeof document === 'undefined') return null;
    ensureCss(document);
    return paint(document, { location: window.location, storage: browserStorage() });
  }

  function watch() {
    if (watch.started || typeof MutationObserver !== 'function' || !document.body) return;
    watch.started = true;
    var obs = new MutationObserver(function () {
      var host = document.querySelector('header .net-nav-desktop');
      if (host && !host.querySelector('[data-omni-kingdom-auth]')) mount();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  function start() {
    mount();
    var pending = consumeHandoff(browserEnv());
    if (pending && typeof pending.then === 'function') {
      pending.then(
        function () {
          mount();
        },
        function () {
          mount();
        }
      );
    }
    document.addEventListener('omni-chrome-ready', function () {
      mount();
    });
    watch();
  }

  function boot() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    if (window.__omniKingdomAuthBooted) {
      mount();
      return;
    }
    window.__omniKingdomAuthBooted = true;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
      return;
    }
    start();
  }

  return {
    HUB: HUB,
    PROFILE_URL: PROFILE_URL,
    START_URL: START_URL,
    SIGNOUT_URL: SIGNOUT_URL,
    VERIFY_URL: VERIFY_URL,
    STEWARD_SESSION_URL: STEWARD_SESSION_URL,
    MEMBER_SESSION_URL: MEMBER_SESSION_URL,
    STEWARD_SESSION_KEY: STEWARD_SESSION_KEY,
    MEMBER_SESSION_KEY: MEMBER_SESSION_KEY,
    MEMBER_UNLINKED_KEY: MEMBER_UNLINKED_KEY,
    SESSION_KEY: SESSION_KEY,
    readStewardSession: readStewardSession,
    clearStewardSession: clearStewardSession,
    readMemberPreviewSession: readMemberPreviewSession,
    clearMemberPreviewSession: clearMemberPreviewSession,
    revokePreviewSessions: revokePreviewSessions,
    hubBase: hubBase,
    SESSION_TTL_MS: SESSION_TTL_MS,
    returnUrl: returnUrl,
    signInHref: signInHref,
    signOutHref: signOutHref,
    hashParam: hashParam,
    stripHashParams: stripHashParams,
    firstName: firstName,
    readSession: readSession,
    writeSession: writeSession,
    clearSession: clearSession,
    consumeHandoff: consumeHandoff,
    findHost: findHost,
    paint: paint,
    mount: mount,
    boot: boot,
  };
});
