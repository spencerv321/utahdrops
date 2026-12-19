# Utah Drops — status

_Last updated: 2026-10-12 (licensed makers, /bars PR #60, /makers PR #58; homepage PRs #48, #55; earlier: PR #40 product page, PR #42 rarity timeout). Production baseline 2026-09-26: `docs/production-baseline-2026-09-26.md`._

**Production is healthy (checked 2026-10-10).** Statewide stock refreshes 3×/day,
store-by-store several times a day; all scheduled workflows are enabled and green;
`/api/health` is green. On Oct 9 the catalog guard rejected one partial DABS pass
(386 in-stock products at 0), as designed; the next pass was normal.

## Pro fake door (2026-12-19)
- `/pro` describes a bourbon-hunter tier ($29/yr or $4/mo) that isn't built:
  store restock history, up to 10 stores, whole-line watches, allocated list
  sorted per person, drawing reminders. Says plainly it isn't open and nothing
  is charged. Not indexed. Config and copy: `lib/pro.ts`.
- Links in: watchlist (card, when you watch something), store picker once at
  3 stores, and bourbon/rye/allocated product pages (one quiet line).
- Homepage: one quiet text line ("Chasing allocated bourbon? See what Pro would
  add"), never a button. Signed out it sits under "Hunting one bottle?";
  signed in, under "Just happened". Source `pro:home`.
- Results: /admin → Pro test (visitors, home click-through signed in/out,
  funnel by entry point, saves by plan, features picked). Also `report.yml` → `pro` (page views, homepage click-through signed in/out,
  funnel by source, price taps, saves, features picked). Saves go to `pro_interest`; never email that list
  without the owner's approval.
- Why bourbon: the 2026-12-19 `pro` report showed ~8 accounts with 11+ watches
  holding 2/3 of all watches, nearly all allocated bourbon.

## Town & maker-type pages (SEO, 2026-12-19)
- `/bars/<town>` for every city with ≥ 3 licenses (`MIN_TOWN_LICENSES`; 44 towns
  per `report.yml` → `bartowns`). Same license data and house-rule claims as
  `/bars`, plus makers in that town and nearby towns in the same county. Unknown
  or too-small towns 404. Linked from a "By town" section on `/bars`.
- `/makers/breweries`, `/distilleries`, `/wineries`, `/cideries` replace
  `?kind=` (old links 308-redirect). Type slugs can't collide with maker slugs
  (test).
- Both are in the sitemap and have their own share cards.

## Readable bottle names (2026-12-19)
- Pages, share cards, Google titles and alert emails show bottle names with
  clear DABS abbreviations spelled out ("Sngl Brrl" → "Single Barrel", "12yr" →
  "12 Year", "Cab Sauv" → "Cabernet Sauvignon"). Display only: search, links
  and the product page's "Name at DABS" line keep the raw name.
- The list and its context rules live in `lib/bottle-names.ts`; it skips
  anything ambiguous (VV, CHAMB, EST, SEL…). Add only abbreviations that mean
  one thing across the whole catalog, with a case in `tests/bottle-names.test.ts`.

## Database size (2026-12-19)
- 794 MB on Dec 19; `store_inventory` history is half of it and grows ~130 MB a
  month. `report.yml` → `dbsize` shows size, largest tables and indexes (with
  use counts) and monthly growth. Dropped the unused 120 MB
  `store_inventory_store` index (0 scans since May).

## Utah's Year in Bottles (PRs #77, #78)
- `/year-in-bottles/2026`: a statewide year in review, Oct 2025 – Sep 2026, from
  DABS monthly sales only (no store or city data exists). Numbers are frozen in
  `data/year-in-bottles-2026.json` (`scripts/year-in-bottles.ts`; production
  check `report.yml` → `yearinbottles`). Card copy is generated in
  `lib/year-in-bottles-cards.ts`: claims are checked (`need`), bottle names come
  from the reviewed `NAMES` list.
- Nine cards, each with its own share link and image
  (`/year-in-bottles/2026/<card>`). Shares record as `share:year`. The homepage
  shows an outlined link through Jan 31 (`HOME_WINDOW`), and every page a
  one-line banner through Jan 15 (`BANNER_WINDOW`), gone once the visitor
  opens the deck or closes it (cookie `ud_yib_seen`). No age gate on it.
- The deck ends with a "What's next" panel: allocated-list email signup and
  a pointer to watching a bottle (existing flows).
- Tracking (/admin → Year in Bottles): discover_events surface "year" (banner
  shown/clicked/closed, home link, each card reached, closing-panel clicks) and
  card shares as surface "share", view "year-<card>". Starts at this deploy;
  card shares before it are all view "year".
- Next edition: rebuild the snapshot with `--write`, add it to `EDITIONS`, fix
  any failing `need()` claims or missing `NAMES`.

## Share tracking (this branch, 2026-11-21)
- Share button (product pages, /discover) records `share_tap`, then
  `share_native` (sheet target picked) or `share_copy` in `discover_events`
  (surface `share`, view = page). Shared links carry `?ref=share` (`lib/share.ts`),
  so visits show as source "Shared link" / channel "Shared" even from texts.
- Admin → Sharing: taps, sent, visits from shared links, recipients who
  watched/signed up. `report.yml` → `shares` for the same, by day.
- Plan: collect ~4 weeks, then decide on share moments (alert emails, search,
  drawings) and richer share cards. No referral rewards or share prompts.

## Holidays 2026 (PR #73)
- Homepage "The holiday shelf" (Nov 14 – Jan 2 only) and `/holidays/2026`
  (`/holidays` redirects to the current season). Rules-only groups in
  `lib/holiday.ts` from DABS names/categories; same stock and 24h nearby rules
  as Worth a look. Closure dates from Utah Code 63G-1-301 (DABS hadn't posted a
  2026 notice). Holiday rows hide "Trial listing" (DABS lists seasonal buys as T).
- Tracking (PR #74): /admin → Holidays. Clicks, Watch taps and confirmed
  watches as discover_events surface "holiday" (view home | guide | <group>);
  page shares as share:holidays. Starts counting from the #74 deploy.
- Next season: add a `SEASONS` entry and an `app/holidays/<year>` page.
- Status labels (PR #76): DABS codes worded from its locator names and the 2026
  Vendor Partnership Manual (`STATUS_INFO` in `lib/config.ts`); U was wrongly
  "Leaving soon", D wrongly "Clearance".

## Bars & taverns (/bars, PR #60, live 2026-10-12)
- 612 licenses from the DABS Licensee List (4,543 rows in all): bars 419,
  taverns 7, beer-only venues 170, airport lounges 16. `licensees.yml` pulls
  weekly (Mondays); first production pull 2026-10-12.

## Licensed makers not on Proudly Utah (PR #61, live 2026-10-12)
- 7 pages from the license list: Thieves Guild Cidery, Summum (sacramental
  wine, not sold), Kid Curry, Black Feather Whiskey, Blue Hills Brewery
  (license only; no website or press found), Mt. Naomi Winery, Salt Lake
  Brewing Co. (runs the Squatters Pubs, brews downtown).
- Squatters and Wasatch pages corrected: Monster closed the Utah Brewers
  Cooperative brewery in May 2025 and brews both brands outside Utah.
- Kid Curry: its site doesn't load and nothing ties the old Kid Curry brand
  (Rocky Mountain Distilling, West Valley) to the 2026 license, so the page
  says only what the license shows; its two vodkas link by name.

## Utah makers (/makers, Phase 1, PR #58, live 2026-10-11)
- 77 maker pages for DABS's 83 Proudly Utah listings, sourced 2026-10-11 from
  maker sites, local press (Tribune, KSL, Standard-Examiner, St. George News,
  Utah Beer News, SLUG, KUER/UPR, VinePair) and reader polls (City Weekly Best
  of Utah 2025, City Cast). Thin pages say what we couldn't confirm. Reddit
  blocked scripted reads, so no Reddit citations yet.
- Bottles: 40 makers by DABS vendor code, the rest by reviewed name prefixes
  (false matches removed: Proper No. Twelve, Fisher Vineyards, Alpine Beer Co.).
  Needs `migrate.yml` (products.vendor/vendor_code) and then `cron.yml` →
  `xlsx` in production before vendor matches appear; check `report.yml` →
  `makers`.
- Owner notes: none yet (`data/makers.md` shows how to add one).

## Homepage (PRs #48, #55, live 2026-10-11)
- Design review 2026-10-11: the hero had ~20 clickables before any bottle.
  #48 removed the "Try" examples row (the chips do that job), cut the pitch
  to one sentence, turned "Help me choose" into a quiet link "Not sure? Pick
  a wine by taste" (it is wine-only), outlined "See the list" so "Find
  bottles" is the one amber button, faded the photo behind the ticket,
  glossed DABS in the freshness line, labeled the chips "In stock statewide".
- #55: signed in with watches, the pitch becomes "5 of your 8 watched
  bottles are in stock · 3 at stores near Riverton, checked 2h ago"
  (`lib/watch-summary.ts`, positive local claims only, never "none near").
  The homepage drop ticket explains allocated once the list is out.
- Nav (PR #64, 2026-10-13): "This week" merged into What's new as its default
  view ("Every change" and the type filters are chips beside it); `/this-week`
  308-redirects to `/whats-new`. Phones get a fifth "More" tab listing the
  sections without a tab (Worth a look, What's new, makers, bars, drawing
  odds, Utah 101). Review and roadmap: `REVIEW-2026-10.md`.

## Utah 101 (PRs #49, #50, phase 2 on this branch)
- `/utah-101`: hub + 11 sourced guides. Phase 1 (live): visitors, buying,
  bars & restaurants, myths & quirks, rare bottles & drawings, glossary.
  Phase 2: out and about (.05, open containers, boating, parks, hotels), new to
  drinking (standard drinks, ordering, safety, SAMHSA helpline), moving to Utah
  (collection, wine clubs, homebrew limits), hosting & events (private parties,
  permits, caterers, kegs), history timeline 1825–2026. Sources checked
  2026-10-11; corrections to utahdrops@gmail.com. Skips the age gate.

## Shipped (PRs #1–#5, all merged and deployed)
- Recovery from the Aug–Sep outage: catalog timeout fixed, jobs moved into the
  Actions runner, workflows re-enabled + weekly keepalive, health check every 3h,
  stale-data banner, auto-migrations.
- Safe alerts: per-(user, event) delivery log, no backlog blast after outages,
  no re-announcing past allocated drops, guard against DABS zero-quantity glitches.
- Next 16.3.6 (security), apostrophe-insensitive search, mobile layout fixes,
  CI on every PR.
- Per-store "back at my store" alerts (up to 3 home stores), "nearest to me"
  on product pages, sitemap/robots/JSON-LD, delisted products marked out of
  stock, footer signup sends a real magic link, AI-search rate limits,
  open-redirect fix.

## Redesign
- PRs #7 and #8 (live): first redesign pass (jobs-first home, one search box,
  "where can I get it" product page, drops/what's new/watchlist, app icon).
- Field-guide iteration (this branch): espresso theme with amber/burgundy/green
  used by job, Instrument Serif + Instrument Sans, drop "ticket", activity as
  day-grouped rows, browse-by-taste shortcuts on real DABS categories, bottle
  names without the size suffix, bottles vs units by category, listing status
  kept separate from availability, manual area picker (no geolocation needed).
- PRs #9–#13: production stability (session pooler, one DB error no longer
  crashes the server, less link prefetch fan-out, `report.yml` modes).
- PR #14 (live): area picker in the search bar (All of Utah / use my location /
  any store city; cookie `ud_area`, no account needed, shared with product
  pages), "N stores near <area> · X bottles" on result and feed rows (10 mi,
  shows the check date when >36h old; never-checked products show nothing),
  homepage hero with the drop ticket beside the headline, full-width search,
  browse shortcuts as buttons, and a toned Park City Main Street photo
  (Unsplash, royalty-free) behind the hero.
- PR #15: share previews (OG images) redone in the site's look (fonts and
  backgrounds in `assets/`), and "near you first" search ordering when an area
  is picked (default sort only; no area = unchanged "in stock first").

## Product photos (712 photos, 968 products)
- Oct 12 batch (PR #63): 480 new photos for the bottles the public pages
  surface without one (`report.yml` → `photosurfaced`: homepage feed pool,
  /discover, What's new, drops). 483 of those 516 now have a photo after a
  second pass with hand-written searches; 33 keep the glyph (only other
  expressions or lifestyle shots found, or ambiguous names like "Outlaw
  Bourbon", "Belvedere Organic 6", Scion cider series, Kiitos Ice).
- Earlier: the top 300 by `phototargets` (interest first: watched, 2+
  visitors, drawings/rare; then DABS sales dollars).
- Shown on product pages, search rows, the feed and /discover via
  `components/bottle-photo.tsx`; glyph otherwise.
- Rule: right label; size and vintage/edition may differ. Never a different
  expression, never generic stock. Sources in `data/bottle-photo-sources.json`.
- How: `scripts/photos/README.md` (Yahoo Images from the cloud sandbox, contact
  sheets reviewed by Claude, cut out onto the dark theme; clear/white bottles
  and wine boxes need a small `step`). Bing serves decoy results to scripts;
  DuckDuckGo throttles.
- Product share cards show the bottle on the right (palette PNG copies in
  `assets/og/bottles/`, 18 MB, shipped only with the product routes).
- Next: rerun `photosurfaced` after new products land; it lists only the gaps.

## Bottle notes (About this bottle)
- 96 written notes covering 150 products (sizes share a label), for the top-300
  bottles whose DABS text was missing, generic, or only about bottle size;
  153 labels already had usable DABS text and keep it. 4 skipped (sources thin
  or conflicting: Canadian Club, Canadian Host, Lord Calvert, BuzzBallz
  Strawberry Rita). Shown open on the product page and in JSON-LD.
- Every fact is from cited pages (`data/bottle-note-sources.json`); annual
  editions, store picks and vintages are flagged as varying. How:
  `scripts/notes/README.md`; `report.yml` → `notetargets` lists candidates.

## Admin dashboard + sign-in fix (PRs #16–#18, live)
- `/admin` is live for `ADMIN_EMAILS` (set in Vercel): live visitors, traffic,
  sources, top pages/bottles/searches, audience, accounts & alerts, job
  freshness. First-party tracking in `page_events` since 2026-09-24 (one test
  visit from Claude that night). Alert email links carry `utm_source=email`.
- Sign-in fix: new accounts' first email link (`?code=`) was confirmed but
  never signed in; every account that got in had to ask for a second link.
  `/auth/confirm` now handles `?code=`; failed links explain themselves.
  Not yet proven with a real first-time sign-in (owner to test with a
  `+test` Gmail address).
- Diagnostics: `report.yml` with hours=`auth` (where sign-ups stall, no
  emails) or `conns` (who holds DB connections).

## Rarity tiers ("Utah Drops rating · beta")
- Product pages show a badge (Everyday / Uncommon / Scarce / Rare / Unicorn)
  with a plain-language line and the dated evidence behind it; products
  without enough evidence show the facts only. Written daily by the `rarity`
  job into `product_rarity`; manual corrections in `rarity_overrides`.
- Evidence: DABS monthly sales (context), our shelf history (days in stock +
  typical store count), DABS drawings (`rhdp` job; item code, bottles,
  entries; no winner names) and allocated drops (exact name → one code).
- Badges withheld for reused DABS codes (several vintages) and low confidence.
- Bottles released by drawing that DABS doesn't list get a "not currently
  listed" page (product row marked delisted).
- Stale store data (>7 days) is treated as unknown site-wide, and every
  store count shows when it was checked ("checked 5h ago").
- "Does this rating seem wrong?" notes land in `rating_feedback`; /admin →
  Ratings shows them plus watchlist adds per 100 product viewers by badge
  (unrated as baseline; rare bottles draw interest anyway, so it's not proof).
- Store coverage gap (found 2026-09-24): before the Sep 23 fix the store job's
  priority queue starved ordinary in-stock bottles — 2,304 in-stock products
  had never been store-checked, incl. 699 of the 713 biggest sellers (Tito's).
  The Sep 23 oldest-first rotation reaches all ~5.4k in ~5 days; confirm with
  `report.yml` → `storecoverage` after Sep 28. Popular bottles get ratings
  ~10 in-stock days after their first store check.
- 2026-10-06..10: the daily job timed out every run (scores last written
  Oct 5). The store-outage CTE in `rarity_store_days` was inlined into a
  per-row subquery, so cost grew with history. PR #42 materializes it
  (local 1.2M rows: 273 s → 11 s, identical output) and gives the job a
  10-min statement timeout; the production run on Oct 10 took 50 s.
- Next: get people onto rated bottle pages; read the feedback notes.

## Bottle-hunting journey (PRs #25–#27, live 2026-09-24)
- #25 Search: `products.search_key` (SQL `public.search_key()` mirrored by
  `lib/search-key.ts`) + explicit aliases/abbreviations + name-first ranking.
  "Blanton's" → standard Single Barrel first (was 2 special orders); "EH
  Taylor" 0 → 5; "eagle rare 10 year" 0 → 2. 25-bottle regression set passes
  on prod (`report.yml` → `searchcheck`).
- #25 Category filter: Type → Style (`lib/categories.ts`, `?group=`); old
  `?category=` links and homepage shortcuts unchanged.
- #25 Signed-out Watch: `/login?watch=<code>` → pick "Anywhere in Utah" or
  "Also at my store" → email link → `/watch/confirm` adds it once (table
  `watch_intents`, email-bound, 24h) → "You're watching…" on the product page.
  Home stores add store alerts on top of statewide; nothing suppresses them.
- #25 Alerts: digest skips superseded events (restock since sold out, store
  restock the latest check contradicts) and dates each line; store restocks
  need a zero seen in the last 7 days. Removed "the minute" / "one email an
  hour" claims.
- #26 Store job reliability + sizing. Review of 244 scheduled runs: GitHub
  never dropped a slot while enabled, but starts runs late (median 110 min,
  p90 180, max 350); 20 runs in June–July were killed at the 30-min timeout.
  (An earlier "GitHub skips half the runs" note was wrong: a delayed run was
  miscounted.) Now: every 4h at :37, 400 SKUs, 25-min scrape budget (stops
  cleanly, records `stopped_early`), 40-min job timeout, health alarm 12h.
  Model (`lib/jobs/store-capacity.ts`): ~2,400 checks/day → watched bottles
  every run (worst ~10h, target 12h), all ~5.4k in-stock in ~2.5 days
  (target 3, cutoff 7). DABS load ~4,800 req/day at the same 1.1 s pacing.
- #27 8 of 38 watched bottles (sold-out rare ones) always get HTTP 500 from
  DABS's detail page; they back off (6h → 72h), and a catalog restock now
  clears the backoff so they're re-checked on the next store run.
- Baseline 2026-09-24 21:01 UTC (before the new schedule ran): watched 30/38
  on target (8 = DABS 500s); in-stock checked <1d 1,157 · 1–3d 253 · never
  2,168 · >7d 1,833.

## Worth a look (/discover)
- Three views (rules in README → Worth a look, thresholds in `lib/discover-rules.ts`),
  homepage preview of up to 3, "Worth a look" in the desktop nav, share card.
- First production review (2026-09-24, `report.yml` → `discover`): Scarce 10
  bottles (all rated via allocated drops, e.g. Tears of Llorona, Old Forester
  Single Barrel Rye Barrel Proof); nearby-confirmed within 24h: 2 near Salt
  Lake City / Park City, 3 near St. George, 0 near Provo; 6 of 10 had no store
  check since Aug 13 (rotation still catching up). Price drops 0 (the 8 price
  changes since the Sep 23 restart were 5 increases and 3 small drops).
  Back after a while 0 and hidden: unbroken catalog history only since Sep 23,
  so the first confirmable returns are ~Oct 23.
- Measurement: `/admin` → Discovery (unique and returning /discover visitors,
  product click-through, confirmed watches per 100 visitors, by view and
  home vs page, "Was this useful?").

### Open items (next session: pick these up)
- **Store schedule verified (2026-09-25..29, PRs #34, #37, #38, this PR).**
  GitHub fires only part of the frequent triggers here (hourly ~⅓, 2–3-hourly
  ~½; 3×/day reliable), so the store job now starts from its cron *and* when
  catalog/health/cron finish, skips if a success began < 3.5h ago, and sizes
  each run by elapsed time. Sep 27–29: every run succeeded, real runs every
  ~4–7h (392–674 SKUs, 15–25 min), 2.36 s/SKU, 0.4% failures, none killed or
  stopped early. Watched 38/38 within 12h at every check. In-stock: 0 past
  the 7-day cutoff (was 1,831), 96% within 3 days; the 211 at 3–7 days were
  ordinary bottles behind the allocated/limited head start, so the rate went
  100 → 120 SKUs/hour (~2.3-day cycle). Copy now says watched bottles are
  checked "usually every 4 to 6 hours". Re-check `freshness` after Oct 1:
  expect ~100% within 3 days.
- Re-run `report.yml` → `discover` after Sep 28 (store rotation caught up) and
  after Oct 23 (Back view can first appear); check /admin → Discovery weekly.
- **Owner test** (2026-09-24, partial): the request and confirm email worked,
  but the link was opened in a different browser already signed in as the
  owner's main account. Supabase's confirm-signup link (PKCE `?code=`) only
  completes in the browser that asked, so the watch was correctly not added;
  PR #29 now explains that on the page. Retest by opening the link in the
  same browser (or after the template change below).
- **Supabase email templates (owner, after PR #39 deploys):** Magic Link
  already uses a token-hash link (`{{ .RedirectTo }}&token_hash=…&type=email`,
  owner-verified 2026-09-26). Only Confirm signup still uses the default
  browser-bound link; switch it to the same form. Steps, verified vs assumed
  settings and the `+test` checklist are in `docs/auth-email-templates.md`.
  PR #39 also fixes an open redirect after sign-in that `main` still has
  (prefix check on `next`).
- **Measurement (2026-09-26):** search and product-page events now go to
  `discover_events`: list shown with result count (0 = zero-result search),
  result click with rank, Watch tap, email request, confirmed watch
  (`search:*`, `product:page`). Attribution rides `watch_intents` through
  confirmation. Admin and `+test` accounts, and browsers they've used, aren't
  counted. `report.yml` → `funnel`. Baseline:
  `docs/production-baseline-2026-09-26.md`.
- **Store scheduling unchanged on purpose.** Re-run `freshness` + `discover`
  on/after Sep 28 (backlog of > 7-day products should have cleared) before
  touching it.

## Product page: local answer first (PR #40, live 2026-10-10)
- Identity and price first, then "Stock near <area>": the chosen area (the
  same `ud_area` cookie search uses, now changeable on the page; every store
  city, whatever this bottle's stock), one honest answer
  (`lib/local-availability.ts`: fresh positive, stale last-known, unknown,
  fresh zero near the area, statewide zero, out of date, delisted, no area),
  store-by-store and statewide freshness on separate lines, and the action
  that fits (directions/call, Check DABS now only when the answer needs a
  fresher check, Watch). Store list next; description (disclosure), rarity,
  history and details below.
- The product page's separate `ud_location` localStorage copy is gone
  (cleared on the next area choice), so search and product can't disagree.
- Club stores (`stores.is_club`, licensed businesses only) never count as
  nearby stock or the suggested store, on the product page or in search,
  Worth a look, taste picks and AI search. They stay in the store list and
  still count toward disproving a statewide count.
- Screenshots: `review/product-page-2026-09-27/` (before the club fix).

## Taste picks (beta, wine only; PR #32, live 2026-09-25)
- One search box. A wine request with a taste in it ("white, not too dry,
  under $30 near Draper") gets up to 6 picks above ordinary results; "Help me
  choose" under the examples opens a small panel that writes the same URL
  request. Exact names stay plain name search. Chips split "Only showing"
  (kind, grape, price, area) from "Ranked by" (sweetness, body, style words,
  "less common"); at most one clarifying question; follow-ups keep the rest.
- Availability uses the /discover rules: nearby = successful store check in
  24h within 10 mi, statewide = catalog pass in 24h, drawings excluded.
- Source audit (2026-09-25, 260 in-stock wines read from DABS): DABS gives
  category (color; region for imported; grape for varietals), the name (grape
  often abbreviated, label words like Brut / Extra Dry / Late Harvest, some
  vintages, size as its own field) and listing text for ~80% (short,
  formulaic blurbs; often identical wording across producers). Stated in the
  text: style words (crisp 62, smooth 54, floral 52…), body for 39, sweetness
  for only 16 (+17 from label words). Not available anywhere we read:
  residual sugar, acidity, producer tech notes, vintage-specific notes.
  Sweetness for most dry styles is general style knowledge (marked "Style
  note"); Riesling, Chenin, Prosecco and most rosé stay unknown on purpose.
- Pilot: 260 wines (95 white, 85 red, 35 rosé, 45 sparkling) spread across
  price and stock, fixed in `lib/taste/pilot-list.ts`. Six ambiguous codes
  (several vintages, "USE <code>") are never recommended. 50-profile sample
  review (`lib/taste/review-log.ts`): 45 right as extracted, 5 fixed by rule
  changes. Reviewed by Claude against DABS text; an owner spot-check of
  usefulness is still owed.
- Model: Haiku reads only words the rules couldn't; it may only fill empty
  preferences (2.5s limit, shared AI-search limits). Measured in production
  2026-09-25: 884 ms median / 996 ms max per call, ~880 input + 78 output
  tokens, ≈ $0.0013 per call; whole page ≈ 1.2–1.6 s on a first uncached
  model query, 0.3–0.6 s for typed/guided picks without the model (same as
  name search).
- Production after launch (2026-09-25): listing text for 128 of 260 pilot
  wines so far (the store job saves it as it rotates), so 17 of the 50
  reviewed profiles show "changed since review" (text not read yet in prod).
  Only ~32 pilot wines had a store check in 72h, so "near <area>" picks are
  thin until the rotation catches up (Sep 27–28). `tasteeval` on production:
  51/53; the two misses are this data gap (headline query near Draper: 1 pick;
  "sweet red": none, since Stella Rosa Rosso has no listing text yet).
- Measure: `report.yml` → `taste` (coverage, review drift, shown/clicks/
  feedback by typed/guided/followup, watches from `discover_events` surface
  `taste`, model p50/p90 and cost), `tasteeval` (53 cases), `searchlog`.
- Usage 2026-10-11 (`taste`, last 14 days): 17 pick lists shown to ~5–8
  visitors (12 typed, 4 panel, 1 follow-up), 1 click, no feedback, no
  watches; 229 name searches in the same window; model cost ≈ $0.01. Some
  of that is testing. Decision: don't expand to spirits; rerun early
  November and decide whether the homepage link stays. The report only
  looks back 14 days.
- Next: more coverage only if usage shows people use it and picks get clicks,
  watches and "useful"; the smallest data gap is sweetness (a source such as
  producer sheets for the most-searched wines). Embeddings aren't needed at
  this size.

## Watch
- 2026-09-24 ~04:40–05:00 UTC the session pooler (pool_size 15) was full of
  idle Vercel connections; jobs/report couldn't connect, the site was fine.
  Cleared on its own. If jobs fail with EMAXCONNSESSION, run report `conns`.
- 6 accounts never clicked their first email (spam, typos, or lost
  interest; unknown).

## Pending decisions
- Invite email for the 2 legacy footer signups: built, **not sent** — owner said
  wait. Send by running `cron.yml` with job `invite-signups` and `send` checked.

## Next
- Nice-to-have: near-you counts on the browse buttons (low value; results
  already show them).
- Remaining review items (see `REVIEW.md` §4): push/PWA alerts, price history
  chart, drop-day experience, tests for the scraper parsers.
