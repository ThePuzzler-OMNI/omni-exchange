/**
 * Membership status bar model and preview safety.
 * Run: node --test test/membership-status-bar.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bar = require('../js/membership-status-bar.js');

const ROOT = path.join(__dirname, '..');
const usage = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/usage.json'), 'utf8'));

test('free sample member shows allowance, credits, and estimated usage from the fixture', () => {
  const model = bar.statusBarModel(usage.prev_ada, { member: usage.prev_ada.member }, {
    sample: true,
    now: Date.parse('2026-12-28T06:24:44Z'),
  });
  assert.equal(model.sample, true);
  assert.equal(model.membership.title, 'Free ended');
  assert.equal(model.membership.subtitle, 'Period ended');
  assert.match(model.membership.freeEnds, /Jan/);
  assert.match(model.membership.freeEnds, /E[SD]T/);
  assert.equal(model.allowance.value, '$0.00');
  assert.equal(model.allowance.subtitle, 'Free allowance ended');
  assert.equal(model.credits.value, '0');
  assert.equal(model.usage.value, '$0.82');
  assert.match(model.membership.chargeNote, /No automatic charge/);
  assert.equal(model.membership.stripeTrial, false);
});

test('paid sample member shows plan and renewal, not a new free enrollment', () => {
  const model = bar.statusBarModel(usage.prev_ben, { member: usage.prev_ben.member }, { sample: true });
  assert.equal(model.membership.title, 'Basic monthly');
  assert.match(model.membership.subtitle, /Renews /);
  assert.equal(model.credits.value, '49');
  assert.equal(model.membership.temporaryFree, false);
  assert.equal(model.membership.existingMember, false);
});

test('live overlay member data is not labeled as a fictional sample', () => {
  const model = bar.statusBarModel(
    {
      sample: true,
      plan: 'mem_basic',
      prepaid_credits: 42,
      member: { live_overlay: true, sample: true, plan: 'mem_basic', prepaid_credits: 42 },
      this_period: { equivalent_cost_usd: '0.06' },
    },
    { sample: true, member: { live_overlay: true } },
    { sample: true }
  );
  assert.equal(model.sample, false);
  assert.equal(model.membership.existingMember, true);
});

test('existing members are not described as newly enrolled in the temporary free level', () => {
  const model = bar.statusBarModel(
    {
      plan: 'mem_basic',
      plan_status: 'active',
      prepaid_credits: 42,
      member: {
        live_overlay: true,
        plan: 'mem_basic',
        plan_status: 'active',
        prepaid_credits: 42,
        existing_membership: { plan_tier: 'mem_basic', payg_credits: 42 },
      },
      this_period: { equivalent_cost_usd: '0.06', ai_usage_count: 4, sms_segments: 2 },
    },
    {},
    {}
  );
  assert.equal(model.membership.existingMember, true);
  assert.equal(model.membership.temporaryFree, false);
  assert.equal(model.membership.title, 'Basic');
  assert.match(model.membership.chargeNote, /existing membership/);
  assert.equal(model.credits.value, '42');
  assert.equal(model.usage.value, '$0.06');
  assert.equal(model.usage.subtitle, 'Last 7 days');
  assert.match(model.credits.note, /Estimated credit value/);
});

test('stripe trial says it charges afterward', () => {
  const model = bar.statusBarModel(
    {
      plan: 'mem_basic_monthly',
      plan_status: 'trialing',
      renewal_at: '2027-01-26T06:24:44Z',
      prepaid_credits: 50,
      member: { plan: 'mem_basic_monthly', plan_status: 'trialing', renewal_at: '2027-01-26T06:24:44Z' },
      this_period: { equivalent_cost_cents: 6 },
    },
    {},
    {}
  );
  assert.equal(model.membership.stripeTrial, true);
  assert.match(model.membership.chargeNote, /charges when it ends/);
  assert.equal(model.membership.chargeNote.includes('No automatic charge'), false);
});

test('missing values stay unavailable and are not shown as zero', () => {
  const model = bar.statusBarModel({ member: {}, this_period: {} }, {}, {});
  assert.equal(model.membership.title, 'Unavailable');
  assert.equal(model.allowance.value, 'Unavailable');
  assert.equal(model.credits.value, 'Unavailable');
  assert.equal(model.usage.value, 'Unavailable');
});

test('a server-rejected steward session hides the ledger icon without clearing the member session', () => {
  assert.deepEqual(bar.stewardAccessFromStatus(200), { show: true, clear: false });
  assert.deepEqual(bar.stewardAccessFromStatus(401), { show: false, clear: true });
  assert.deepEqual(bar.stewardAccessFromStatus(403), { show: false, clear: true });
  assert.deepEqual(bar.stewardAccessFromStatus(0), { show: false, clear: false });
  const js = fs.readFileSync(path.join(ROOT, 'js/membership-status-bar.js'), 'utf8');
  assert.match(js, /\/api\/membership-preview\/admin\/ledger/);
  assert.match(js, /clearStaleStewardSession/);
  assert.match(js, /clearStewardSession/);
  assert.match(js, /if \(decision\.clear\) clearStaleStewardSession\(\)/);
  assert.equal(js.includes('clearStaleStewardSession();\n        clearMemberPreviewSession'), false);
  const ledger = fs.readFileSync(path.join(ROOT, 'js/membership-preview.js'), 'utf8');
  assert.match(ledger, /clearStewardSession\(window\.sessionStorage\)/);
});

test('status bar stays behind the preview flag and does not trust display-only sessions', () => {
  const js = fs.readFileSync(path.join(ROOT, 'js/membership-status-bar.js'), 'utf8');
  const chrome = fs.readFileSync(path.join(ROOT, 'js/site-chrome.js'), 'utf8');
  assert.match(chrome, /membership-status-bar\.js/);
  assert.match(js, /flagEnabled/);
  assert.match(js, /usageCredentials/);
  assert.match(js, /stewardCredentials/);
  assert.match(js, /ledger\.html/);
  assert.match(js, /oms-sample">Sample/);
  assert.match(js, /omni-preview-sessions-ready/);
  assert.match(js, /__omniHandoffPending/);
  assert.equal(js.includes('Fictional sample data'), false);
  const authJs = fs.readFileSync(path.join(ROOT, 'js/omni-kingdom-auth.js'), 'utf8');
  assert.match(authJs, /handoff\/member-session/);
  assert.match(authJs, /Content-Type': 'text\/plain'/);
  assert.equal(authJs.includes("Content-Type': 'application/json'"), false);
  assert.equal(js.includes('member_id='), false);
  assert.equal(/session_token/.test(js), false);
  const pages = ['index.html', 'traces.html', 'books.html', 'network.html'];
  for (const page of pages) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    assert.match(html, /js\/site-chrome\.js/);
    assert.equal(html.includes('oms-bar'), false);
  }
});
