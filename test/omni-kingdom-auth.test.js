/**
 * Sister-side kingdom handoff. Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../js/omni-kingdom-auth.js');

const HUB = 'https://onemissionnetworkandinstitute.org';

function memStorage(initial) {
  const m = Object.assign({}, initial || {});
  return {
    getItem(k) {
      return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null;
    },
    setItem(k, v) {
      m[k] = String(v);
    },
    removeItem(k) {
      delete m[k];
    },
  };
}

function createEl(tag) {
  const el = {
    tag: String(tag || '').toLowerCase(),
    attrs: {},
    className: '',
    children: [],
    parentNode: null,
    _text: '',
    _listeners: {},
    setAttribute(k, v) {
      this.attrs[k] = String(v);
    },
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
    },
    hasAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attrs, k);
    },
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      if (!ref) {
        this.children.push(child);
        return child;
      }
      const i = this.children.indexOf(ref);
      if (i < 0) this.children.push(child);
      else this.children.splice(i, 0, child);
      return child;
    },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      child.parentNode = null;
      return child;
    },
    addEventListener(type, fn) {
      (this._listeners[type] || (this._listeners[type] = [])).push(fn);
    },
    click() {
      const list = this._listeners.click || [];
      for (let i = 0; i < list.length; i++) list[i]({ type: 'click' });
    },
    querySelector(sel) {
      return queryAll(this, sel)[0] || null;
    },
    querySelectorAll(sel) {
      return queryAll(this, sel);
    },
  };
  Object.defineProperty(el, 'textContent', {
    get() {
      if (this.children.length) return this.children.map((c) => c.textContent).join('');
      return this._text || '';
    },
    set(v) {
      this._text = v == null ? '' : String(v);
      this.children = [];
    },
  });
  Object.defineProperty(el, 'firstChild', {
    get() {
      return this.children[0] || null;
    },
  });
  Object.defineProperty(el, 'href', {
    get() {
      return this.getAttribute('href') || '';
    },
    set(v) {
      this.setAttribute('href', v);
    },
  });
  Object.defineProperty(el, 'id', {
    get() {
      return this.getAttribute('id') || '';
    },
    set(v) {
      this.setAttribute('id', v);
    },
  });
  return el;
}

function unquote(v) {
  v = String(v).trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  return v;
}

function parseCompound(part) {
  const out = { tag: '*', classes: [], attrs: [], notClasses: [], id: '' };
  const re = /([a-zA-Z0-9_-]+)|([.#])([a-zA-Z0-9_-]+)|\[([^\]]+)\]|:not\(\.([a-zA-Z0-9_-]+)\)/g;
  let m;
  while ((m = re.exec(part))) {
    if (m[1] && !m[2]) out.tag = m[1].toLowerCase();
    else if (m[2] === '.') out.classes.push(m[3]);
    else if (m[2] === '#') out.id = m[3];
    else if (m[4]) {
      const attr = m[4];
      const star = attr.indexOf('*=');
      const eq = attr.indexOf('=');
      if (star !== -1) out.attrs.push({ name: attr.slice(0, star), op: '*=', value: unquote(attr.slice(star + 2)) });
      else if (eq !== -1) out.attrs.push({ name: attr.slice(0, eq), op: '=', value: unquote(attr.slice(eq + 1)) });
      else out.attrs.push({ name: attr, op: 'has' });
    } else if (m[5]) out.notClasses.push(m[5]);
  }
  return out;
}

function classListOf(el) {
  return String(el.className || '')
    .split(/\s+/)
    .filter(Boolean);
}

function matchCompound(el, c) {
  if (c.tag !== '*' && el.tag !== c.tag) return false;
  const classes = classListOf(el);
  for (let i = 0; i < c.classes.length; i++) {
    if (!classes.includes(c.classes[i])) return false;
  }
  for (let n = 0; n < c.notClasses.length; n++) {
    if (classes.includes(c.notClasses[n])) return false;
  }
  if (c.id && el.getAttribute('id') !== c.id) return false;
  for (let a = 0; a < c.attrs.length; a++) {
    const attr = c.attrs[a];
    const val = el.getAttribute(attr.name);
    if (val == null) return false;
    if (attr.op === '=' && val !== attr.value) return false;
    if (attr.op === '*=' && String(val).indexOf(attr.value) === -1) return false;
  }
  return true;
}

function descendants(root) {
  const all = [];
  function walk(node) {
    const kids = node.children || [];
    for (let i = 0; i < kids.length; i++) {
      all.push(kids[i]);
      walk(kids[i]);
    }
  }
  walk(root);
  return all;
}

function queryAll(root, selector) {
  const compounds = String(selector)
    .trim()
    .split(/\s+/)
    .map(parseCompound);
  let level = descendants(root);
  for (let c = 0; c < compounds.length; c++) {
    const matched = level.filter((el) => matchCompound(el, compounds[c]));
    if (c === compounds.length - 1) return matched;
    const next = [];
    matched.forEach((el) => descendants(el).forEach((d) => next.push(d)));
    level = next;
  }
  return [];
}

function createDoc() {
  const doc = createEl('#document');
  doc.head = createEl('head');
  doc.body = createEl('body');
  doc.documentElement = createEl('html');
  doc.appendChild(doc.head);
  doc.appendChild(doc.body);
  doc.createElement = (tag) => createEl(tag);
  doc.getElementById = (id) => descendants(doc).find((el) => el.getAttribute('id') === id) || null;
  return doc;
}

function exchangeDoc() {
  const doc = createDoc();
  const header = doc.createElement('header');
  header.setAttribute('data-site-chrome', 'ready');
  const actions = doc.createElement('div');
  actions.className = 'net-actions';
  const nav = doc.createElement('nav');
  nav.className = 'net-nav-desktop';
  nav.setAttribute('aria-label', 'Primary');
  const page = doc.createElement('a');
  page.href = 'traces.html';
  page.textContent = 'Traces';
  nav.appendChild(page);
  actions.appendChild(nav);
  const menu = doc.createElement('div');
  menu.id = 'net-mobile-menu';
  const menuLink = doc.createElement('a');
  menuLink.href = 'traces.html';
  menuLink.textContent = 'Traces';
  menu.appendChild(menuLink);
  header.appendChild(actions);
  header.appendChild(menu);
  const kingdom = doc.createElement('nav');
  kingdom.className = 'kingdom-bar';
  kingdom.setAttribute('aria-label', 'Kingdom');
  doc.body.appendChild(header);
  doc.body.appendChild(kingdom);
  return doc;
}

const here = {
  origin: 'https://omniexchange.org',
  pathname: '/traces',
  search: '?q=1',
  hash: '#keep',
};

test('sign-in and sign-out links use the hub handoff and drop the hash', () => {
  const signIn = auth.signInHref(here);
  const signOut = auth.signOutHref({
    origin: 'https://www.omniexchange.org',
    pathname: '/books',
    search: '',
    hash: '#chapter',
  });
  assert.equal(new URL(signIn).origin, HUB);
  assert.equal(new URL(signIn).pathname, '/api/kingdom/handoff/start');
  assert.equal(new URL(signIn).searchParams.get('return'), 'https://omniexchange.org/traces?q=1');
  assert.equal(new URL(signOut).pathname, '/api/kingdom/handoff/signout');
  assert.equal(new URL(signOut).searchParams.get('return'), 'https://www.omniexchange.org/books');
  assert.equal(signIn.includes('#'), false);
  assert.equal(signOut.includes('#'), false);
});

test('return query on the page is not used as an open redirect', () => {
  const href = auth.signInHref({
    origin: 'https://omniexchange.org',
    pathname: '/',
    search: '?return=https://evil.example/',
    hash: '',
  });
  const url = new URL(href);
  assert.equal(url.origin, HUB);
  assert.equal(url.searchParams.get('return'), 'https://omniexchange.org/?return=https://evil.example/');
});

test('hash token keeps plus signs and strips only handoff keys', () => {
  const loc = {
    pathname: '/rules',
    search: '',
    hash: '#section&omni_handoff=ab%2Bcd%3D&omni_handoff_error=not_configured',
  };
  assert.equal(auth.hashParam(loc, 'omni_handoff'), 'ab+cd=');
  assert.equal(auth.hashParam({ hash: '#omni_handoff=ab+cd' }, 'omni_handoff'), 'ab+cd');
  assert.equal(auth.hashParam(loc, 'omni_handoff_error'), 'not_configured');
  assert.equal(auth.stripHashParams(loc, ['omni_handoff', 'omni_handoff_error']), '/rules#section');
  assert.equal(auth.hashParam({ hash: '' }, 'omni_handoff'), null);
});

test('first name is the short display name and never an email', () => {
  assert.equal(auth.firstName('Tim Steward'), 'Tim');
  assert.equal(auth.firstName('  Ada   Lovelace '), 'Ada');
  assert.equal(auth.firstName('pat@example.com'), '');
  assert.equal(auth.firstName('Pat <pat@example.com>'), '');
  assert.equal(auth.firstName('<b>Tim</b>'), 'Tim');
  assert.equal(auth.firstName(''), '');
  assert.equal(auth.firstName('ABCDEFGHIJKLMNOPQRST'), 'ABCDEFGHIJKLMNOPQ\u2026');
});

test('session lasts 14 days and drops when expired or corrupt', () => {
  const now = 1_700_000_000_000;
  const storage = memStorage();
  const saved = auth.writeSession(storage, { name: 'Tim Steward', prov: 'Google' }, now);
  assert.deepEqual(Object.keys(saved).sort(), ['exp_local', 'name', 'prov']);
  assert.equal(saved.exp_local, now + auth.SESSION_TTL_MS);
  assert.equal(saved.prov, 'google');
  assert.equal(auth.SESSION_KEY, 'omni_kingdom_session');
  assert.equal(auth.readSession(storage, now + 10).name, 'Tim Steward');
  assert.equal(auth.readSession(storage, saved.exp_local), null);
  assert.equal(storage.getItem(auth.SESSION_KEY), null);

  storage.setItem(auth.SESSION_KEY, '{');
  assert.equal(auth.readSession(storage, now), null);
  assert.equal(storage.getItem(auth.SESSION_KEY), null);

  storage.setItem(
    auth.SESSION_KEY,
    JSON.stringify({ name: 'Ada', prov: 'aad', exp_local: now + 5 })
  );
  assert.equal(auth.readSession(storage, now + 4).name, 'Ada');
  assert.equal(auth.readSession(storage, now + 5), null);
});

test('verify stores a display session, strips the hash, and does not keep the token', async () => {
  const storage = memStorage();
  const replaced = [];
  let seen;
  const result = await auth.consumeHandoff({
    location: {
      origin: 'https://omniexchange.org',
      pathname: '/network',
      search: '',
      hash: '#omni_handoff=sekret-token',
    },
    storage,
    now: 50,
    replaceUrl(next) {
      replaced.push(next);
    },
    fetch(url, opts) {
      seen = { url, opts };
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ ok: true, name: 'Tim Steward', prov: 'google', exp: 99 }),
      });
    },
  });
  assert.equal(result.status, 'signed-in');
  assert.deepEqual(replaced, ['/network']);
  assert.equal(seen.url, auth.VERIFY_URL);
  assert.equal(seen.opts.method, 'POST');
  assert.equal(seen.opts.credentials, 'omit');
  assert.equal(seen.opts.mode, 'cors');
  assert.equal(seen.opts.cache, 'no-store');
  assert.equal(seen.opts.headers['Content-Type'], 'text/plain');
  assert.equal(seen.opts.headers.Accept, 'application/json');
  assert.deepEqual(JSON.parse(seen.opts.body), { token: 'sekret-token' });
  const raw = storage.getItem(auth.SESSION_KEY);
  assert.equal(raw.includes('sekret-token'), false);
  const saved = JSON.parse(raw);
  assert.equal(saved.name, 'Tim Steward');
  assert.equal(saved.prov, 'google');
  assert.equal(saved.exp_local, 50 + auth.SESSION_TTL_MS);
});

test('verify failure and hub errors still leave Sign in available', async () => {
  const now = 1000;
  const storage = memStorage();
  auth.writeSession(storage, { name: 'Ada Lovelace', prov: 'aad' }, now);
  let fetches = 0;
  const rejected = await auth.consumeHandoff({
    location: { pathname: '/', search: '', hash: '#omni_handoff=bad' },
    storage,
    now,
    replaceUrl() {},
    fetch() {
      fetches += 1;
      return Promise.resolve({ ok: false, status: 401, json: () => Promise.resolve({ ok: false }) });
    },
  });
  assert.equal(rejected.status, 'rejected');
  assert.equal(auth.readSession(storage, now).name, 'Ada Lovelace');

  const down = await auth.consumeHandoff({
    location: { pathname: '/books', search: '', hash: '#omni_handoff=abc' },
    storage,
    replaceUrl() {},
    fetch() {
      fetches += 1;
      return Promise.reject(new Error('offline'));
    },
  });
  assert.equal(down.status, 'unreachable');
  assert.equal(auth.readSession(storage, now).name, 'Ada Lovelace');

  const replaced = [];
  const erred = await auth.consumeHandoff({
    location: { pathname: '/refused', search: '', hash: '#omni_handoff_error=not_configured' },
    storage,
    replaceUrl(next) {
      replaced.push(next);
    },
    fetch() {
      throw new Error('should not verify');
    },
  });
  assert.equal(erred.status, 'error');
  assert.deepEqual(replaced, ['/refused']);
  assert.equal(fetches, 2);

  const none = await auth.consumeHandoff({
    location: { pathname: '/', search: '', hash: '' },
    storage,
    fetch() {
      throw new Error('should not verify');
    },
  });
  assert.equal(none.status, 'none');
});

test('paints one Sign in control into the primary nav, not the kingdom bar or the closed menu', () => {
  const doc = exchangeDoc();
  const box = auth.paint(doc, { location: here, storage: memStorage() });
  assert.equal(box.parentNode.className, 'net-nav-desktop');
  const links = box.querySelectorAll('a');
  assert.equal(links.length, 1);
  assert.equal(links[0].textContent, 'Sign in');
  assert.equal(links[0].getAttribute('data-omni-kingdom-link'), 'in');
  assert.equal(links[0].getAttribute('target'), null);
  assert.equal(new URL(links[0].href).searchParams.get('return'), 'https://omniexchange.org/traces?q=1');
  assert.equal(doc.querySelector('.kingdom-bar').querySelector('[data-omni-kingdom-auth]'), null);
  assert.equal(doc.querySelector('#net-mobile-menu').querySelector('[data-omni-kingdom-auth]'), null);
  assert.equal(doc.querySelector('.net-nav-desktop').querySelector('a').textContent, 'Traces');

  auth.paint(doc, { location: here, storage: memStorage() });
  assert.equal(doc.querySelectorAll('[data-omni-kingdom-auth]').length, 1);
  assert.equal(doc.querySelectorAll('a[data-omni-kingdom-link="in"]').length, 1);
});

test('signed-in paint shows the first name and Sign out, and Sign out clears the session', () => {
  const doc = exchangeDoc();
  const storage = memStorage();
  const sessionStorage = memStorage();
  auth.writeSession(storage, { name: 'Tim Steward', prov: 'google' }, Date.now());
  sessionStorage.setItem(
    auth.STEWARD_SESSION_KEY,
    JSON.stringify({ session_token: 'preview_steward_example', expires_at: Date.now() + 60000 })
  );
  sessionStorage.setItem(
    auth.MEMBER_SESSION_KEY,
    JSON.stringify({
      session_token: 'preview_member_example',
      role: 'member',
      expires_at: new Date(Date.now() + 60000).toISOString(),
    })
  );
  const revokes = [];
  const box = auth.paint(doc, {
    location: here,
    storage,
    sessionStorage,
    fetch(url, opts) {
      revokes.push({ url, opts });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) });
    },
  });
  const name = box.querySelector('a[data-omni-kingdom-link="name"]');
  const out = box.querySelector('a[data-omni-kingdom-link="out"]');
  assert.equal(name.textContent, 'Tim');
  assert.equal(name.getAttribute('title'), 'Tim Steward');
  assert.equal(name.href, auth.PROFILE_URL);
  assert.equal(out.textContent, 'Sign out');
  assert.equal(new URL(out.href).pathname, '/api/kingdom/handoff/signout');
  out.click();
  assert.equal(storage.getItem(auth.SESSION_KEY), null);
  assert.equal(sessionStorage.getItem(auth.STEWARD_SESSION_KEY), null);
  assert.equal(sessionStorage.getItem(auth.MEMBER_SESSION_KEY), null);
  assert.equal(revokes.length, 2);
  assert.equal(revokes[0].url, 'https://onemission-omni-chat.azurewebsites.net/api/membership-preview/session/revoke');
  assert.equal(revokes[0].opts.headers.Authorization, 'Bearer preview_member_example');
  assert.equal(revokes[1].opts.headers.Authorization, 'Bearer preview_steward_example');
  assert.equal(revokes[0].opts.keepalive, true);
});

test('an email-shaped name is not shown; Sign out still is', () => {
  const doc = exchangeDoc();
  const box = auth.paint(doc, {
    location: here,
    session: { name: 'tim@example.com', prov: 'google', exp_local: Date.now() + 1000 },
  });
  assert.equal(box.querySelector('a[data-omni-kingdom-link="name"]'), null);
  assert.equal(box.querySelector('a[data-omni-kingdom-link="out"]').textContent, 'Sign out');
});

test('chrome that has not painted yet is left alone; a page without chrome gets a bar', () => {
  const waiting = createDoc();
  const header = waiting.createElement('header');
  header.setAttribute('data-site-chrome', '');
  waiting.body.appendChild(header);
  const script = waiting.createElement('script');
  script.setAttribute('src', 'js/site-chrome.js');
  waiting.head.appendChild(script);
  assert.equal(auth.findHost(waiting), null);
  assert.equal(auth.paint(waiting, { location: here, storage: memStorage() }), null);
  assert.equal(waiting.querySelector('[data-omni-kingdom-auth]'), null);

  const bare = createDoc();
  const bareHeader = bare.createElement('header');
  const kingdom = bare.createElement('nav');
  kingdom.className = 'kingdom-bar';
  bareHeader.appendChild(kingdom);
  bare.body.appendChild(bareHeader);
  const box = auth.paint(bare, { location: here, storage: memStorage() });
  assert.equal(box.parentNode.className, 'omni-kingdom-auth-bar');
  assert.equal(box.parentNode.getAttribute('aria-label'), 'Account');
  assert.equal(kingdom.querySelector('[data-omni-kingdom-auth]'), null);
  assert.equal(box.querySelector('a').textContent, 'Sign in');
});

test('expired local session paints Sign in', () => {
  const doc = exchangeDoc();
  const storage = memStorage();
  const sessionStorage = memStorage();
  storage.setItem(
    auth.SESSION_KEY,
    JSON.stringify({ name: 'Tim', prov: 'google', exp_local: 1 })
  );
  sessionStorage.setItem(
    auth.STEWARD_SESSION_KEY,
    JSON.stringify({ session_token: 'steward-session-example', expires_at: Date.now() + 60000 })
  );
  sessionStorage.setItem(
    auth.MEMBER_SESSION_KEY,
    JSON.stringify({ session_token: 'member-session-example', role: 'member', expires_at: 0 })
  );
  const box = auth.paint(doc, { location: here, storage, sessionStorage });
  assert.equal(box.querySelector('a').textContent, 'Sign in');
  assert.equal(storage.getItem(auth.SESSION_KEY), null);
  assert.equal(sessionStorage.getItem(auth.STEWARD_SESSION_KEY), null);
  assert.equal(sessionStorage.getItem(auth.MEMBER_SESSION_KEY), null);
});

test('flag off keeps the existing verify handoff and does not request a steward session', async () => {
  const calls = [];
  const result = await auth.consumeHandoff({
    location: { pathname: '/ledger', search: '', hash: '#omni_handoff=member-token' },
    storage: memStorage(),
    sessionStorage: memStorage(),
    previewEnabled: false,
    replaceUrl() {},
    fetch(url, opts) {
      calls.push({ url, opts });
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ ok: true, name: 'Ada Lovelace', prov: 'google', exp: 9 }),
      });
    },
  });
  assert.equal(result.status, 'signed-in');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, auth.VERIFY_URL);
  assert.equal(calls[0].opts.headers['Content-Type'], 'text/plain');
});

test('flag on stores a steward session in sessionStorage and keeps ordinary sign-in', async () => {
  const storage = memStorage();
  const sessionStorage = memStorage();
  const calls = [];
  const now = 1_700_000_000_000;
  const result = await auth.consumeHandoff({
    location: {
      origin: 'https://omniexchange.org',
      pathname: '/ledger',
      search: '',
      hash: '#omni_handoff=handoff-token-value',
    },
    storage,
    sessionStorage,
    previewEnabled: true,
    now,
    replaceUrl() {},
    fetch(url, opts) {
      calls.push({ url, opts });
      if (url === auth.STEWARD_SESSION_URL) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              ok: true,
              role: 'steward',
              session_token: 'preview_steward_example',
              token_type: 'preview_steward',
              expires_at: now + 900000,
              ttl_sec: 900,
              origin: 'https://omniexchange.org',
            }),
        });
      }
      if (url === auth.MEMBER_SESSION_URL) {
        return Promise.resolve({
          ok: false,
          status: 403,
          json: () => Promise.resolve({ ok: false }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ ok: true, name: 'Tim Steward', prov: 'google', exp: 9 }),
      });
    },
  });
  assert.equal(result.status, 'signed-in');
  assert.equal(calls.length, 3);
  const stewardCall = calls.find((c) => c.url === auth.STEWARD_SESSION_URL);
  const verifyCall = calls.find((c) => c.url === auth.VERIFY_URL);
  assert.ok(stewardCall);
  assert.ok(verifyCall);
  assert.equal(stewardCall.url.includes('handoff-token-value'), false);
  assert.equal(stewardCall.opts.method, 'POST');
  assert.equal(stewardCall.opts.credentials, 'omit');
  assert.equal(stewardCall.opts.headers['Content-Type'], 'text/plain');
  assert.equal(stewardCall.opts.headers.Accept, 'application/json');
  const memberCall = calls.find((c) => c.url === auth.MEMBER_SESSION_URL);
  assert.ok(memberCall);
  assert.equal(memberCall.opts.headers['Content-Type'], 'text/plain');
  assert.equal(memberCall.opts.method, 'POST');
  assert.deepEqual(JSON.parse(memberCall.opts.body), { token: 'handoff-token-value' });
  assert.equal(memberCall.url.includes('handoff-token-value'), false);
  assert.deepEqual(JSON.parse(stewardCall.opts.body), { token: 'handoff-token-value' });
  assert.equal(verifyCall.opts.headers['Content-Type'], 'text/plain');
  assert.equal(storage.getItem(auth.SESSION_KEY).includes('handoff-token-value'), false);
  assert.equal(storage.getItem(auth.STEWARD_SESSION_KEY), null);
  await new Promise((resolve) => setTimeout(resolve, 0));
  const saved = JSON.parse(sessionStorage.getItem(auth.STEWARD_SESSION_KEY));
  assert.equal(saved.session_token, 'preview_steward_example');
  assert.equal(saved.expires_at, now + 900000);
  assert.equal(sessionStorage.getItem(auth.STEWARD_SESSION_KEY).includes('handoff-token-value'), false);
});

test('sign-in returns before a slow preview session request finishes', async () => {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  const started = Date.now();
  const result = await auth.consumeHandoff({
    location: { pathname: '/', search: '', hash: '#omni_handoff=member-token' },
    storage: memStorage(),
    sessionStorage: memStorage(),
    previewEnabled: true,
    replaceUrl() {},
    fetch(url) {
      if (url === auth.STEWARD_SESSION_URL || url === auth.MEMBER_SESSION_URL) return held;
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ ok: true, name: 'Ada Lovelace', prov: 'google', exp: 9 }),
      });
    },
  });
  assert.equal(result.status, 'signed-in');
  assert.ok(Date.now() - started < 1000);
  release({ ok: false, status: 403, json: () => Promise.resolve({ ok: false }) });
});

test('expired member preview session is cleared', () => {
  const sessionStorage = memStorage();
  sessionStorage.setItem(
    auth.MEMBER_SESSION_KEY,
    JSON.stringify({
      session_token: 'preview_member_example',
      role: 'member',
      expires_at: '2020-01-01T00:00:00Z',
    })
  );
  assert.equal(auth.readMemberPreviewSession(sessionStorage, Date.now()), null);
  assert.equal(sessionStorage.getItem(auth.MEMBER_SESSION_KEY), null);
});

test('ordinary members still sign in when steward-session returns 403', async () => {
  const storage = memStorage();
  const sessionStorage = memStorage();
  const result = await auth.consumeHandoff({
    location: { pathname: '/', search: '', hash: '#omni_handoff=member-token' },
    storage,
    sessionStorage,
    previewEnabled: true,
    now: 50,
    replaceUrl() {},
    fetch(url) {
      if (url === auth.STEWARD_SESSION_URL) {
        return Promise.resolve({
          ok: false,
          status: 403,
          json: () => Promise.resolve({ ok: false, detail: 'Steward only' }),
        });
      }
      if (url === auth.MEMBER_SESSION_URL) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              ok: true,
              role: 'member',
              session_token: 'preview_member_example',
              token_type: 'preview_member',
              expires_at: '2026-12-30T16:00:00Z',
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ ok: true, name: 'Ada Lovelace', prov: 'aad', exp: 9 }),
      });
    },
  });
  assert.equal(result.status, 'signed-in');
  assert.equal(auth.readSession(storage, 50).name, 'Ada Lovelace');
  assert.equal(sessionStorage.getItem(auth.STEWARD_SESSION_KEY), null);
  await new Promise((resolve) => setTimeout(resolve, 0));
  const member = JSON.parse(sessionStorage.getItem(auth.MEMBER_SESSION_KEY));
  assert.equal(member.session_token, 'preview_member_example');
  assert.equal(member.role, 'member');
  assert.equal(member.expires_at, Date.parse('2026-12-30T16:00:00Z'));
  assert.equal(storage.getItem(auth.MEMBER_SESSION_KEY), null);
});

test('unlinked member-session marks verification needed and does not store a session', async () => {
  const storage = memStorage();
  const sessionStorage = memStorage();
  const result = await auth.consumeHandoff({
    location: { pathname: '/my-usage', search: '', hash: '#omni_handoff=member-token' },
    storage,
    sessionStorage,
    previewEnabled: true,
    now: 50,
    replaceUrl() {},
    fetch(url) {
      if (url === auth.STEWARD_SESSION_URL || url === auth.MEMBER_SESSION_URL) {
        return Promise.resolve({
          ok: false,
          status: 403,
          json: () => Promise.resolve({ ok: false }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ ok: true, name: 'Ada Lovelace', prov: 'x', exp: 9 }),
      });
    },
  });
  assert.equal(result.status, 'signed-in');
  assert.equal(sessionStorage.getItem(auth.MEMBER_SESSION_KEY), null);
  assert.equal(sessionStorage.getItem(auth.MEMBER_UNLINKED_KEY), '1');
  assert.equal(sessionStorage.getItem(auth.STEWARD_SESSION_KEY), null);
});

test('expired steward session is cleared and is not ledger proof', () => {
  const sessionStorage = memStorage();
  const now = 1000;
  sessionStorage.setItem(
    auth.STEWARD_SESSION_KEY,
    JSON.stringify({ session_token: 'steward-session-example', expires_at: now })
  );
  assert.equal(auth.readStewardSession(sessionStorage, now), null);
  assert.equal(sessionStorage.getItem(auth.STEWARD_SESSION_KEY), null);
});
