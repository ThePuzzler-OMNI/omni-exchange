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

Flag: `OMNI_MEMBERSHIP_PREVIEW`. Default **off**. Production hostnames never enable the new UI.

Local review for Tim, with clearly labeled fictional sample data:

```bash
node scripts/local-preview.js --enable-preview
```

Then open http://127.0.0.1:5500. Steward ledger: `/ledger.html`. Member usage door: `/my-usage.html`, which also links to https://onemissionnetworkandinstitute.org/profile.html#my-usage.

The ledger calls `GET /api/membership-preview/admin/ledger` with the existing hub member session or Google ID token. A display-only Exchange session cannot open it. Steward sign-in returns to `/ledger.html` through the existing kingdom handoff, with no token in the ledger URL. The current hub handoff verify response returns only a display name, so a steward still cannot open the ledger until the hub returns a steward credential in that verify body. On localhost, Tim can also open the labeled local sample-data review. The local server never sends preview writes to the live backend. Website code never embeds `OMNI_ADMIN_SECRET` or sample session tokens. Steward authorization remains the existing One Mission steward sign-in (`login.html?admin=1`).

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
