# OMNI Exchange

Public trust door of One Mission — feedback from the collective back to the Creator’s steward work, to **find and engineer consilience** (many witnesses, one coherent truth).

**Role:** Trusted feedback loop. Money traces are secondary labeled instruments.  
**Not:** a DEX, tip mall, trading venue, broker, bank, or investment product.

## Stack

- Static HTML + Tailwind CDN (optional; layout/chrome **not** Tailwind-only)
- Fonts: Cormorant Garamond + DM Sans
- Colors: ink / parchment / **hive** gold (hive family — not Foundation apple)
- Vercel (Framework: Other, no build)
- Optional live money-trace feed: `js/exchange-traces.js` → One Mission Exchange API (purpose lines only; no balances)

## Network template kit (Q-NET-ADOPT-EX · 2026-08-05)

Aligned to `product/docs/NETWORK_TEMPLATE_KIT_v1_2026-08-05.md`:

| Rule | Exchange |
|------|----------|
| `--page-max: 56rem` | `css/page-layout.css` |
| Explicit chrome CSS | `js/site-chrome.js` inject |
| Desktop hamburger always on | yes |
| Sisters omit self | registry + runtime filter |
| Registry schema | `omni-public-web-registry/v1` + `kit` field |

Smoke after deploy: open https://omniexchange.org/ · desktop hamburger visible · mobile menu Escape closes · footer sisters = OM · Intek · IMI · Foundation (no Exchange self).

## Pages

| Path | Job |
|------|-----|
| `/` | Home — trust / find & engineer consilience; 1·3·5·13 lenses; 7+11 beta pointer; companion invite (Lord · Mission · OMNI Grok-Bot); money doors secondary |
| `/traces` | Gather witnesses; labeled money-trace feed is secondary |
| `/items-sent` | Items-sent ledger — physical and direct-trade shipments; member IDs only; example rows until stewards curate |
| `/books` | Durable structure + irrigation ledgers |
| `/rules` | How signals and traces earn a line |
| `/refused` | Permanent boundaries |
| `/network` | Sister sites + Get OMNI doors |
| `/ledger` | Private steward ledger preview. Hidden while `OMNI_MEMBERSHIP_PREVIEW` is off |
| `/my-usage` | Member door to hub Profile `#my-usage`. Hidden while the flag is off |

## Membership preview (off by default)

Flag: `OMNI_MEMBERSHIP_PREVIEW`. Default **off**. The committed flag file stays off. While that site flag is off, Exchange makes no preview requests and ordinary sign-in is unchanged. Turning on the backend preview flag alone does not show the preview to visitors. If the site flag is later turned on, Exchange still keeps the preview closed unless `GET https://onemission-omni-chat.azurewebsites.net/api/membership-preview/status` returns the enabled preview status. Sample data and the labeled sample review stay localhost-only.

Local review for Tim, with clearly labeled fictional sample data:

```bash
node scripts/local-preview.js --enable-preview
```

Then open http://127.0.0.1:5500. Steward ledger: `/ledger.html`. Member usage door: `/my-usage.html`, which also links to https://onemissionnetworkandinstitute.org/profile.html#my-usage. After the labeled local sample review is opened, the membership status bar appears on the main pages with fictional sample numbers. The ledger icon appears only for a verified steward.

The ledger calls `GET /api/membership-preview/admin/ledger` with a short-lived steward session from `POST /api/kingdom/handoff/steward-session`, or with an existing verified OMNI member session or verified Google identity. Steward access requires verified Google identity or that existing verified member session. Microsoft and X email cannot grant it. The kingdom handoff verify response is still display-only (`{ ok, name, prov, exp }`) and is not ledger proof. Steward sign-in returns to `/ledger.html` through the existing kingdom handoff, with no token in the ledger URL. When the preview is on, Exchange sends the handoff token to the hub and stores the returned steward session only in `sessionStorage`.

Microsoft and X members can see their own usage. Exchange asks the hub for `POST /api/kingdom/handoff/member-session` and, when the sign-in is linked to an existing account, calls `GET /api/membership-preview/me/usage` with that member session. That member session cannot open the steward ledger. If the sign-in is not linked, Exchange tells the member to complete the existing verification flow.

On localhost, Tim can also open the labeled local sample-data review. Local preview may use a local hub for the whole handoff. The local server never sends preview writes to the live backend. Website code never embeds `OMNI_ADMIN_SECRET` or sample session tokens.

Default local serve, flag off:

```bash
node scripts/local-preview.js
```

## Deploy (live 2026-08-04)

| Item | Value |
|------|--------|
| **Team** | `intekspace` |
| **Project** | `omni-exchange` |
| **Production** | **https://omniexchange.org** |
| **www** | https://www.omniexchange.org |
| **Vercel alias** | https://omni-exchange-iota.vercel.app (still valid) |
| **Git** | `ThePuzzler-OMNI/omni-exchange` `main` → Vercel auto-deploy |
| **DNS** | GoDaddy live · A `@` → `76.76.21.21` · CNAME `www` → `cname.vercel-dns.com` |

## Get OMNI

Invite order on Exchange: the Lord (One pinnacle) · Mission · OMNI Grok-Bot as door/servant.

- https://onemissionnetworkandinstitute.org
- https://x.ai/bot/HAIGA0nUYgv85CtV5SMWa

The bot may take the question; the archive stays with the steward. Tool, not throne. Not a marketplace swarm.

## Refused

See `refused.html`. No investment advice. No custody. No promised returns. No replacing Foundation self-stewardship with collective noise. No marketplace bot swarm, commandment agents, chakra clinic, or tip-mall framing.

## Lenses · 7 + 11 (beta)

Answer lenses only (body map + faith axis-plus-ten). They do **not** replace 1 · 3 · 5 · 13 and are not the headline. Fuller faith/vessel treatment: https://onemissionfoundation.org/
