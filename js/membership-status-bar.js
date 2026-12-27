/**
 * OMNI Exchange membership status bar (private preview).
 * Off unless the membership preview is enabled. Signed-out visitors keep the
 * existing sign-in experience. Display-only kingdom sessions are not proof.
 * Fictional sample values appear only during localhost sample review.
 */
(function (factory) {
  var api = factory();
  if (typeof window !== 'undefined' && window.document) {
    window.OmniMembershipStatusBar = api;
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

  var HUB_USAGE_URL = 'https://onemissionnetworkandinstitute.org/profile.html#my-usage';
  var LIVE_API = 'https://onemission-omni-chat.azurewebsites.net';
  var LOCAL_REVIEW_KEY = 'omni_local_sample_review';
  var SAMPLE_MEMBER_KEY = 'omni_preview_sample_member';
  var UNAVAILABLE = 'Unavailable';

  function previewApi() {
    return typeof window !== 'undefined' ? window.OmniMembershipPreview : null;
  }

  function isLocalHost(hostname) {
    var h = String(hostname || '').toLowerCase();
    return h === 'localhost' || h === '127.0.0.1';
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function moneyFromCents(cents) {
    if (cents == null || cents === '') return null;
    var n = Number(cents);
    if (!isFinite(n)) return null;
    return '$' + (n / 100).toFixed(2);
  }

  function moneyUsd(value) {
    if (value == null || value === '') return null;
    var s = String(value).trim();
    if (!s) return null;
    if (s.charAt(0) === '$') return s;
    var n = Number(s);
    if (!isFinite(n)) return null;
    return '$' + n.toFixed(2);
  }

  function formatWhen(value) {
    if (!value) return null;
    var d = new Date(value);
    if (isNaN(d.getTime())) return null;
    try {
      return d.toLocaleString('en-US', {
        timeZone: 'America/New_York',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
      });
    } catch (e) {
      return d.toISOString();
    }
  }

  function daysLeft(value, now) {
    if (!value) return null;
    var end = Date.parse(value);
    if (!isFinite(end)) return null;
    var ms = end - (typeof now === 'number' ? now : Date.now());
    if (ms <= 0) return 0;
    return Math.ceil(ms / 86400000);
  }

  function plainPlan(code) {
    var api = previewApi();
    if (api && api.plainPlan) return api.plainPlan(code);
    var key = String(code || '').trim().toLowerCase();
    var labels = {
      mem_basic_monthly: 'Basic monthly',
      mem_basic_annual: 'Basic annual',
      mem_basic: 'Basic',
      payg: 'Pay as you go',
      free_temp: 'Temporary free level',
      free: 'Free',
      none: 'No plan',
    };
    return labels[key] || (key ? String(code).replace(/_/g, ' ') : UNAVAILABLE);
  }

  function pick(obj, keys) {
    if (!obj) return undefined;
    for (var i = 0; i < keys.length; i++) {
      if (obj[keys[i]] != null && obj[keys[i]] !== '') return obj[keys[i]];
    }
    return undefined;
  }

  function statusBarModel(usage, me, opts) {
    opts = opts || {};
    usage = usage || {};
    me = me || {};
    var member = usage.member || me.member || {};
    var existing = member.existing_membership || usage.existing_membership || me.existing_membership || {};
    var settings = usage.settings || me.settings || {};
    var period = usage.this_period || {};
    var plan = pick(usage, ['plan']) || pick(member, ['plan']) || pick(me, ['plan']) || existing.plan_tier;
    var status = pick(usage, ['plan_status']) || pick(member, ['plan_status']) || existing.stripe_subscription_status;
    var liveOverlay = !!(member.live_overlay || usage.live_overlay || me.live_overlay);
    var sampleView = opts.sample === true && !liveOverlay;
    var temporaryFree = String(plan || '') === 'free_temp' && !liveOverlay;
    var stripeTrial =
      String(status || '').toLowerCase() === 'trialing' ||
      String(existing.stripe_subscription_status || '').toLowerCase() === 'trialing';
    var freeEnd = pick(member, ['free_ends_at']) || pick(usage, ['free_period_end']) || pick(me, ['free_period_end']);
    var renewal = pick(member, ['renewal_at']) || pick(usage, ['renewal_at']) || pick(me, ['renewal_at']);
    var allowanceCents = pick(usage, ['allowance_left_cents']);
    if (allowanceCents == null) allowanceCents = pick(member, ['allowance_left_cents', 'free_allowance_remaining_cents']);
    var allowanceTotal = pick(member, ['free_allowance_cents']);
    if (allowanceTotal == null) allowanceTotal = pick(settings, ['free_allowance_cents']);
    var credits = pick(usage, ['prepaid_credits']);
    if (credits == null) credits = pick(member, ['prepaid_credits']);
    if (credits == null && existing.payg_credits != null) credits = existing.payg_credits;
    var usedUsd = moneyUsd(period.equivalent_cost_usd);
    if (!usedUsd && period.equivalent_cost_cents != null) usedUsd = moneyFromCents(period.equivalent_cost_cents);

    var membershipTitle = UNAVAILABLE;
    var membershipSub = UNAVAILABLE;
    var chargeNote = '';
    if (temporaryFree && String(status) === 'free_active') {
      var left = daysLeft(freeEnd, opts.now);
      membershipTitle = 'Free';
      membershipSub = left == null ? UNAVAILABLE : left + (left === 1 ? ' day left' : ' days left');
      chargeNote = 'No automatic charge when your free period ends.';
    } else if (temporaryFree && String(status) === 'free_ended') {
      membershipTitle = 'Free ended';
      membershipSub = 'Period ended';
      chargeNote = 'No automatic charge. Your account and data stay.';
    } else if (stripeTrial) {
      membershipTitle = plainPlan(plan);
      membershipSub = formatWhen(renewal || freeEnd) ? 'Trial ends ' + formatWhen(renewal || freeEnd) : 'Stripe trial';
      chargeNote = 'This Stripe trial charges when it ends.';
    } else if (plan) {
      membershipTitle = liveOverlay ? plainPlan(plan) : plainPlan(plan);
      if (liveOverlay && (!plan || plan === 'free')) membershipTitle = plainPlan(existing.plan_tier || plan);
      membershipSub = renewal ? 'Renews ' + formatWhen(renewal) : liveOverlay ? 'Existing membership' : plainStatusSafe(status);
      if (liveOverlay) chargeNote = 'This is your existing membership. The temporary free level was not started.';
    }

    var freeEnded = temporaryFree && String(status) === 'free_ended';
    var allowanceValue = freeEnded ? '$0.00' : allowanceCents == null ? UNAVAILABLE : moneyFromCents(allowanceCents);
    var allowanceSub = freeEnded ? 'Free allowance ended' : temporaryFree ? 'Free allowance left' : 'Free allowance';
    var meter = null;
    if (freeEnded) meter = 0;
    else if (allowanceCents != null && allowanceTotal != null && Number(allowanceTotal) > 0) {
      meter = Math.max(0, Math.min(1, Number(allowanceCents) / Number(allowanceTotal)));
    }
    var creditNote =
      pick(member, ['prepaid_balance_label']) ||
      pick(usage, ['prepaid_balance_label']) ||
      pick(me, ['prepaid_balance_label']) ||
      'Estimated credit value, which may include free credits.';

    return {
      sample: sampleView,
      membership: {
        title: membershipTitle,
        subtitle: membershipSub,
        plan: plan ? plainPlan(plan) : UNAVAILABLE,
        status: status ? plainStatusSafe(status) : UNAVAILABLE,
        freeEnds: formatWhen(freeEnd),
        renewal: formatWhen(renewal),
        chargeNote: chargeNote,
        temporaryFree: temporaryFree,
        stripeTrial: stripeTrial,
        existingMember: liveOverlay,
      },
      allowance: {
        value: allowanceValue || UNAVAILABLE,
        subtitle: allowanceSub,
        total: allowanceTotal == null ? null : moneyFromCents(allowanceTotal),
        meter: meter,
        aiUses: period.ai_usage_count == null ? null : period.ai_usage_count,
        smsSegments: period.sms_segments == null ? null : period.sms_segments,
      },
      credits: {
        value: credits == null ? UNAVAILABLE : String(credits),
        subtitle: 'Credits',
        note: creditNote,
      },
      usage: {
        value: usedUsd || UNAVAILABLE,
        subtitle: liveOverlay ? 'Last 7 days' : 'Used this period',
        periodLabel: liveOverlay ? 'the last 7 days' : 'this period',
        estimated: true,
      },
    };
  }

  function plainStatusSafe(code) {
    var api = previewApi();
    if (api && api.plainStatus) return api.plainStatus(code);
    return String(code || '').replace(/_/g, ' ') || UNAVAILABLE;
  }

  function localSampleOn() {
    try {
      return isLocalHost(window.location.hostname) && sessionStorage.getItem(LOCAL_REVIEW_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function selectedSampleMember() {
    try {
      return sessionStorage.getItem(SAMPLE_MEMBER_KEY) || 'prev_ada';
    } catch (e) {
      return 'prev_ada';
    }
  }

  function displaySession() {
    try {
      if (window.OmniKingdomAuth && window.OmniKingdomAuth.readSession) {
        return window.OmniKingdomAuth.readSession(window.localStorage);
      }
    } catch (e) {}
    return null;
  }

  function usageCredentials() {
    var api = previewApi();
    if (api && api.usageCredentials) return api.usageCredentials();
    return { present: false };
  }

  function stewardPresent() {
    var api = previewApi();
    if (api && api.stewardCredentials) return api.stewardCredentials().present === true;
    return false;
  }

  function stewardAccessFromStatus(status) {
    if (status === 200) return { show: true, clear: false };
    if (status === 401 || status === 403) return { show: false, clear: true };
    return { show: false, clear: false };
  }

  function clearStaleStewardSession() {
    try {
      if (window.OmniKingdomAuth && window.OmniKingdomAuth.clearStewardSession) {
        window.OmniKingdomAuth.clearStewardSession(window.sessionStorage);
        return;
      }
    } catch (e) {}
    try {
      window.sessionStorage.removeItem('omni_steward_session');
    } catch (e2) {}
  }

  function stewardAuthHeaders() {
    var headers = { Accept: 'application/json' };
    var api = previewApi();
    var creds = api && api.stewardCredentials ? api.stewardCredentials() : { present: false };
    if (creds.memberSession) {
      headers.Authorization = 'Bearer ' + creds.memberSession;
      headers['X-OMNI-Member-Session'] = creds.memberSession;
    }
    if (creds.googleIdToken) headers['X-OMNI-Google-ID-Token'] = creds.googleIdToken;
    return headers;
  }

  function confirmSteward(sample) {
    if (!stewardPresent()) return Promise.resolve(false);
    if (sample) return Promise.resolve(true);
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (ctrl) {
        try {
          ctrl.abort();
        } catch (e) {}
      }
    }, 4000);
    return fetch(LIVE_API + '/api/membership-preview/admin/ledger', {
      credentials: 'omit',
      cache: 'no-store',
      headers: stewardAuthHeaders(),
      signal: ctrl ? ctrl.signal : undefined,
    }).then(
      function (res) {
        clearTimeout(timer);
        var decision = stewardAccessFromStatus(res.status);
        if (decision.clear) clearStaleStewardSession();
        return decision.show;
      },
      function () {
        clearTimeout(timer);
        return false;
      }
    );
  }

  function authHeaders(sample) {
    var headers = { Accept: 'application/json' };
    if (sample) {
      headers['X-OMNI-Local-Sample-Review'] = '1';
      return headers;
    }
    var creds = usageCredentials();
    if (creds.memberSession) {
      headers.Authorization = 'Bearer ' + creds.memberSession;
      headers['X-OMNI-Member-Session'] = creds.memberSession;
    }
    if (creds.googleIdToken) headers['X-OMNI-Google-ID-Token'] = creds.googleIdToken;
    return headers;
  }

  function fetchJson(url, sample) {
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
      headers: authHeaders(sample),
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

  function ensureCss(doc) {
    if (!doc || doc.getElementById('omni-status-bar-css')) return;
    var s = doc.createElement('style');
    s.id = 'omni-status-bar-css';
    s.textContent =
      '.oms-desktop{display:none;}' +
      '.oms-mobile{display:none;}' +
      '.oms-bar{box-sizing:border-box;display:flex;align-items:stretch;justify-content:center;gap:.15rem;width:min(52rem,calc(100% - 1.5rem));margin:.65rem auto 0;padding:.35rem .45rem;border:1px solid rgba(139,154,171,.28);border-radius:999px;background:rgba(14,20,32,.94);color:#e8e4d9;}' +
      '.oms-item{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:.4rem;min-height:44px;padding:.25rem .45rem;border:0;border-radius:999px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;}' +
      '.oms-item:hover,.oms-item[aria-expanded="true"]{background:rgba(255,255,255,.05);}' +
      '.oms-item:focus-visible{outline:2px solid #c4a35a;outline-offset:2px;}' +
      '.oms-ico{flex:0 0 auto;width:1.15rem;height:1.15rem;}' +
      '.oms-copy{min-width:0;display:flex;flex-direction:column;line-height:1.15;}' +
      '.oms-main{font-size:.82rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.oms-sub{font-size:.68rem;color:#8b9aab;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.oms-meter{display:block;width:100%;height:3px;margin-top:.15rem;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden;}' +
      '.oms-meter>span{display:block;height:100%;background:#3dcf8e;}' +
      '.oms-ledger{flex:0 0 auto;}' +
      '.oms-sample{margin:.35rem auto 0;max-width:52rem;padding:.15rem 1rem;color:#c4a35a;font-size:.72rem;text-align:center;background:transparent;}' +
      '.oms-panel{position:absolute;z-index:45;width:min(22rem,calc(100vw - 1.5rem));padding:1rem 1rem .9rem;border:1px solid rgba(139,154,171,.28);border-radius:1rem;background:#121a24;color:#e8e4d9;box-shadow:0 16px 40px rgba(0,0,0,.35);}' +
      '.oms-panel h2{margin:0 1.5rem .55rem 0;font-size:1.05rem;}' +
      '.oms-panel .oms-big{margin:0;color:#3dcf8e;font-size:1.7rem;font-weight:700;}' +
      '.oms-panel p{margin:.45rem 0;color:#c5ced6;font-size:.88rem;line-height:1.45;}' +
      '.oms-row{display:flex;justify-content:space-between;gap:.75rem;padding:.4rem 0;border-top:1px solid rgba(255,255,255,.06);font-size:.86rem;}' +
      '.oms-close{position:absolute;top:.55rem;right:.55rem;width:2rem;height:2rem;border:0;border-radius:999px;background:transparent;color:#e8e4d9;font-size:1.2rem;cursor:pointer;}' +
      '.oms-history{display:inline-flex;align-items:center;justify-content:center;width:100%;min-height:44px;margin-top:.7rem;border-radius:.7rem;background:rgba(255,255,255,.06);color:#e8e4d9;text-decoration:none;}' +
      '.oms-refresh{margin:.65rem auto 0;max-width:40rem;padding:.7rem .9rem;border:1px solid rgba(196,163,90,.35);border-radius:.8rem;color:#e8e4d9;font-size:.86rem;}' +
      '.oms-refresh a{color:#c4a35a;}' +
      '@media (min-width:768px){.oms-desktop{display:block;position:relative;}.oms-mobile{display:none !important;}}' +
      '@media (max-width:767px){' +
      '.oms-desktop{display:none !important;}' +
      '.oms-mobile{display:block;position:fixed;left:0;right:0;bottom:0;z-index:46;padding:.4rem .55rem calc(.5rem + env(safe-area-inset-bottom,0px));background:#0a0f14;border-top:1px solid rgba(255,255,255,.06);}' +
      '.oms-mobile .oms-bar{width:100%;margin:0;border-radius:1.1rem;padding:.4rem .3rem;}' +
      '.oms-mobile .oms-item,.oms-mobile .oms-ledger{flex:1 1 0;min-width:0;overflow:hidden;flex-direction:column;justify-content:center;gap:.18rem;min-height:48px;padding:.35rem .12rem;text-align:center;}' +
      '.oms-mobile .oms-copy{align-items:center;gap:.08rem;width:100%;overflow:hidden;}' +
      '.oms-mobile .oms-main{font-size:.74rem;max-width:100%;}' +
      '.oms-mobile .oms-sub{max-width:100%;font-size:.6rem;line-height:1.2;}' +
      'body.oms-mobile-pad{padding-bottom:calc(8.1rem + env(safe-area-inset-bottom,0px));}' +
      '.oms-mobile .oms-sample{margin:0 0 .3rem;padding:.1rem 0;background:#0a0f14;}' +
      '.oms-mobile .oms-panel{position:fixed;left:.7rem;right:.7rem;bottom:calc(7.3rem + env(safe-area-inset-bottom,0px));width:auto;}' +
      '}';
    doc.head.appendChild(s);
  }

  function icon(kind) {
    if (kind === 'membership') {
      return '<svg class="oms-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="#b7a6ff" stroke-width="1.8" d="M12 3l7 3v5c0 5-3.2 8.2-7 10-3.8-1.8-7-5-7-10V6z"/></svg>';
    }
    if (kind === 'allowance') {
      return '<svg class="oms-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="15" height="8" rx="2" fill="none" stroke="#3dcf8e" stroke-width="1.8"/><rect x="18.5" y="10.5" width="2.2" height="3" rx=".6" fill="#3dcf8e"/><rect x="5" y="10" width="8" height="4" rx="1" fill="#3dcf8e"/></svg>';
    }
    if (kind === 'credits') {
      return '<svg class="oms-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="#e0b15a" stroke-width="1.8"/><path d="M12 7.5v9M9.5 9.5h4a1.8 1.8 0 010 3.6h-3a1.8 1.8 0 000 3.6h4.2" fill="none" stroke="#e0b15a" stroke-width="1.6"/></svg>';
    }
    if (kind === 'ledger') {
      return '<svg class="oms-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="#c4a35a" stroke-width="1.8" d="M6 4h9l3 3v13H6z"/><path d="M9 11h6M9 15h6" stroke="#c4a35a" stroke-width="1.6"/></svg>';
    }
    return '<svg class="oms-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18V11M10 18V7M15 18v-5M20 18V9" fill="none" stroke="#6cb6ff" stroke-width="1.8" stroke-linecap="round"/></svg>';
  }

  function itemButton(id, kind, main, sub, meter) {
    return (
      '<button type="button" class="oms-item" data-oms-open="' +
      esc(id) +
      '" aria-expanded="false" aria-controls="oms-panel">' +
      icon(kind) +
      '<span class="oms-copy"><span class="oms-main">' +
      esc(main) +
      '</span><span class="oms-sub">' +
      esc(sub) +
      '</span>' +
      (meter == null
        ? ''
        : '<span class="oms-meter" aria-hidden="true"><span style="width:' + Math.round(meter * 100) + '%"></span></span>') +
      '</span></button>'
    );
  }

  function compactSub(text) {
    var map = {
      'Period ended': 'Ended',
      'Free allowance ended': 'Ended',
      'Free allowance left': 'Left',
      'Free allowance': 'Left',
      'Used this period': 'Period',
      'Last 7 days': '7 days',
    };
    return map[text] || text;
  }

  function barHtml(model, steward, compact) {
    return (
      '<div class="oms-bar" role="toolbar" aria-label="Membership status">' +
      itemButton('membership', 'membership', model.membership.title, compact ? compactSub(model.membership.subtitle) : model.membership.subtitle) +
      itemButton('allowance', 'allowance', model.allowance.value, compact ? compactSub(model.allowance.subtitle) : model.allowance.subtitle, model.allowance.meter) +
      itemButton('credits', 'credits', model.credits.value, model.credits.subtitle) +
      itemButton('usage', 'usage', model.usage.value, compact ? compactSub(model.usage.subtitle) : model.usage.subtitle) +
      (steward
        ? '<a class="oms-item oms-ledger" href="ledger.html" data-oms-ledger="1" title="Steward ledger">' +
          icon('ledger') +
          '<span class="oms-copy"><span class="oms-main">Ledger</span><span class="oms-sub">Steward</span></span></a>'
        : '') +
      '</div>'
    );
  }

  function panelHtml(kind, model) {
    var title = 'Membership';
    var body = '';
    if (kind === 'membership') {
      body =
        '<p class="oms-big">' +
        esc(model.membership.title) +
        '</p>' +
        '<div class="oms-row"><span>Plan</span><strong>' +
        esc(model.membership.plan) +
        '</strong></div>' +
        '<div class="oms-row"><span>Status</span><strong>' +
        esc(model.membership.status) +
        '</strong></div>' +
        (model.membership.freeEnds
          ? '<div class="oms-row"><span>Free period ends</span><strong>' + esc(model.membership.freeEnds) + '</strong></div>'
          : '') +
        (model.membership.renewal
          ? '<div class="oms-row"><span>Renewal</span><strong>' + esc(model.membership.renewal) + '</strong></div>'
          : '') +
        (model.membership.chargeNote ? '<p>' + esc(model.membership.chargeNote) + '</p>' : '');
    } else if (kind === 'allowance') {
      title = 'Free allowance';
      body =
        '<p class="oms-big">' +
        esc(model.allowance.value === UNAVAILABLE ? UNAVAILABLE : model.allowance.value + ' left') +
        '</p>' +
        (model.allowance.total
          ? '<p>of your ' + esc(model.allowance.total) + (model.sample ? ' sample' : '') + ' free allowance</p>'
          : '') +
        (model.allowance.meter == null
          ? ''
          : '<span class="oms-meter" aria-hidden="true"><span style="width:' + Math.round(model.allowance.meter * 100) + '%"></span></span>') +
        (model.allowance.aiUses == null
          ? ''
          : '<div class="oms-row"><span>AI usage</span><strong>' + esc(model.allowance.aiUses) + ' uses</strong></div>') +
        (model.allowance.smsSegments == null
          ? ''
          : '<div class="oms-row"><span>Text messages</span><strong>' +
            esc(model.allowance.smsSegments) +
            ' segments</strong></div>') +
        (model.membership.freeEnds
          ? '<div class="oms-row"><span>Free period ends</span><strong>' + esc(model.membership.freeEnds) + '</strong></div>'
          : '') +
        (model.membership.chargeNote ? '<p>' + esc(model.membership.chargeNote) + '</p>' : '');
    } else if (kind === 'credits') {
      title = 'Credits';
      body =
        '<p class="oms-big">' +
        esc(model.credits.value) +
        '</p><p>' +
        esc(model.credits.note || 'Estimated credit value, which may include free credits.') +
        '</p>';
    } else {
      title = 'Usage';
      body =
        '<p class="oms-big">' +
        esc(model.usage.value) +
        '</p><p>Estimated cost for ' +
        esc(model.usage.periodLabel || 'this period') +
        '.</p>' +
        (model.allowance.aiUses == null
          ? ''
          : '<div class="oms-row"><span>AI usage</span><strong>' + esc(model.allowance.aiUses) + ' uses</strong></div>') +
        (model.allowance.smsSegments == null
          ? ''
          : '<div class="oms-row"><span>Text messages</span><strong>' +
            esc(model.allowance.smsSegments) +
            ' segments</strong></div>');
    }
    return (
      '<div class="oms-panel" id="oms-panel" role="dialog" aria-modal="true" aria-labelledby="oms-panel-title">' +
      '<button type="button" class="oms-close" data-oms-close aria-label="Close">×</button>' +
      '<h2 id="oms-panel-title">' +
      esc(title) +
      '</h2>' +
      body +
      (model.sample ? '<p>Sample</p>' : '') +
      '<a class="oms-history" href="my-usage.html">View usage history</a>' +
      '</div>'
    );
  }

  var openKind = null;
  var currentModel = null;
  var stewardIcon = false;

  function closePanel() {
    openKind = null;
    var panels = document.querySelectorAll('.oms-panel');
    for (var i = 0; i < panels.length; i++) panels[i].parentNode.removeChild(panels[i]);
    var buttons = document.querySelectorAll('[data-oms-open]');
    for (var j = 0; j < buttons.length; j++) buttons[j].setAttribute('aria-expanded', 'false');
  }

  function placePanel(host) {
    var panel = host.querySelector('.oms-panel');
    var btn = host.querySelector('[data-oms-open="' + openKind + '"]');
    if (!panel || !btn || host.classList.contains('oms-mobile')) return;
    var hostBox = host.getBoundingClientRect();
    var btnBox = btn.getBoundingClientRect();
    var left = btnBox.left - hostBox.left + btnBox.width / 2 - panel.offsetWidth / 2;
    var max = host.clientWidth - panel.offsetWidth;
    if (left < 0) left = 0;
    if (left > max) left = Math.max(0, max);
    panel.style.left = left + 'px';
    panel.style.top = host.offsetHeight + 8 + 'px';
  }

  function openPanel(kind) {
    if (!currentModel) return;
    if (openKind === kind) {
      closePanel();
      return;
    }
    closePanel();
    openKind = kind;
    var hosts = document.querySelectorAll('[data-oms-host]');
    for (var i = 0; i < hosts.length; i++) {
      var host = hosts[i];
      var mobile = window.matchMedia && window.matchMedia('(max-width:767px)').matches;
      if (mobile !== host.classList.contains('oms-mobile')) continue;
      host.insertAdjacentHTML('beforeend', panelHtml(kind, currentModel));
      var btn = host.querySelector('[data-oms-open="' + kind + '"]');
      if (btn) btn.setAttribute('aria-expanded', 'true');
      placePanel(host);
      var close = host.querySelector('[data-oms-close]');
      if (close) close.focus();
    }
  }

  function bindHost(host) {
    host.addEventListener('click', function (ev) {
      var open = ev.target.closest ? ev.target.closest('[data-oms-open]') : null;
      if (open) {
        openPanel(open.getAttribute('data-oms-open'));
        return;
      }
      if (ev.target.closest && ev.target.closest('[data-oms-close]')) closePanel();
    });
  }

  function clearBar() {
    closePanel();
    currentModel = null;
    stewardIcon = false;
    var nodes = document.querySelectorAll('[data-oms-host], .oms-sample, .oms-refresh');
    for (var i = 0; i < nodes.length; i++) nodes[i].parentNode.removeChild(nodes[i]);
    document.body.classList.remove('oms-mobile-pad');
  }

  function renderBar(model, steward) {
    ensureCss(document);
    clearBar();
    currentModel = model;
    stewardIcon = steward === true;
    var header = document.querySelector('header[data-site-chrome]');
    var desktop = document.createElement('div');
    desktop.className = 'oms-desktop';
    desktop.setAttribute('data-oms-host', 'desktop');
    desktop.innerHTML = barHtml(model, stewardIcon) + (model.sample ? '<p class="oms-sample">Sample</p>' : '');
    if (header && header.parentNode) header.parentNode.insertBefore(desktop, header.nextSibling);
    else document.body.insertBefore(desktop, document.body.firstChild);
    var mobile = document.createElement('div');
    mobile.className = 'oms-mobile';
    mobile.setAttribute('data-oms-host', 'mobile');
    mobile.innerHTML = (model.sample ? '<p class="oms-sample">Sample</p>' : '') + barHtml(model, stewardIcon, true);
    document.body.appendChild(mobile);
    document.body.classList.add('oms-mobile-pad');
    bindHost(desktop);
    bindHost(mobile);
  }

  function renderRefresh(message) {
    ensureCss(document);
    clearBar();
    var box = document.createElement('div');
    box.className = 'oms-refresh';
    box.innerHTML =
      esc(message) +
      ' <a href="' +
      esc(
        window.OmniKingdomAuth && window.OmniKingdomAuth.signInHref
          ? window.OmniKingdomAuth.signInHref(window.location)
          : HUB_USAGE_URL
      ) +
      '">Refresh sign-in</a> or <a href="' +
      esc(HUB_USAGE_URL) +
      '">open hub My usage</a>.';
    var header = document.querySelector('header[data-site-chrome]');
    if (header && header.parentNode) header.parentNode.insertBefore(box, header.nextSibling);
    else document.body.insertBefore(box, document.body.firstChild);
  }

  function loadAndRender() {
    var api = previewApi();
    if (!api || !api.flagEnabled || !api.flagEnabled()) {
      clearBar();
      return;
    }
    if (typeof window !== 'undefined' && window.__omniHandoffPending) return;
    var sample = localSampleOn();
    var creds = usageCredentials();
    if (!sample && !creds.present) {
      if (displaySession()) {
        renderRefresh('Your Exchange sign-in shows a name only, so membership numbers stay hidden.');
      } else {
        clearBar();
      }
      return;
    }
    var usageUrl = sample
      ? '/local-preview/usage.json'
      : LIVE_API + '/api/membership-preview/me/usage';
    var meUrl = sample ? '/api/membership-preview/me' : LIVE_API + '/api/membership-preview/me';
    Promise.all([fetchJson(usageUrl, sample), fetchJson(meUrl, sample), confirmSteward(sample)])
      .then(function (pair) {
        if (!pair[0].ok) {
          if (pair[0].status === 401) {
            try {
              if (window.OmniKingdomAuth && window.OmniKingdomAuth.clearMemberPreviewSession) {
                window.OmniKingdomAuth.clearMemberPreviewSession(window.sessionStorage);
              }
            } catch (e) {}
          }
          renderRefresh('Membership numbers are unavailable right now.');
          return;
        }
        var usage = pair[0].data || {};
        if (sample) {
          var all = usage;
          usage = all[selectedSampleMember()] || all.prev_ada || {};
        }
        var me = pair[1].ok ? pair[1].data || {} : {};
        if (sample && me.member) usage.member = usage.member || me.member;
        var live = !!(
          (usage.member && usage.member.live_overlay) ||
          usage.live_overlay ||
          (me.member && me.member.live_overlay) ||
          me.live_overlay
        );
        renderBar(statusBarModel(usage, me, { sample: sample && !live }), pair[2] === true);
      })
      .catch(function () {
        renderRefresh('Membership numbers are unavailable right now.');
      });
  }

  function boot() {
    if (boot.started) return;
    boot.started = true;
    var api = previewApi();
    var ready = api && api.whenReady ? api.whenReady() : Promise.resolve(false);
    ready.then(function (on) {
      if (!on) return;
      loadAndRender();
      document.addEventListener('omni-chrome-ready', function () {
        loadAndRender();
      });
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') closePanel();
      });
      document.addEventListener('click', function (ev) {
        if (!openKind) return;
        if (ev.target.closest && (ev.target.closest('.oms-panel') || ev.target.closest('[data-oms-open]'))) return;
        closePanel();
      });
      document.addEventListener('click', function (ev) {
        var link = ev.target.closest ? ev.target.closest('[data-omni-kingdom-link="out"]') : null;
        if (link) clearBar();
      });
      window.addEventListener('pageshow', function () {
        loadAndRender();
      });
      document.addEventListener('omni-preview-sessions-ready', function () {
        loadAndRender();
      });
    });
  }

  return {
    statusBarModel: statusBarModel,
    formatWhen: formatWhen,
    daysLeft: daysLeft,
    stewardAccessFromStatus: stewardAccessFromStatus,
    boot: boot,
    clearBar: clearBar,
  };
});
