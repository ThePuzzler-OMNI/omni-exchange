/**
 * OMNI Exchange membership preview (flagged).
 * Default: off. When off, existing pages stay unchanged and preview pages show not found.
 * Never embeds admin secrets or sample session tokens.
 * Display-only kingdom sessions cannot open the ledger.
 * Never sends preview writes to the live backend.
 */
(function (factory) {
  var api = factory();
  if (typeof window !== 'undefined' && window.document) {
    window.OmniMembershipPreview = api;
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

  var FLAG_NAME = 'OMNI_MEMBERSHIP_PREVIEW';
  var HUB_USAGE_URL = 'https://onemissionnetworkandinstitute.org/profile.html#my-usage';
  var HUB_STEWARD_LOGIN =
    'https://onemissionnetworkandinstitute.org/login.html?admin=1&redirect=' +
    encodeURIComponent('/MasterPuzzlerCmdCntr.html');
  var PREVIEW_SESSION_KEY = 'omni_steward_session';
  var MEMBER_PREVIEW_SESSION_KEY = 'omni_member_preview_session';
  var MEMBER_UNLINKED_KEY = 'omni_member_preview_unlinked';
  var LIVE_API = 'https://onemission-omni-chat.azurewebsites.net';
  var STATUS_URL = LIVE_API + '/api/membership-preview/status';
  var MEMBER_SESSION_KEY = 'omni_member_session_v1';
  var previewReadyState = null;
  var previewReadyWaiters = [];
  var GOOGLE_SESSION_KEY = 'omni_google_session_v1';
  var LOCAL_REVIEW_KEY = 'omni_local_sample_review';
  var SAMPLE_MEMBER_KEY = 'omni_preview_sample_member';

  function truthy(v) {
    if (v === true) return true;
    var s = String(v == null ? '' : v)
      .trim()
      .toLowerCase();
    return s === '1' || s === 'true' || s === 'yes' || s === 'on';
  }

  function isLocalHost(hostname) {
    var h = String(hostname || '').toLowerCase();
    return h === 'localhost' || h === '127.0.0.1';
  }

  function isExchangeHost(hostname) {
    var h = String(hostname || '').toLowerCase();
    return h === 'omniexchange.org' || h === 'www.omniexchange.org';
  }

  function previewHostAllowed(hostname) {
    return isLocalHost(hostname) || isExchangeHost(hostname);
  }

  function localFlagOn(env) {
    env = env || {};
    var win = env.window || (typeof window !== 'undefined' ? window : null);
    var loc = env.location || (win && win.location) || {};
    if (!isLocalHost(loc.hostname)) return false;
    if (win && Object.prototype.hasOwnProperty.call(win, 'OMNI_MEMBERSHIP_PREVIEW')) {
      return truthy(win.OMNI_MEMBERSHIP_PREVIEW);
    }
    return false;
  }

  function statusAllowsPreview(status, data) {
    return status === 200 && data && data.ok === true && data.preview === true;
  }

  function siteFlagOn(env) {
    env = env || {};
    var win = env.window || (typeof window !== 'undefined' ? window : null);
    var loc = env.location || (win && win.location) || {};
    if (!previewHostAllowed(loc.hostname)) return false;
    if (win && Object.prototype.hasOwnProperty.call(win, 'OMNI_MEMBERSHIP_PREVIEW')) {
      return truthy(win.OMNI_MEMBERSHIP_PREVIEW);
    }
    return false;
  }

  function flagEnabled(env) {
    env = env || {};
    if (!siteFlagOn(env)) return false;
    if (Object.prototype.hasOwnProperty.call(env, 'statusEnabled')) return env.statusEnabled === true;
    var win = env.window || (typeof window !== 'undefined' ? window : null);
    if (localFlagOn(env)) return true;
    if (win && win.__omniPreviewStatusOn === true) return true;
    return false;
  }

  function settlePreviewReady(on) {
    previewReadyState = on === true;
    if (typeof window !== 'undefined') window.__omniPreviewStatusOn = previewReadyState;
    var waiters = previewReadyWaiters.slice();
    previewReadyWaiters = [];
    for (var i = 0; i < waiters.length; i++) waiters[i](previewReadyState);
    return previewReadyState;
  }

  function whenReady(env) {
    env = env || {};
    if (previewReadyState !== null && !env.forceProbe) return Promise.resolve(previewReadyState);
    var win = env.window || (typeof window !== 'undefined' ? window : null);
    var loc = env.location || (win && win.location) || {};
    if (!siteFlagOn({ window: win, location: loc })) return Promise.resolve(settlePreviewReady(false));
    if (localFlagOn({ window: win, location: loc })) return Promise.resolve(settlePreviewReady(true));
    var fetchFn = env.fetch || (typeof fetch === 'function' ? fetch : null);
    if (!fetchFn) return Promise.resolve(settlePreviewReady(false));
    var statusUrl = isLocalHost(loc.hostname) ? '/api/membership-preview/status' : STATUS_URL;
    var timed = false;
    var timer = setTimeout(function () {
      timed = true;
      settlePreviewReady(false);
    }, 2500);
    return fetchFn(statusUrl, { credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (res) {
        return res.json().catch(function () {
          return {};
        }).then(function (data) {
          clearTimeout(timer);
          if (timed) return false;
          return settlePreviewReady(statusAllowsPreview(res.status, data));
        });
      })
      .catch(function () {
        clearTimeout(timer);
        if (timed) return false;
        return settlePreviewReady(false);
      });
  }

  function safeStorage(kind) {
    try {
      return kind === 'session' ? window.sessionStorage : window.localStorage;
    } catch (e) {
      return null;
    }
  }

  function readDisplaySession(storage) {
    storage = storage || safeStorage();
    if (typeof window !== 'undefined' && window.OmniKingdomAuth && window.OmniKingdomAuth.readSession) {
      return window.OmniKingdomAuth.readSession(storage);
    }
    if (!storage) return null;
    var raw;
    try {
      raw = storage.getItem('omni_kingdom_session');
    } catch (e) {
      return null;
    }
    if (!raw) return null;
    try {
      var data = JSON.parse(raw);
      var exp = Number(data && data.exp_local);
      if (!data || typeof data !== 'object' || !isFinite(exp) || exp <= Date.now()) return null;
      return data;
    } catch (e2) {
      return null;
    }
  }

  function readMemberSession(env) {
    env = env || {};
    var stores = [env.sessionStorage || safeStorage('session'), env.localStorage || safeStorage()];
    for (var i = 0; i < stores.length; i++) {
      if (!stores[i]) continue;
      try {
        var t = String(stores[i].getItem(MEMBER_SESSION_KEY) || '').trim();
        if (t) return t;
      } catch (e) {}
    }
    return '';
  }

  function parseJwtExpMs(token) {
    try {
      var part = String(token || '').split('.')[1] || '';
      var json = JSON.parse(decodeURIComponent(escape(atob(part.replace(/-/g, '+').replace(/_/g, '/')))));
      return Number(json.exp || 0) * 1000;
    } catch (e) {
      return 0;
    }
  }

  function readGoogleIdToken(env) {
    env = env || {};
    var stores = [env.localStorage || safeStorage(), env.sessionStorage || safeStorage('session')];
    var keys = ['omni_auth', GOOGLE_SESSION_KEY, 'omni_google_session'];
    for (var s = 0; s < stores.length; s++) {
      if (!stores[s]) continue;
      for (var k = 0; k < keys.length; k++) {
        try {
          var raw = stores[s].getItem(keys[k]);
          if (!raw) continue;
          var data = JSON.parse(raw);
          var tok = data && (data.idToken || data.id_token || data.credential);
          if (!tok) continue;
          var exp = parseJwtExpMs(tok);
          if (exp && Date.now() > exp - 30000) continue;
          return String(tok);
        } catch (e) {}
      }
    }
    return '';
  }

  function readPreviewSession(env) {
    env = env || {};
    var store = env.sessionStorage || safeStorage('session');
    if (!store) return '';
    if (typeof window !== 'undefined' && window.OmniKingdomAuth && window.OmniKingdomAuth.readStewardSession) {
      var live = window.OmniKingdomAuth.readStewardSession(store);
      return live && live.session_token ? live.session_token : '';
    }
    try {
      var raw = store.getItem(PREVIEW_SESSION_KEY);
      if (!raw) return '';
      var data = JSON.parse(raw);
      var token = data && typeof data.session_token === 'string' ? data.session_token.trim() : '';
      var exp = Number(data && data.expires_at);
      if (!token || !isFinite(exp) || exp <= Date.now()) {
        store.removeItem(PREVIEW_SESSION_KEY);
        return '';
      }
      return token;
    } catch (e) {
      return '';
    }
  }

  function expiryMs(value) {
    if (value == null || value === '') return 0;
    if (typeof value === 'string' && value.indexOf('T') !== -1) {
      var parsed = Date.parse(value);
      return isFinite(parsed) ? parsed : 0;
    }
    var n = Number(value);
    if (!isFinite(n) || n <= 0) return 0;
    return n < 1e12 ? n * 1000 : n;
  }

  function readMemberPreviewSession(env) {
    env = env || {};
    var store = env.sessionStorage || safeStorage('session');
    if (!store) return '';
    if (typeof window !== 'undefined' && window.OmniKingdomAuth && window.OmniKingdomAuth.readMemberPreviewSession) {
      var live = window.OmniKingdomAuth.readMemberPreviewSession(store);
      return live && live.session_token ? live.session_token : '';
    }
    try {
      var raw = store.getItem(MEMBER_PREVIEW_SESSION_KEY);
      if (!raw) return '';
      var data = JSON.parse(raw);
      var token = data && typeof data.session_token === 'string' ? data.session_token.trim() : '';
      var exp = expiryMs(data && data.expires_at);
      if (!token || !exp || exp <= Date.now()) {
        store.removeItem(MEMBER_PREVIEW_SESSION_KEY);
        return '';
      }
      if (data.role && data.role !== 'member') return '';
      return token;
    } catch (e) {
      return '';
    }
  }

  function memberPreviewUnlinked(env) {
    env = env || {};
    var store = env.sessionStorage || safeStorage('session');
    if (!store) return false;
    try {
      return store.getItem(MEMBER_UNLINKED_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function stewardCredentials(env) {
    var member = readMemberSession(env);
    var google = readGoogleIdToken(env);
    var preview = readPreviewSession(env);
    return {
      memberSession: member || preview,
      googleIdToken: google,
      present: !!(member || google || preview),
    };
  }

  function usageCredentials(env) {
    var previewMember = readMemberPreviewSession(env);
    var member = readMemberSession(env);
    var google = readGoogleIdToken(env);
    return {
      memberSession: previewMember || member,
      googleIdToken: google,
      present: !!(previewMember || member || google),
    };
  }

  function ledgerReturnUrl(loc) {
    loc = loc || (typeof window !== 'undefined' ? window.location : null);
    if (!loc) return 'https://omniexchange.org/ledger.html';
    return String(loc.origin || '') + '/ledger.html';
  }

  function stewardHandoffHref(loc) {
    var ret = ledgerReturnUrl(loc);
    var localReturn = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(ret);
    if (!/^https:\/\//i.test(ret) && !localReturn) return HUB_STEWARD_LOGIN;
    return (
      'https://onemissionnetworkandinstitute.org/api/kingdom/handoff/start?return=' +
      encodeURIComponent(ret)
    );
  }

  function displaySessionCannotOpenLedger(env) {
    var creds = stewardCredentials(env);
    return !creds.present;
  }

  function memberSessionCannotOpenLedger(env) {
    var usage = usageCredentials(env);
    var steward = stewardCredentials(env);
    return usage.present && !steward.present;
  }

  function apiBase(env) {
    env = env || {};
    var loc = env.location || (typeof window !== 'undefined' ? window.location : {}) || {};
    if (env.forceLocalMock) return '';
    if (isLocalHost(loc.hostname) && env.localSampleReview) return '';
    return LIVE_API;
  }

  function signInHref() {
    if (typeof window !== 'undefined' && window.OmniKingdomAuth && window.OmniKingdomAuth.signInHref) {
      return window.OmniKingdomAuth.signInHref(window.location);
    }
    return (
      'https://onemissionnetworkandinstitute.org/api/kingdom/handoff/start?return=' +
      encodeURIComponent(String((window.location && window.location.origin) || '') + String((window.location && window.location.pathname) || ''))
    );
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function money(cents) {
    var n = Number(cents || 0);
    var sign = n < 0 ? '-' : '';
    var abs = Math.abs(n);
    return sign + '$' + (abs / 100).toFixed(2);
  }

  function isMemoAccount(code) {
    return String(code || '').charAt(0) === '9';
  }

  function financialLineTotals(entry) {
    var debit = 0;
    var credit = 0;
    var lines = (entry && entry.lines) || [];
    for (var i = 0; i < lines.length; i++) {
      if (isMemoAccount(lines[i].account)) continue;
      debit += Number(lines[i].debit_cents || 0);
      credit += Number(lines[i].credit_cents || 0);
    }
    return { debit_cents: debit, credit_cents: credit };
  }

  function memoLineTotals(entry) {
    var debit = 0;
    var credit = 0;
    var lines = (entry && entry.lines) || [];
    for (var i = 0; i < lines.length; i++) {
      if (!isMemoAccount(lines[i].account)) continue;
      debit += Number(lines[i].debit_cents || 0);
      credit += Number(lines[i].credit_cents || 0);
    }
    return { debit_cents: debit, credit_cents: credit };
  }

  function financialTrialTotals(trial) {
    var debit = 0;
    var credit = 0;
    var accounts = (trial && trial.accounts) || [];
    for (var i = 0; i < accounts.length; i++) {
      if (isMemoAccount(accounts[i].account)) continue;
      debit += Number(accounts[i].debit_cents || 0);
      credit += Number(accounts[i].credit_cents || 0);
    }
    return { debit_cents: debit, credit_cents: credit, balanced: debit === credit };
  }

  function shortWhen(value) {
    var s = String(value || '');
    return s.replace('T', ' ').replace('Z', ' UTC');
  }

  function plainPlan(code) {
    var key = String(code || '').trim().toLowerCase();
    var labels = {
      mem_basic_monthly: 'Basic monthly',
      mem_basic_annual: 'Basic annual',
      mem_basic: 'Basic',
      basic: 'Basic',
      payg: 'Pay as you go',
      free_temp: 'Temporary free level',
      free: 'Free',
      none: 'No plan',
      existing: 'Existing membership',
    };
    if (labels[key]) return labels[key];
    if (!key) return '—';
    return String(code).replace(/_/g, ' ');
  }

  function plainStatus(code) {
    var key = String(code || '').trim().toLowerCase();
    var labels = {
      active: 'Active',
      past_due: 'Past due',
      canceled: 'Canceled',
      cancelled: 'Canceled',
      refunded: 'Refunded',
      free_active: 'Free period active',
      free_ended: 'Free period ended',
      joined: 'Joined',
      none: 'No plan yet',
      existing: 'Existing membership',
      trialing: 'Trial',
      unpaid: 'Unpaid',
      incomplete: 'Incomplete',
    };
    if (labels[key]) return labels[key];
    if (!key) return '—';
    return String(code).replace(/_/g, ' ');
  }

  function usageCard(payload) {
    payload = payload || {};
    var member = payload.member || {};
    var existing = member.existing_membership || payload.existing_membership || {};
    var plan = payload.plan || member.plan || existing.plan_tier || '';
    if (!plan || plan === 'existing') plan = existing.plan_tier || member.plan || payload.plan || '';
    var status = payload.plan_status || member.plan_status || existing.stripe_subscription_status || '';
    if (!status || status === 'existing') {
      status = existing.stripe_subscription_status || member.plan_status || payload.plan_status || '';
    }
    var credits = payload.prepaid_credits;
    if (credits == null) credits = member.prepaid_credits;
    if (credits == null && existing.payg_credits != null) credits = existing.payg_credits;
    credits = Number(credits || 0);
    var usd = member.prepaid_balance_usd || payload.prepaid_balance_usd;
    if (!usd || (Number(credits) > 0 && usd === '0.00')) {
      usd = (Math.round(credits * 10) / 100).toFixed(2);
    }
    var balanceLabel =
      member.prepaid_balance_label ||
      payload.prepaid_balance_label ||
      'Estimated credit value, which may include free credits';
    return {
      plan: plainPlan(plan),
      status: plainStatus(status),
      prepaid_credits: credits,
      prepaid_usd: usd,
      prepaid_label: credits + ' credits · $' + usd + ' · ' + balanceLabel,
      live_overlay: !!(member.live_overlay || payload.live_overlay),
    };
  }

  function formatEastern(value) {
    if (!value) return '—';
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    try {
      return d.toLocaleString('en-US', {
        timeZone: 'America/New_York',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
      });
    } catch (e) {
      return d.toISOString();
    }
  }

  function ensurePreviewCss(doc) {
    if (!doc || doc.getElementById('omni-membership-preview-css')) return;
    var s = doc.createElement('style');
    s.id = 'omni-membership-preview-css';
    s.textContent =
      '.omp-banner{margin:0 0 1.25rem;padding:.85rem 1rem;border:1px solid rgba(196,163,90,.45);border-radius:.9rem;background:rgba(196,163,90,.1);color:#e8e4d9;font-size:.9rem;line-height:1.5;}' +
      '.omp-banner strong{color:#c4a35a;}' +
      '.omp-kicker{color:#c4a35a;font-size:11px;letter-spacing:.28em;text-transform:uppercase;}' +
      '.omp-tabs{display:flex;flex-wrap:wrap;gap:.4rem;margin:1rem 0 1.25rem;}' +
      '.omp-tabs button{min-height:44px;padding:.4rem .8rem;border-radius:999px;border:1px solid rgba(196,163,90,.3);background:transparent;color:#8b9aab;cursor:pointer;}' +
      '.omp-tabs button[aria-selected="true"]{color:#e8e4d9;border-color:rgba(196,163,90,.75);background:rgba(196,163,90,.12);}' +
      '.omp-table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;}' +
      '.omp-table{width:100%;border-collapse:collapse;font-size:.85rem;}' +
      '.omp-table th,.omp-table td{padding:.55rem .45rem;border-bottom:1px solid rgba(255,255,255,.06);text-align:left;vertical-align:top;}' +
      '.omp-table th{color:#c4a35a;font-weight:600;font-size:.72rem;letter-spacing:.04em;text-transform:uppercase;}' +
      '.omp-muted{color:#8b9aab;}' +
      '.omp-grid{display:grid;gap:.75rem;}' +
      '.omp-cards{display:grid;gap:.75rem;}' +
      '.omp-card{border:1px solid rgba(196,163,90,.16);border-radius:.9rem;padding:.85rem .95rem;background:rgba(10,15,20,.55);}' +
      '.omp-card{width:100%;box-sizing:border-box;}' +
      '.omp-card dl{display:block;margin:0;}' +
      '.omp-card dt{color:#c4a35a;font-size:.72rem;letter-spacing:.04em;text-transform:uppercase;margin-top:.45rem;}' +
      '.omp-card dd{margin:.1rem 0 .45rem;padding-bottom:.45rem;border-bottom:1px solid rgba(255,255,255,.08);color:#e8e4d9;overflow-wrap:anywhere;}' +
      '.omp-card dd:last-child{border-bottom:0;margin-bottom:0;padding-bottom:0;}' +
      '.omp-desktop-only{display:none;}' +
      '@media (min-width:960px){' +
      '.omp-grid.cols-3{grid-template-columns:repeat(3,minmax(0,1fr));}' +
      '.omp-grid.cols-2{grid-template-columns:repeat(2,minmax(0,1fr));}' +
      '.omp-cards{display:none;}' +
      '.omp-desktop-only{display:block;}' +
      '}' +
      '.omp-stat{border:1px solid rgba(196,163,90,.12);border-radius:1rem;padding:1rem;background:rgba(14,20,26,.85);}' +
      '.omp-stat .n{font-family:"Cormorant Garamond",Georgia,serif;font-size:1.6rem;color:#e8e4d9;}' +
      '.omp-hidden{display:none !important;}' +
      'a[data-omni-preview-link]{color:rgba(139,154,171,.85);text-decoration:none;}' +
      'a[data-omni-preview-link]:hover{color:#e8e4d9;}' +
      'header[data-site-chrome] .net-bar{flex-wrap:wrap;row-gap:.55rem;align-items:center;}' +
      'header[data-site-chrome] .net-brand{flex:0 1 auto;min-width:11.5rem;max-width:100%;}' +
      'header[data-site-chrome] .net-title,header[data-site-chrome] .net-sub{max-width:100%;}' +
      'header[data-site-chrome] .net-actions{flex:1 1 18rem;min-width:0;flex-shrink:1;justify-content:flex-end;flex-wrap:wrap;}' +
      'header[data-site-chrome] .net-nav-desktop{flex-wrap:wrap;justify-content:flex-end;}' +
      '@media (max-width:767px){' +
      'header[data-site-chrome] .net-bar{flex-direction:column;align-items:stretch;}' +
      'header[data-site-chrome] .net-brand{flex:1 1 auto;min-width:0;width:100%;max-width:100%;}' +
      'header[data-site-chrome] .net-actions{width:100%;flex:1 1 auto;justify-content:flex-end;}' +
      'header[data-site-chrome] a[data-omni-preview-link]{display:none !important;}' +
      '}';
    doc.head.appendChild(s);
  }

  function injectNav(doc) {
    if (!doc || !flagEnabled()) return;
    ensurePreviewCss(doc);
    var hosts = [];
    var desktop = doc.querySelector('header .net-nav-desktop');
    var mobile = doc.querySelector('#net-mobile-menu');
    if (desktop) hosts.push(desktop);
    if (mobile) hosts.push(mobile);
    hosts.forEach(function (host) {
      if (host.querySelector('[data-omni-preview-link="usage"]')) return;
      var usage = doc.createElement('a');
      usage.setAttribute('data-omni-preview-link', 'usage');
      usage.href = 'my-usage.html';
      usage.textContent = 'My usage';
      var ledger = doc.createElement('a');
      ledger.setAttribute('data-omni-preview-link', 'ledger');
      ledger.href = 'ledger.html';
      ledger.textContent = 'Ledger';
      ledger.setAttribute('title', 'Steward ledger — existing steward sign-in required');
      var auth = host.querySelector('[data-omni-kingdom-auth]');
      if (auth) {
        host.insertBefore(usage, auth);
        host.insertBefore(ledger, auth);
      } else {
        host.appendChild(usage);
        host.appendChild(ledger);
      }
    });
  }

  function showNotFound(root) {
    if (!root) return;
    root.innerHTML =
      '<section class="max-w-4xl mx-auto px-5 pt-16 pb-16">' +
      '<p class="text-hive text-[11px] uppercase tracking-[0.3em] mb-4">Not found</p>' +
      '<h1 class="font-display text-4xl text-parchment font-semibold">This page is not available.</h1>' +
      '<p class="mt-5 text-mist"><a class="gloss" href="/">Home</a></p>' +
      '</section>';
  }

  function hidePreviewChrome(doc) {
    if (!doc) return;
    var nodes = doc.querySelectorAll('[data-preview-gated]');
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.add('omp-hidden');
  }

  function showPreviewChrome(doc) {
    if (!doc) return;
    var nodes = doc.querySelectorAll('[data-preview-gated]');
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.remove('omp-hidden');
  }

  function showNotFoundPage() {
    hidePreviewChrome(document);
    var main = document.getElementById('membership-ledger') || document.getElementById('membership-usage');
    showNotFound(main);
  }

  function localSampleReviewOn() {
    try {
      return sessionStorage.getItem(LOCAL_REVIEW_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function setLocalSampleReview(on) {
    try {
      if (on) sessionStorage.setItem(LOCAL_REVIEW_KEY, '1');
      else sessionStorage.removeItem(LOCAL_REVIEW_KEY);
    } catch (e) {}
  }

  function gateHtml(kind) {
    var title = kind === 'ledger' ? 'Steward ledger' : 'My usage';
    var extra =
      kind === 'ledger'
        ?           '<p class="mt-4 text-sm text-mist/80">The steward ledger stays behind a verified Google steward sign-in or an existing verified OMNI member session. Microsoft and X sign-in cannot open it. A display-only Exchange session cannot open it. Ordinary members cannot open it.</p>' +
          '<p class="mt-4"><a class="gloss" href="' +
          esc(stewardHandoffHref()) +
          '">Open existing steward sign-in and return to this ledger</a></p>' +
          '<p class="mt-2 text-sm omp-muted">Return uses the existing kingdom handoff. No token is placed in the ledger URL. The hub verify response is still display-only and is not ledger proof. When the preview is on, Exchange asks the hub for a short-lived steward session in the response body.</p>'
        : '<p class="mt-4 text-sm text-mist/80">Members see only their own usage. Microsoft and X members can open their own usage after the hub links the sign-in to an existing account.</p>';
    var local =
      kind === 'ledger' && isLocalHost(window.location.hostname)
        ? '<p class="mt-5"><button type="button" class="gloss" data-omni-local-sample-review style="background:none;border:0;padding:0;cursor:pointer;font:inherit;">Open labeled local sample-data review</button></p>' +
          '<p class="mt-2 text-sm omp-muted">Local review uses fictional sample data only. It is not steward authorization and does not use a display-only session as proof.</p>'
        : '';
    return (
      '<div class="panel rounded-2xl p-7">' +
      '<p class="omp-kicker mb-3">Private preview</p>' +
      '<h2 class="font-display text-2xl text-parchment font-semibold">' +
      esc(title) +
      '</h2>' +
      '<p class="mt-3 text-mist leading-relaxed">' +
      (kind === 'ledger'
        ? 'Sign in with a verified Google steward identity to continue. Signed-out visitors, Microsoft or X sign-in, and ordinary members cannot read this ledger.'
        : 'Sign in to see your own usage. A display-only Exchange session is not proof.') +
      '</p>' +
      extra +
      '<p class="mt-5"><a class="gloss" data-omni-preview-signin href="' +
      esc(signInHref()) +
      '">Sign in</a></p>' +
      local +
      '</div>'
    );
  }

  function authHeaders(opts) {
    opts = opts || {};
    var headers = { Accept: 'application/json' };
    var creds = opts.usage ? usageCredentials() : stewardCredentials();
    if (creds.memberSession) {
      headers.Authorization = 'Bearer ' + creds.memberSession;
      headers['X-OMNI-Member-Session'] = creds.memberSession;
    }
    if (creds.googleIdToken) headers['X-OMNI-Google-ID-Token'] = creds.googleIdToken;
    if (opts.localSampleReview) headers['X-OMNI-Local-Sample-Review'] = '1';
    return headers;
  }

  function fetchJson(url, opts) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (ctrl) {
        try {
          ctrl.abort();
        } catch (e) {}
      }
    }, 4000);
    return fetch(url, {
      credentials: 'omit',
      cache: 'no-store',
      headers: authHeaders(opts),
      signal: ctrl ? ctrl.signal : undefined,
    }).then(
      function (res) {
        clearTimeout(timer);
        return res.json().catch(function () {
          return {};
        }).then(function (data) {
          return { ok: res.ok, status: res.status, data: data };
        });
      },
      function () {
        clearTimeout(timer);
        return { ok: false, status: 0, data: {} };
      }
    );
  }

  function fieldList(pairs) {
    return (
      '<dl>' +
      pairs
        .map(function (p) {
          return '<dt>' + esc(p[0]) + '</dt><dd>' + esc(p[1]) + '</dd>';
        })
        .join('') +
      '</dl>'
    );
  }

  function entryCards(entries) {
    if (!entries || !entries.length) return '<p class="omp-muted">No sample rows in this view.</p>';
    return (
      '<div class="omp-cards">' +
      entries
        .map(function (e) {
          return (
            '<article class="omp-card">' +
            fieldList([
              ['Entry', e.entry_id || '—'],
              ['When', shortWhen(e.at)],
              ['Member', e.member_id || '—'],
              ['Memo', e.memo || '—'],
              ['Debit', money(financialLineTotals(e).debit_cents)],
              ['Credit', money(financialLineTotals(e).credit_cents)],
              ['OMNI tracking', money(memoLineTotals(e).debit_cents)],
            ]) +
            '</article>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function entryTable(entries) {
    if (!entries || !entries.length) return '<p class="omp-muted">No sample rows in this view.</p>';
    return (
      '<div class="omp-table-wrap omp-desktop-only"><table class="omp-table"><thead><tr><th>Entry</th><th>When</th><th>Member</th><th>Memo</th><th>Debit</th><th>Credit</th><th>OMNI tracking</th></tr></thead><tbody>' +
      entries
        .map(function (e) {
          return (
            '<tr><td>' +
            esc(e.entry_id) +
            '</td><td>' +
            esc(shortWhen(e.at)) +
            '</td><td>' +
            esc(e.member_id || '—') +
            '</td><td>' +
            esc(e.memo) +
            '</td><td>' +
            esc(money(financialLineTotals(e).debit_cents)) +
            '</td><td>' +
            esc(money(financialLineTotals(e).credit_cents)) +
            '</td><td>' +
            esc(money(memoLineTotals(e).debit_cents)) +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table></div>'
    );
  }

  function entryRows(entries) {
    return entryCards(entries) + entryTable(entries);
  }

  function renderLedger(host, data, sourceLabel) {
    var tb = data.trial_balance || {};
    var costs = data.costs_by_provider || {};
    var rounding = data.rounding || {};
    var omni = data.omni_tracking_units || {};
    var views = [
      { id: 'inflows', label: 'Subscription inflows', html: entryRows(data.subscription_inflows) },
      { id: 'payments', label: 'Payments and top-ups', html: entryRows(data.payments_and_topups) },
      { id: 'fees', label: 'Fees', html: entryRows(data.fees) },
      {
        id: 'costs',
        label: 'Azure / xAI / Twilio costs',
        html:
          '<div class="omp-grid cols-3">' +
          '<div class="omp-stat"><div class="omp-muted">Azure measured</div><div class="n">' +
          esc(money(costs.azure_measured_cents)) +
          '</div></div>' +
          '<div class="omp-stat"><div class="omp-muted">xAI measured</div><div class="n">' +
          esc(money(costs.xai_measured_cents)) +
          '</div></div>' +
          '<div class="omp-stat"><div class="omp-muted">Twilio measured</div><div class="n">' +
          esc(money(costs.twilio_measured_cents)) +
          '</div></div></div>' +
          '<p class="mt-4 omp-muted">Actual provider costs are recorded separately from amounts charged to members.</p>' +
          entryRows(costs.entries),
      },
      {
        id: 'usage',
        label: 'Usage',
        html:
          '<div class="omp-cards">' +
          (data.usage || [])
            .map(function (u) {
              return (
                '<article class="omp-card">' +
                fieldList([
                  ['Member', u.member_id],
                  ['Kind', u.kind],
                  ['Provider', u.provider],
                  ['Measured', money(u.measured_cost_cents)],
                  ['Rounding', money(u.rounding_cents)],
                  ['Equivalent', money(u.equivalent_cost_cents) + ' Estimated'],
                  ['Funding', u.funding || '—'],
                ]) +
                '</article>'
              );
            })
            .join('') +
          '</div>' +
          '<div class="omp-table-wrap omp-desktop-only"><table class="omp-table"><thead><tr><th>Member</th><th>Kind</th><th>Provider</th><th>Measured</th><th>Rounding</th><th>Equivalent</th><th>Funding</th></tr></thead><tbody>' +
          (data.usage || [])
            .map(function (u) {
              return (
                '<tr><td>' +
                esc(u.member_id) +
                '</td><td>' +
                esc(u.kind) +
                '</td><td>' +
                esc(u.provider) +
                '</td><td>' +
                esc(money(u.measured_cost_cents)) +
                '</td><td>' +
                esc(money(u.rounding_cents)) +
                '</td><td>' +
                esc(money(u.equivalent_cost_cents)) +
                ' Estimated</td><td>' +
                esc(u.funding) +
                '</td></tr>'
              );
            })
            .join('') +
          '</tbody></table></div>',
      },
      {
        id: 'rounding',
        label: 'Rounding',
        html:
          '<p class="mb-4">Sample rounding total: <strong>' +
          esc(money(rounding.rounding_cents)) +
          '</strong>. Sample rounding rule, not decided.</p>' +
          entryRows(rounding.entries),
      },
      {
        id: 'free',
        label: 'Free-level status',
        html:
          '<div class="omp-cards">' +
          (data.free_level_status || [])
            .map(function (m) {
              return (
                '<article class="omp-card">' +
                fieldList([
                  ['Member', m.display_name || m.member_id],
                  ['Plan', plainPlan(m.plan)],
                  ['Status', plainStatus(m.plan_status)],
                  ['Free ends', m.free_ends_at || '—'],
                  ['Allowance left', money(m.free_allowance_remaining_cents)],
                  ['Metered', m.metered_usage_allowed ? 'allowed' : 'restricted'],
                ]) +
                '</article>'
              );
            })
            .join('') +
          '</div>' +
          '<div class="omp-table-wrap omp-desktop-only"><table class="omp-table"><thead><tr><th>Member</th><th>Plan</th><th>Status</th><th>Free ends</th><th>Allowance left</th><th>Metered</th></tr></thead><tbody>' +
          (data.free_level_status || [])
            .map(function (m) {
              return (
                '<tr><td>' +
                esc(m.display_name || m.member_id) +
                '</td><td>' +
                esc(plainPlan(m.plan)) +
                '</td><td>' +
                esc(plainStatus(m.plan_status)) +
                '</td><td>' +
                esc(m.free_ends_at || '—') +
                '</td><td>' +
                esc(money(m.free_allowance_remaining_cents)) +
                '</td><td>' +
                esc(m.metered_usage_allowed ? 'allowed' : 'restricted') +
                '</td></tr>'
              );
            })
            .join('') +
          '</tbody></table></div>',
      },
      {
        id: 'omni',
        label: 'OMNI tracking units',
        html:
          '<p class="mb-4">' +
          esc(omni.label || 'display proposal, not a Stripe setting') +
          '. 1 OMNI unit = $' +
          esc(omni.one_omni_usd_equivalent || '1.00') +
          ' equivalent. No wallets, transfers, or conversion.</p>' +
          entryRows(omni.entries),
      },
      {
        id: 'exceptions',
        label: 'Reconciliation exceptions',
        html:
          (data.reconciliation_exceptions || []).length === 0
            ? '<p class="omp-muted">No sample exceptions.</p>'
            : '<div class="omp-cards">' +
              data.reconciliation_exceptions
                .map(function (x) {
                  return (
                    '<article class="omp-card">' +
                    fieldList([
                      ['Kind', x.kind],
                      ['Member', x.member_id || '—'],
                      ['Detail', x.detail || '—'],
                    ]) +
                    '</article>'
                  );
                })
                .join('') +
              '</div>' +
              '<div class="omp-table-wrap omp-desktop-only"><table class="omp-table"><thead><tr><th>Kind</th><th>Member</th><th>Detail</th></tr></thead><tbody>' +
              data.reconciliation_exceptions
                .map(function (x) {
                  return (
                    '<tr><td>' +
                    esc(x.kind) +
                    '</td><td>' +
                    esc(x.member_id || '—') +
                    '</td><td>' +
                    esc(x.detail) +
                    '</td></tr>'
                  );
                })
                .join('') +
              '</tbody></table></div>',
      },
      {
        id: 'trial',
        label: 'Trial balance',
        html:
          '<p class="mb-4">Financial books balanced: <strong>' +
          esc(financialTrialTotals(tb).balanced ? 'yes' : 'no') +
          '</strong> · debit ' +
          esc(money(financialTrialTotals(tb).debit_cents)) +
          ' · credit ' +
          esc(money(financialTrialTotals(tb).credit_cents)) +
          '</p>' +
          '<p class="mb-4 omp-muted">Memo and OMNI tracking accounts are listed separately and are not added into these dollar totals.</p>' +
          '<div class="omp-cards">' +
          (tb.accounts || [])
            .map(function (a) {
              return (
                '<article class="omp-card">' +
                fieldList([
                  ['Account', a.account],
                  ['Name', a.name],
                  [isMemoAccount(a.account) ? 'Memo debit' : 'Debit', money(a.debit_cents)],
                  [isMemoAccount(a.account) ? 'Memo credit' : 'Credit', money(a.credit_cents)],
                  ['Net', money(a.net_cents)],
                ]) +
                '</article>'
              );
            })
            .join('') +
          '</div>' +
          '<div class="omp-table-wrap omp-desktop-only"><table class="omp-table"><thead><tr><th>Account</th><th>Name</th><th>Kind</th><th>Debit</th><th>Credit</th><th>Net</th></tr></thead><tbody>' +
          (tb.accounts || [])
            .map(function (a) {
              return (
                '<tr><td>' +
                esc(a.account) +
                '</td><td>' +
                esc(a.name) +
                '</td><td>' +
                esc(isMemoAccount(a.account) ? 'memo / tracking' : 'financial') +
                '</td><td>' +
                esc(money(a.debit_cents)) +
                '</td><td>' +
                esc(money(a.credit_cents)) +
                '</td><td>' +
                esc(money(a.net_cents)) +
                '</td></tr>'
              );
            })
            .join('') +
          '</tbody></table></div>',
      },
    ];

    host.innerHTML =
      '<div class="omp-banner"><strong>FICTIONAL SAMPLE DATA</strong> — ' +
      esc(sourceLabel || 'private steward ledger preview') +
      '. Not live money, not Stripe, not production members. OMNI is a tracking label only.</div>' +
      '<div class="omp-tabs" role="tablist">' +
      views
        .map(function (v, i) {
          return (
            '<button type="button" role="tab" data-omp-tab="' +
            esc(v.id) +
            '" aria-selected="' +
            (i === 0 ? 'true' : 'false') +
            '">' +
            esc(v.label) +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      views
        .map(function (v, i) {
          return (
            '<div class="panel rounded-2xl p-6' +
            (i === 0 ? '' : ' omp-hidden') +
            '" data-omp-panel="' +
            esc(v.id) +
            '">' +
            v.html +
            '</div>'
          );
        })
        .join('');

    host.querySelectorAll('[data-omp-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-omp-tab');
        host.querySelectorAll('[data-omp-tab]').forEach(function (b) {
          b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
        });
        host.querySelectorAll('[data-omp-panel]').forEach(function (p) {
          if (p.getAttribute('data-omp-panel') === id) p.classList.remove('omp-hidden');
          else p.classList.add('omp-hidden');
        });
      });
    });
  }

  function renderUsage(host, payload, members, opts) {
    opts = opts || {};
    var memberId = payload.member && payload.member.member_id;
    var period = payload.this_period || {};
    var member = payload.member || {};
    var card = usageCard(payload);
    var periodLabel = card.live_overlay ? 'Last 7 days' : 'This period';
    var sampleReview = opts.sampleReview === true;
    var options = (members || [])
      .map(function (m) {
        return (
          '<option value="' +
          esc(m.member_id) +
          '"' +
          (m.member_id === memberId ? ' selected' : '') +
          '>' +
          esc(m.display_name) +
          ' · fictional sample</option>'
        );
      })
      .join('');
    var banner = sampleReview
      ? '<div class="omp-banner"><strong>FICTIONAL SAMPLE DATA</strong> — local member review only. A member sees only their own usage. Shared live view: <a class="gloss" href="' +
        esc(HUB_USAGE_URL) +
        '">hub Profile · My usage</a>.</div>'
      : '<div class="omp-banner">Private membership preview. You see only your own usage. Shared hub view: <a class="gloss" href="' +
        esc(HUB_USAGE_URL) +
        '">hub Profile · My usage</a>.</div>';
    var picker = sampleReview
      ? '<div class="panel rounded-2xl p-6 mb-5">' +
        '<label class="omp-muted" for="omp-sample-member">Local sample member</label>' +
        '<select id="omp-sample-member" class="mt-2" style="display:block;width:100%;max-width:24rem;min-height:44px;background:#0a0f14;color:#e8e4d9;border:1px solid rgba(196,163,90,.3);border-radius:.6rem;padding:.4rem .6rem;">' +
        options +
        '</select>' +
        '<p class="mt-3 text-sm omp-muted">Sample picker is local review only. It is not a live member switcher and does not use session tokens.</p>' +
        '</div>'
      : '';
    host.innerHTML =
      banner +
      picker +
      '<div class="omp-grid cols-2">' +
      '<div class="omp-stat"><div class="omp-muted">' +
      esc(periodLabel) +
      ' · AI usage</div><div class="n">' +
      esc(period.ai_usage_count) +
      '</div></div>' +
      '<div class="omp-stat"><div class="omp-muted">' +
      esc(periodLabel) +
      ' · SMS segments</div><div class="n">' +
      esc(period.sms_segments) +
      '</div></div>' +
      '<div class="omp-stat"><div class="omp-muted">Measured cost · Estimated</div><div class="n">' +
      esc(period.measured_cost_usd ? '$' + period.measured_cost_usd : money(period.measured_cost_cents)) +
      '</div></div>' +
      '<div class="omp-stat"><div class="omp-muted">Rounding · Estimated</div><div class="n">' +
      esc(period.rounding_usd ? '$' + period.rounding_usd : money(period.rounding_cents)) +
      '</div></div>' +
      '<div class="omp-stat"><div class="omp-muted">Total equivalent cost · Estimated</div><div class="n">' +
      esc(period.equivalent_cost_usd ? '$' + period.equivalent_cost_usd : money(period.equivalent_cost_cents)) +
      '</div></div>' +
      '<div class="omp-stat"><div class="omp-muted">OMNI tracking units</div><div class="n">' +
      esc(period.omni_units_display || '0.00') +
      '</div><p class="mt-2 text-sm omp-muted">' +
      esc(period.omni_label || 'display proposal, not a Stripe setting') +
      '</p></div>' +
      '</div>' +
      '<div class="panel rounded-2xl p-6 mt-5">' +
      '<p>Plan: <strong>' +
      esc(card.plan) +
      '</strong> · ' +
      esc(card.status) +
      '</p>' +
      '<p class="mt-2">Allowance left: ' +
      esc(
        String(card.status).toLowerCase().indexOf('ended') !== -1
          ? '$0.00'
          : member.allowance_left_usd
            ? '$' + member.allowance_left_usd
            : money(payload.allowance_left_cents)
      ) +
      '</p>' +
      '<p class="mt-2">Credit balance: ' +
      esc(card.prepaid_label) +
      '</p>' +
      '<p class="mt-2">Renewal date: ' +
      esc(formatEastern(member.renewal_at || payload.renewal_at)) +
      '</p>' +
      '<p class="mt-2">Free-period end: ' +
      esc(formatEastern(member.free_ends_at || payload.free_period_end)) +
      '</p>' +
      '<p class="mt-3 text-sm omp-muted">Rounding rule and free-level amounts are sample settings, not decided. Nothing is charged automatically.</p>' +
      '</div>';

    var sel = host.querySelector('#omp-sample-member');
    if (sel) {
      sel.addEventListener('change', function () {
        try {
          sessionStorage.setItem(SAMPLE_MEMBER_KEY, sel.value);
        } catch (e) {}
        mountUsage(host);
      });
    }
  }

  function bindLocalReview(host) {
    var btn = host.querySelector('[data-omni-local-sample-review]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      setLocalSampleReview(true);
      mountLedger(host);
    });
  }

  function showLedgerGate(host, message) {
    host.innerHTML = gateHtml('ledger');
    if (message) {
      host.insertAdjacentHTML('afterbegin', '<p class="omp-banner">' + esc(message) + '</p>');
    }
    bindLocalReview(host);
  }

  function mountLedger(host) {
    if (!host) return;
    ensurePreviewCss(document);
    if (!flagEnabled()) {
      showNotFound(host);
      return;
    }
    var creds = stewardCredentials();
    var localReview = isLocalHost(window.location.hostname) && localSampleReviewOn();
    if (!creds.present && !localReview) {
      showLedgerGate(host);
      return;
    }
    host.innerHTML = '<p class="omp-muted">Checking steward access…</p>';
    var url =
      apiBase({ localSampleReview: localReview && !creds.present }) +
      '/api/membership-preview/admin/ledger';
    fetchJson(url, { localSampleReview: localReview && !creds.present, usage: false })
      .then(function (res) {
        if (res.status === 401 || res.status === 403) {
          setLocalSampleReview(false);
          try {
            if (window.OmniKingdomAuth && window.OmniKingdomAuth.clearStewardSession) {
              window.OmniKingdomAuth.clearStewardSession(window.sessionStorage);
            } else {
              sessionStorage.removeItem(PREVIEW_SESSION_KEY);
            }
          } catch (e) {}
          showLedgerGate(host, 'Steward authorization required. Display-only sessions and ordinary members cannot open the ledger.');
          return;
        }
        if (!res.ok) {
          showLedgerGate(host, 'Ledger unavailable (' + res.status + ').');
          return;
        }
        renderLedger(
          host,
          res.data || {},
          localReview && !creds.present
            ? 'labeled local sample-data review'
            : 'steward ledger from the membership preview backend'
        );
      })
      .catch(function () {
        showLedgerGate(host, 'Could not reach the membership preview backend. The ledger stays closed.');
      });
  }

  function selectedSampleMember() {
    try {
      return sessionStorage.getItem(SAMPLE_MEMBER_KEY) || 'prev_ben';
    } catch (e) {
      return 'prev_ben';
    }
  }

  function mountUsage(host) {
    if (!host) return;
    ensurePreviewCss(document);
    if (!flagEnabled()) {
      showNotFound(host);
      return;
    }
    var creds = usageCredentials();
    var localReview = isLocalHost(window.location.hostname) && localSampleReviewOn();
    if (!creds.present && !readDisplaySession() && !localReview) {
      host.innerHTML =
        gateHtml('usage') +
        '<p class="mt-5"><a class="gloss" href="' +
        esc(HUB_USAGE_URL) +
        '">Open shared hub My usage</a></p>';
      return;
    }
    if (creds.present) {
      host.innerHTML = '<p class="omp-muted">Loading your usage…</p>';
      fetchJson(LIVE_API + '/api/membership-preview/me/usage', { usage: true })
        .then(function (res) {
          if (!res.ok) throw new Error(String(res.status));
          renderUsage(host, res.data || {}, [], { sampleReview: false });
        })
        .catch(function () {
          host.innerHTML =
            '<div class="omp-banner">Could not load your usage. Open <a class="gloss" href="' +
            esc(HUB_USAGE_URL) +
            '">hub Profile · My usage</a>.</div>';
        });
      return;
    }
    if (!localReview) {
      var unlinked = memberPreviewUnlinked();
      host.innerHTML =
        '<div class="panel rounded-2xl p-7">' +
        '<p class="omp-kicker mb-3">Member usage</p>' +
        '<p class="text-mist leading-relaxed">' +
        (unlinked
          ? 'This sign-in is not linked to an existing OMNI account. Complete the existing verification flow, then return to My usage.'
          : 'A display-only Exchange session cannot prove identity to the preview API. Sign in again so Exchange can request your own usage session, or open the shared hub view.') +
        '</p>' +
        '<p class="mt-4"><a class="gloss" href="' +
        esc(HUB_USAGE_URL) +
        '">Open hub Profile · My usage</a></p>' +
        (isLocalHost(window.location.hostname)
          ? '<p class="mt-5"><button type="button" class="gloss" data-omni-local-sample-review style="background:none;border:0;padding:0;cursor:pointer;font:inherit;">Open labeled local sample-data review</button></p>'
          : '') +
        '</div>';
      var btn = host.querySelector('[data-omni-local-sample-review]');
      if (btn) {
        btn.addEventListener('click', function () {
          setLocalSampleReview(true);
          mountUsage(host);
        });
      }
      return;
    }
    host.innerHTML = '<p class="omp-muted">Loading fictional sample usage…</p>';
    Promise.all([
      fetchJson('/local-preview/usage.json', { localSampleReview: true }),
      fetchJson('/local-preview/members.json', { localSampleReview: true }),
    ])
      .then(function (pair) {
        if (!pair[0].ok || !pair[1].ok) throw new Error('denied');
        var usage = pair[0].data || {};
        var members = (pair[1].data && pair[1].data.members) || [];
        var id = selectedSampleMember();
        var payload = usage[id] || usage.prev_ben;
        if (!payload) throw new Error('missing sample');
        renderUsage(host, payload, members, { sampleReview: true });
      })
      .catch(function () {
        host.innerHTML =
          '<div class="omp-banner"><strong>FICTIONAL SAMPLE DATA</strong> could not be loaded. Start the local review server. Members otherwise open <a class="gloss" href="' +
          esc(HUB_USAGE_URL) +
          '">hub Profile · My usage</a>.</div>';
      });
  }

  function bootPage() {
    var ledger = document.getElementById('membership-ledger');
    var usage = document.getElementById('membership-usage');
    if (ledger) mountLedger(ledger);
    if (usage) mountUsage(usage);
  }

  function bootEnabled() {
    ensurePreviewCss(document);
    showPreviewChrome(document);
    injectNav(document);
    bootPage();
    if (window.OmniMembershipStatusBar && window.OmniMembershipStatusBar.boot) {
      window.OmniMembershipStatusBar.boot();
    }
    document.addEventListener('omni-chrome-ready', function () {
      injectNav(document);
      bootPage();
    });
    setTimeout(function () {
      injectNav(document);
      bootPage();
    }, 400);
  }

  function boot() {
    if (boot.started) {
      if (flagEnabled()) injectNav(document);
      return;
    }
    boot.started = true;
    whenReady().then(function (on) {
      if (!on) {
        if (document.getElementById('membership-ledger') || document.getElementById('membership-usage')) {
          showNotFoundPage();
        }
        return;
      }
      bootEnabled();
    });
  }

  return {
    FLAG_NAME: FLAG_NAME,
    HUB_USAGE_URL: HUB_USAGE_URL,
    HUB_STEWARD_LOGIN: HUB_STEWARD_LOGIN,
    LIVE_API: LIVE_API,
    financialLineTotals: financialLineTotals,
    financialTrialTotals: financialTrialTotals,
    stewardHandoffHref: stewardHandoffHref,
    flagEnabled: flagEnabled,
    siteFlagEnabled: siteFlagOn,
    whenReady: whenReady,
    statusAllowsPreview: statusAllowsPreview,
    isLocalHost: isLocalHost,
    stewardCredentials: stewardCredentials,
    usageCredentials: usageCredentials,
    displaySessionCannotOpenLedger: displaySessionCannotOpenLedger,
    memberSessionCannotOpenLedger: memberSessionCannotOpenLedger,
    plainPlan: plainPlan,
    plainStatus: plainStatus,
    usageCard: usageCard,
    injectNav: injectNav,
    mountLedger: mountLedger,
    mountUsage: mountUsage,
    boot: boot,
    money: money,
  };
});
