/**
 * OMNI Exchange membership preview (flagged).
 * Default: off. When off, existing pages stay unchanged and preview pages show not found.
 * Never embeds admin secrets or sample session tokens.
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
  var LOCAL_LEDGER_URL = '/local-preview/ledger.json';
  var LOCAL_USAGE_URL = '/local-preview/usage.json';
  var LOCAL_MEMBERS_URL = '/local-preview/members.json';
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

  function flagEnabled(env) {
    env = env || {};
    var win = env.window || (typeof window !== 'undefined' ? window : null);
    var loc = env.location || (win && win.location) || {};
    if (!isLocalHost(loc.hostname)) return false;
    if (win && Object.prototype.hasOwnProperty.call(win, 'OMNI_MEMBERSHIP_PREVIEW')) {
      return truthy(win.OMNI_MEMBERSHIP_PREVIEW);
    }
    return false;
  }

  function readSession(storage) {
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

  function safeStorage() {
    try {
      return window.localStorage;
    } catch (e) {
      return null;
    }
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
      '.omp-table{width:100%;min-width:40rem;border-collapse:collapse;font-size:.85rem;}' +
      '.omp-table th,.omp-table td{padding:.55rem .45rem;border-bottom:1px solid rgba(255,255,255,.06);text-align:left;vertical-align:top;}' +
      '.omp-table th{color:#c4a35a;font-weight:600;font-size:.72rem;letter-spacing:.04em;text-transform:uppercase;}' +
      '.omp-muted{color:#8b9aab;}' +
      '.omp-grid{display:grid;gap:.75rem;}' +
      '@media (min-width:768px){.omp-grid.cols-3{grid-template-columns:repeat(3,minmax(0,1fr));}.omp-grid.cols-2{grid-template-columns:repeat(2,minmax(0,1fr));}}' +
      '.omp-stat{border:1px solid rgba(196,163,90,.12);border-radius:1rem;padding:1rem;background:rgba(14,20,26,.85);}' +
      '.omp-stat .n{font-family:"Cormorant Garamond",Georgia,serif;font-size:1.6rem;color:#e8e4d9;}' +
      '.omp-hidden{display:none !important;}' +
      'a[data-omni-preview-link]{color:rgba(139,154,171,.85);text-decoration:none;}' +
      'a[data-omni-preview-link]:hover{color:#e8e4d9;}';
    doc.head.appendChild(s);
  }

  function injectNav(doc) {
    if (!doc || !flagEnabled()) return;
    ensurePreviewCss(doc);
    var session = readSession();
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
      var auth = host.querySelector('[data-omni-kingdom-auth]');
      if (auth) {
        host.insertBefore(usage, auth);
        host.insertBefore(ledger, auth);
      } else {
        host.appendChild(usage);
        host.appendChild(ledger);
      }
      if (!session) {
        ledger.setAttribute('title', 'Steward ledger — sign in with the existing steward login');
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

  function gateHtml(kind) {
    var title = kind === 'ledger' ? 'Steward ledger' : 'My usage';
    var extra =
      kind === 'ledger'
        ? '<p class="mt-4 text-sm text-mist/80">The steward ledger stays behind the existing steward sign-in on One Mission. Member Sign in on this site is not steward access.</p>' +
          '<p class="mt-4"><a class="gloss" href="' +
          esc(HUB_STEWARD_LOGIN) +
          '">Open existing steward sign-in</a></p>'
        : '<p class="mt-4 text-sm text-mist/80">Members see only their own shared membership and usage view on the hub Profile.</p>';
    return (
      '<div class="panel rounded-2xl p-7">' +
      '<p class="omp-kicker mb-3">Private preview</p>' +
      '<h2 class="font-display text-2xl text-parchment font-semibold">' +
      esc(title) +
      '</h2>' +
      '<p class="mt-3 text-mist leading-relaxed">Sign in with the existing One Mission sign-in to continue. This preview uses fictional sample data only.</p>' +
      extra +
      '<p class="mt-5"><a class="gloss" data-omni-preview-signin href="' +
      esc(signInHref()) +
      '">Sign in</a></p>' +
      '</div>'
    );
  }

  function fetchJson(url) {
    return fetch(url, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } }).then(
      function (res) {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      }
    );
  }

  function entryRows(entries) {
    if (!entries || !entries.length) return '<p class="omp-muted">No sample rows in this view.</p>';
    return (
      '<div class="omp-table-wrap"><table class="omp-table"><thead><tr><th>Entry</th><th>When</th><th>Member</th><th>Memo</th><th>Debit</th><th>Credit</th></tr></thead><tbody>' +
      entries
        .map(function (e) {
          return (
            '<tr><td>' +
            esc(e.entry_id) +
            '</td><td>' +
            esc(e.at) +
            '</td><td>' +
            esc(e.member_id || '—') +
            '</td><td>' +
            esc(e.memo) +
            '</td><td>' +
            esc(money(e.debit_cents)) +
            '</td><td>' +
            esc(money(e.credit_cents)) +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table></div>'
    );
  }

  function renderLedger(host, data) {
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
          '<div class="omp-table-wrap"><table class="omp-table"><thead><tr><th>Member</th><th>Kind</th><th>Provider</th><th>Measured</th><th>Rounding</th><th>Equivalent</th><th>Funding</th></tr></thead><tbody>' +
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
          '<div class="omp-table-wrap"><table class="omp-table"><thead><tr><th>Member</th><th>Plan</th><th>Status</th><th>Free ends</th><th>Allowance left</th><th>Metered</th></tr></thead><tbody>' +
          (data.free_level_status || [])
            .map(function (m) {
              return (
                '<tr><td>' +
                esc(m.display_name || m.member_id) +
                '</td><td>' +
                esc(m.plan) +
                '</td><td>' +
                esc(m.plan_status) +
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
            : '<div class="omp-table-wrap"><table class="omp-table"><thead><tr><th>Kind</th><th>Member</th><th>Detail</th></tr></thead><tbody>' +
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
          '<p class="mb-4">Balanced: <strong>' +
          esc(tb.balanced ? 'yes' : 'no') +
          '</strong> · debit ' +
          esc(money(tb.total_debit_cents)) +
          ' · credit ' +
          esc(money(tb.total_credit_cents)) +
          '</p>' +
          '<div class="omp-table-wrap"><table class="omp-table"><thead><tr><th>Account</th><th>Name</th><th>Debit</th><th>Credit</th><th>Net</th></tr></thead><tbody>' +
          (tb.accounts || [])
            .map(function (a) {
              return (
                '<tr><td>' +
                esc(a.account) +
                '</td><td>' +
                esc(a.name) +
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
      '<div class="omp-banner"><strong>FICTIONAL SAMPLE DATA</strong> — private steward ledger preview. Not live money, not Stripe, not production members. OMNI is a tracking label only.</div>' +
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

  function renderUsage(host, payload, members) {
    var memberId = payload.member && payload.member.member_id;
    var period = payload.this_period || {};
    var member = payload.member || {};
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
    host.innerHTML =
      '<div class="omp-banner"><strong>FICTIONAL SAMPLE DATA</strong> — local member review only. A member sees only their own usage. Shared live view: <a class="gloss" href="' +
      esc(HUB_USAGE_URL) +
      '">hub Profile · My usage</a>.</div>' +
      '<div class="panel rounded-2xl p-6 mb-5">' +
      '<label class="omp-muted" for="omp-sample-member">Local sample member</label>' +
      '<select id="omp-sample-member" class="mt-2" style="display:block;width:100%;max-width:24rem;min-height:44px;background:#0a0f14;color:#e8e4d9;border:1px solid rgba(196,163,90,.3);border-radius:.6rem;padding:.4rem .6rem;">' +
      options +
      '</select>' +
      '<p class="mt-3 text-sm omp-muted">Sample picker is local review only. It is not a live member switcher and does not use session tokens.</p>' +
      '</div>' +
      '<div class="omp-grid cols-2">' +
      '<div class="omp-stat"><div class="omp-muted">This period · AI usage</div><div class="n">' +
      esc(period.ai_usage_count) +
      '</div></div>' +
      '<div class="omp-stat"><div class="omp-muted">This period · SMS segments</div><div class="n">' +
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
      esc(member.plan || payload.plan || '—') +
      '</strong> · ' +
      esc(member.plan_status || payload.plan_status || '—') +
      '</p>' +
      '<p class="mt-2">Allowance left: ' +
      esc(member.allowance_left_usd ? '$' + member.allowance_left_usd : money(payload.allowance_left_cents)) +
      '</p>' +
      '<p class="mt-2">Prepaid balance: ' +
      esc(member.prepaid_credits != null ? member.prepaid_credits : payload.prepaid_credits) +
      ' credits</p>' +
      '<p class="mt-2">Renewal date: ' +
      esc(member.renewal_at || payload.renewal_at || '—') +
      '</p>' +
      '<p class="mt-2">Free-period end: ' +
      esc(member.free_ends_at || payload.free_period_end || '—') +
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

  function mountLedger(host) {
    if (!host) return;
    ensurePreviewCss(document);
    if (!flagEnabled()) {
      showNotFound(host);
      return;
    }
    if (!readSession()) {
      host.innerHTML = gateHtml('ledger');
      return;
    }
    host.innerHTML = '<p class="omp-muted">Loading fictional sample ledger…</p>';
    fetchJson(LOCAL_LEDGER_URL)
      .then(function (data) {
        renderLedger(host, data || {});
      })
      .catch(function () {
        host.innerHTML =
          '<div class="omp-banner"><strong>FICTIONAL SAMPLE DATA</strong> could not be loaded. Start the local review server. This page never calls the live backend and never sends preview writes.</div>';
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
    if (!readSession()) {
      host.innerHTML =
        gateHtml('usage') +
        '<p class="mt-5"><a class="gloss" href="' +
        esc(HUB_USAGE_URL) +
        '">Open shared hub My usage</a></p>';
      return;
    }
    host.innerHTML = '<p class="omp-muted">Loading fictional sample usage…</p>';
    Promise.all([fetchJson(LOCAL_USAGE_URL), fetchJson(LOCAL_MEMBERS_URL)])
      .then(function (pair) {
        var usage = pair[0] || {};
        var members = (pair[1] && pair[1].members) || [];
        var id = selectedSampleMember();
        var payload = usage[id] || usage.prev_ben;
        if (!payload) throw new Error('missing sample');
        renderUsage(host, payload, members);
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

  function boot() {
    if (boot.started) {
      if (flagEnabled()) injectNav(document);
      return;
    }
    boot.started = true;
    if (!flagEnabled()) {
      if (document.getElementById('membership-ledger') || document.getElementById('membership-usage')) {
        showNotFoundPage();
      }
      return;
    }
    ensurePreviewCss(document);
    showPreviewChrome(document);
    injectNav(document);
    bootPage();
    document.addEventListener('omni-chrome-ready', function () {
      injectNav(document);
      bootPage();
    });
    setTimeout(function () {
      injectNav(document);
      bootPage();
    }, 400);
  }

  return {
    FLAG_NAME: FLAG_NAME,
    HUB_USAGE_URL: HUB_USAGE_URL,
    HUB_STEWARD_LOGIN: HUB_STEWARD_LOGIN,
    flagEnabled: flagEnabled,
    isLocalHost: isLocalHost,
    injectNav: injectNav,
    mountLedger: mountLedger,
    mountUsage: mountUsage,
    boot: boot,
    money: money,
  };
});
