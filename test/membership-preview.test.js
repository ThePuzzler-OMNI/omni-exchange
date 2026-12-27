/**
 * Membership preview flag, preservation, and sample-data safety.
 * Run: node --test test/membership-preview.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const preview = require('../js/membership-preview.js');

const ROOT = path.join(__dirname, '..');

test('preview stays off until the site flag and backend status both enable it', () => {
  assert.equal(
    preview.flagEnabled({
      window: { OMNI_MEMBERSHIP_PREVIEW: true },
      location: { hostname: 'omniexchange.org' },
    }),
    false
  );
  assert.equal(
    preview.flagEnabled({
      window: { OMNI_MEMBERSHIP_PREVIEW: false, __omniPreviewStatusOn: true },
      location: { hostname: 'omniexchange.org' },
    }),
    false
  );
  assert.equal(
    preview.flagEnabled({
      window: { OMNI_MEMBERSHIP_PREVIEW: true, __omniPreviewStatusOn: true },
      location: { hostname: 'omniexchange.org' },
    }),
    true
  );
  assert.equal(
    preview.flagEnabled({
      window: { OMNI_MEMBERSHIP_PREVIEW: true },
      location: { hostname: 'omni-exchange-git-preview.vercel.app' },
      statusEnabled: true,
    }),
    false
  );
  assert.equal(
    preview.flagEnabled({
      window: { OMNI_MEMBERSHIP_PREVIEW: false },
      location: { hostname: '127.0.0.1' },
    }),
    false
  );
  assert.equal(
    preview.flagEnabled({
      window: { OMNI_MEMBERSHIP_PREVIEW: true },
      location: { hostname: '127.0.0.1' },
    }),
    true
  );
  assert.equal(preview.statusAllowsPreview(404, { detail: 'Not Found' }), false);
  assert.equal(
    preview.statusAllowsPreview(200, {
      ok: true,
      preview: true,
      sample: true,
      flag: 'OMNI_MEMBERSHIP_PREVIEW',
    }),
    true
  );
  assert.equal(preview.statusAllowsPreview(200, { ok: true, preview: false }), false);
});

test('site flag off makes no status request, and backend status alone does not enable preview', async () => {
  let calls = 0;
  const off = await preview.whenReady({
    forceProbe: true,
    window: { OMNI_MEMBERSHIP_PREVIEW: false },
    location: { hostname: 'omniexchange.org' },
    fetch() {
      calls += 1;
      return Promise.resolve({
        status: 200,
        json: () => Promise.resolve({ ok: true, preview: true }),
      });
    },
  });
  assert.equal(off, false);
  assert.equal(calls, 0);
  const missing = await preview.whenReady({
    forceProbe: true,
    window: { OMNI_MEMBERSHIP_PREVIEW: true },
    location: { hostname: 'www.omniexchange.org' },
    fetch() {
      return Promise.resolve({
        status: 404,
        json: () => Promise.resolve({ detail: 'Not Found' }),
      });
    },
  });
  assert.equal(missing, false);
  const on = await preview.whenReady({
    forceProbe: true,
    window: { OMNI_MEMBERSHIP_PREVIEW: true },
    location: { hostname: 'omniexchange.org' },
    fetch(url) {
      assert.equal(url, preview.LIVE_API + '/api/membership-preview/status');
      return Promise.resolve({
        status: 200,
        json: () => Promise.resolve({ ok: true, preview: true, sample: true, flag: 'OMNI_MEMBERSHIP_PREVIEW' }),
      });
    },
  });
  assert.equal(on, true);
  const vercel = fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8');
  assert.equal(vercel.includes('localhost'), false);
  assert.equal(vercel.includes('127.0.0.1'), false);
});

test('hub usage URL follows the profile hash convention', () => {
  assert.equal(
    preview.HUB_USAGE_URL,
    'https://onemissionnetworkandinstitute.org/profile.html#my-usage'
  );
  assert.match(preview.HUB_STEWARD_LOGIN, /login\.html\?admin=1/);
  assert.match(preview.HUB_STEWARD_LOGIN, /MasterPuzzlerCmdCntr/);
});

test('website code does not embed admin secrets or sample session tokens', () => {
  const files = [
    'js/membership-preview.js',
    'js/membership-preview-flag.js',
    'ledger.html',
    'my-usage.html',
    'scripts/local-preview.js',
  ];
  for (const rel of files) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/OMNI_ADMIN_SECRET\s*[:=]\s*['"][^'"]+['"]/.test(text), false, rel);
    assert.equal(/preview_[A-Za-z0-9]{20,}/.test(text), false, rel);
    assert.equal(/preview_steward_[A-Za-z0-9_-]{8,}/.test(text), false, rel);
    assert.equal(/X-OMNI-Admin-Secret['"]?\s*:/.test(text), false, rel);
  }
});

test('sample fixtures are fictional, labeled, and balanced', () => {
  const ledger = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/ledger.json'), 'utf8'));
  const members = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/members.json'), 'utf8'));
  assert.equal(ledger.sample, true);
  assert.equal(ledger.trial_balance.balanced, true);
  assert.equal(ledger.trial_balance.total_debit_cents, ledger.trial_balance.total_credit_cents);
  assert.ok(ledger.subscription_inflows.length > 0);
  assert.ok(ledger.payments_and_topups.length > 0);
  assert.ok(ledger.fees.length > 0);
  assert.ok(ledger.costs_by_provider.azure_measured_cents > 0);
  assert.ok(ledger.costs_by_provider.xai_measured_cents > 0);
  assert.ok(ledger.costs_by_provider.twilio_measured_cents > 0);
  assert.ok(Array.isArray(ledger.usage));
  assert.ok(ledger.rounding);
  assert.ok(ledger.free_level_status.length > 0);
  assert.ok(ledger.omni_tracking_units);
  assert.ok(ledger.reconciliation_exceptions.length > 0);
  const blob = JSON.stringify({ ledger, members });
  assert.equal(blob.includes('@example.test'), false);
  assert.equal(blob.includes('session_token'), false);
  for (const m of members.members) {
    assert.match(m.display_name, /Sample$/);
    assert.equal(m.sample, true);
  }
});

test('existing public pages and nav registry are preserved', () => {
  const pages = [
    'index.html',
    'traces.html',
    'items-sent.html',
    'books.html',
    'rules.html',
    'refused.html',
    'network.html',
  ];
  for (const page of pages) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    assert.match(html, /js\/site-chrome\.js/);
    assert.match(html, /Sign in|data-site-chrome/);
  }
  const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'site-registry.json'), 'utf8'));
  const labels = registry.chrome.nav.map((n) => n.label);
  assert.deepEqual(labels, ['Traces', 'Items sent', 'Books', 'Rules', 'Refused', 'Network', 'Join']);
  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  assert.equal(sitemap.includes('ledger.html'), false);
  assert.equal(sitemap.includes('my-usage.html'), false);
  const books = fs.readFileSync(path.join(ROOT, 'books.html'), 'utf8');
  assert.match(books, /profile\.html\?tab=usage/);
});

test('flag file defaults off', () => {
  const flag = fs.readFileSync(path.join(ROOT, 'js/membership-preview-flag.js'), 'utf8');
  assert.match(flag, /OMNI_MEMBERSHIP_PREVIEW = false/);
});

test('display-only kingdom sessions cannot prove steward access', () => {
  assert.equal(
    preview.displaySessionCannotOpenLedger({
      localStorage: {
        getItem(k) {
          if (k === 'omni_kingdom_session') {
            return JSON.stringify({ name: 'Tim Review', prov: 'google', exp_local: Date.now() + 10000 });
          }
          return null;
        },
      },
      sessionStorage: { getItem() { return null; } },
    }),
    true
  );
  assert.equal(
    preview.stewardCredentials({
      localStorage: {
        getItem(k) {
          if (k === 'omni_member_session_v1') return 'member-session-example';
          return null;
        },
      },
      sessionStorage: { getItem() { return null; } },
    }).present,
    true
  );
});

test('subscription amounts exclude OMNI memo lines', () => {
  const ledger = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/ledger.json'), 'utf8'));
  const monthly = ledger.subscription_inflows.find((e) => e.entry_id === 'je_000014');
  const annual = ledger.journal.find((e) => e.memo && /annual/i.test(e.memo) && e.kind === 'subscription_inflow')
    || ledger.journal.find((e) => (e.lines || []).some((l) => l.account === '2310' && l.credit_cents === 2200));
  assert.ok(monthly, 'monthly sample entry');
  assert.equal(monthly.debit_cents, 400);
  assert.equal(preview.financialLineTotals(monthly).debit_cents, 200);
  assert.equal(preview.financialLineTotals(monthly).credit_cents, 200);
  assert.equal(preview.money(preview.financialLineTotals(monthly).debit_cents), '$2.00');
  assert.ok(annual, 'annual sample entry');
  assert.equal(preview.financialLineTotals(annual).debit_cents, 2200);
  assert.equal(preview.money(preview.financialLineTotals(annual).debit_cents), '$22.00');
  const financial = preview.financialTrialTotals(ledger.trial_balance);
  assert.equal(financial.balanced, true);
  assert.ok(financial.debit_cents < ledger.trial_balance.total_debit_cents);
});

test('steward session in sessionStorage is ledger proof until it expires', () => {
  const now = Date.now();
  const sessionStorage = {
    data: {
      omni_steward_session: JSON.stringify({
        session_token: 'steward-session-example',
        expires_at: now + 60000,
      }),
    },
    getItem(k) {
      return Object.prototype.hasOwnProperty.call(this.data, k) ? this.data[k] : null;
    },
    removeItem(k) {
      delete this.data[k];
    },
  };
  const creds = preview.stewardCredentials({
    localStorage: { getItem() { return null; } },
    sessionStorage,
  });
  assert.equal(creds.present, true);
  assert.equal(creds.memberSession, 'steward-session-example');

  sessionStorage.data.omni_steward_session = JSON.stringify({
    session_token: 'steward-session-example',
    expires_at: now - 1,
  });
  assert.equal(
    preview.stewardCredentials({
      localStorage: { getItem() { return null; } },
      sessionStorage,
    }).present,
    false
  );
  assert.equal(sessionStorage.getItem('omni_steward_session'), null);

  assert.equal(
    preview.stewardCredentials({
      localStorage: {
        getItem(k) {
          if (k === 'omni_steward_session') {
            return JSON.stringify({
              session_token: 'steward-session-example',
              expires_at: now + 60000,
            });
          }
          return null;
        },
      },
      sessionStorage: { getItem() { return null; }, removeItem() {} },
    }).present,
    false
  );
});

test('member preview session can read usage and cannot open the ledger', () => {
  const sessionStorage = {
    data: {
      omni_member_preview_session: JSON.stringify({
        session_token: 'member-session-example',
        role: 'member',
        token_type: 'preview_member',
        expires_at: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
      }),
    },
    getItem(k) {
      return Object.prototype.hasOwnProperty.call(this.data, k) ? this.data[k] : null;
    },
    removeItem(k) {
      delete this.data[k];
    },
  };
  const env = {
    localStorage: { getItem() { return null; } },
    sessionStorage,
  };
  assert.equal(preview.usageCredentials(env).present, true);
  assert.equal(preview.usageCredentials(env).memberSession, 'member-session-example');
  assert.equal(preview.stewardCredentials(env).present, false);
  assert.equal(preview.memberSessionCannotOpenLedger(env), true);
  assert.equal(preview.displaySessionCannotOpenLedger(env), true);
});

test('usage cards show actual plan, prepaid balance, and plain status words', () => {
  const card = preview.usageCard({
    plan: 'mem_basic_monthly',
    plan_status: 'past_due',
    prepaid_credits: 42,
    member: {
      plan: 'existing',
      plan_status: 'existing',
      prepaid_credits: 0,
      prepaid_balance_usd: '0.00',
      existing_membership: { plan_tier: 'mem_basic', payg_credits: 42 },
    },
  });
  assert.equal(card.plan, 'Basic monthly');
  assert.equal(card.status, 'Past due');
  assert.equal(card.prepaid_credits, 42);
  assert.match(card.prepaid_label, /42 credits/);
  assert.match(card.prepaid_label, /Estimated credit value/);
  assert.equal(card.prepaid_label.includes('purchased'), false);
  assert.equal(preview.plainPlan('payg'), 'Pay as you go');
  assert.equal(preview.plainStatus('free_ended'), 'Free period ended');
  assert.equal(preview.plainStatus('canceled'), 'Canceled');
});

test('ledger page source fails closed without steward credentials', () => {
  const js = fs.readFileSync(path.join(ROOT, 'js/membership-preview.js'), 'utf8');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.match(js, /\/api\/membership-preview\/admin\/ledger/);
  assert.match(js, /Display-only sessions and ordinary members cannot open the ledger/);
  assert.match(js, /X-OMNI-Google-ID-Token/);
  assert.match(js, /Authorization = 'Bearer '/);
  assert.match(js, /omni_steward_session/);
  assert.match(js, /omni_member_preview_session/);
  assert.match(js, /existing verification flow/);
  assert.equal(js.includes('returns only a display name'), false);
  assert.equal(readme.includes('returns only a display name'), false);
  assert.equal(js.includes('if (!readSession())'), false);
  const authJs = fs.readFileSync(path.join(ROOT, 'js/omni-kingdom-auth.js'), 'utf8');
  assert.match(authJs, /\/api\/kingdom\/handoff\/steward-session/);
  assert.match(authJs, /\/api\/kingdom\/handoff\/member-session/);
  assert.match(authJs, /sessionStorage/);
  assert.equal(authJs.includes('localStorage.setItem(STEWARD_SESSION_KEY'), false);
  assert.equal(authJs.includes('localStorage.setItem(MEMBER_SESSION_KEY'), false);
});
