import { sql } from "@/lib/db";
import { parseStatusCode } from "@/lib/dabs/client";
import { fetchProductDetail, type ProductDetail } from "@/lib/dabs/detail";
import { STORE_DATA_MAX_AGE_HOURS } from "@/lib/config";
import { withRun } from "./run";
import { runBudget } from "./store-capacity";

/**
 * Per-store pass. Each SKU costs two DABS requests (session prime + detail
 * page) at ≤1 req/s, so a run covers `budget` SKUs (400 ≈ 15 min), not the
 * catalog. Each run is split explicitly:
 *
 *   1. Watched bottles: up to WATCH_SHARE of the budget goes to watchlisted
 *      products not checked in the last WATCH_RECHECK_HOURS, oldest first,
 *      so with runs every 4h each is re-checked at every run (target: within
 *      WATCH_TARGET_HOURS even when GitHub starts a run hours late).
 *   2. Everything else in stock: the rest of the budget, oldest successful
 *      check first (allocated / limited / clearance get a 1-day head start),
 *      so ordinary bottles keep rotating and can't be starved.
 *
 * A failed attempt records the attempt and backs the product off
 * (6h, 12h, 24h, 48h, then 72h) without touching its last successful check,
 * so old counts never look freshly verified and a broken page can't block
 * the queue.
 *
 * Each run also has a wall-clock budget (STORE_TIME_BUDGET_MINUTES) below the
 * workflow's 40-minute timeout: when DABS is slow the run stops early and
 * records what it did, instead of being killed (a killed run skips the
 * digest and leaves an unfinished scrape_runs row). Watched bottles go first,
 * so a short run only trims the rotation.
 *
 * Sizing (lib/jobs/store-capacity.ts, report.ts mode "freshness"): each run
 * checks ~120 SKUs per hour since the last success (runBudget; ~2,900/day at
 * ~2.3 s per SKU), which cycles ~5.4k in-stock bottles in ~2.5 days
 * (ROTATION_TARGET_HOURS), with watched bottles re-checked every run.
 */
const MAX_CONSECUTIVE_FAILURES = 5;
export const WATCH_SHARE = 0.4;
export const WATCH_RECHECK_HOURS = 3;
export const WATCH_TARGET_HOURS = 12;
/** Ordinary in-stock bottles: re-checked well inside the 7-day "unknown" cutoff. */
export const ROTATION_TARGET_HOURS = 72;
const TIME_BUDGET_MS = Number(process.env.STORE_TIME_BUDGET_MINUTES ?? 70) * 60_000;

export async function selectStoreTargets(
  budget: number
): Promise<{ watched: string[]; rotation: string[]; knownFailing: string[] }> {
  const watchSlots = Math.floor(budget * WATCH_SHARE);
  const watchedRows = await sql<{ csc: string; failing: boolean }[]>`
      select p.csc, p.store_check_failures > 0 as failing
      from products p
      where p.csc in (select distinct csc from watchlist)
        and coalesce(p.store_retry_at, '-infinity') <= now()
        and coalesce(p.store_checked_at, '-infinity') < now() - make_interval(hours => ${WATCH_RECHECK_HOURS})
      order by p.store_checked_at asc nulls first
      limit ${watchSlots}`;
  const watched = watchedRows.map((r) => r.csc);

  const rotationRows = await sql<{ csc: string; failing: boolean }[]>`
      select p.csc, p.store_check_failures > 0 as failing
      from products p
      left join (select distinct csc from watchlist) w using (csc)
      where (p.in_stock or w.csc is not null)
        and coalesce(p.store_retry_at, '-infinity') <= now()
        and not (p.csc = any(${watched}::text[]))
      order by
        coalesce(p.store_checked_at, 'epoch'::timestamptz)
          - case
              when w.csc is not null then interval '3 days'
              when p.status in ('A', 'L', 'D') then interval '1 day'
              else interval '0'
            end asc
      limit ${Math.max(0, budget - watched.length)}`;
  const rotation = rotationRows.map((r) => r.csc);
  const knownFailing = [...watchedRows, ...rotationRows].filter((r) => r.failing).map((r) => r.csc);

  return { watched, rotation, knownFailing };
}

export type CheckSource = "rotation" | "watched" | "on_demand";

export interface CheckOutcome {
  stores: number;
  stocked: number;
  /** Stores seen before whose count differs now (first sightings don't count). */
  changedStores: number;
  prevCheckedAt: Date | null;
  statewideQty: number | null;
}

let checkLogWarned = false;

/**
 * One row per check attempt in store_checks (report.yml -> checks). Logging
 * never fails a check: if the table is missing, warn once and carry on.
 */
export async function logStoreCheck(
  csc: string,
  source: CheckSource,
  ms: number,
  result: { ok: true; outcome: CheckOutcome } | { ok: false; error: string }
) {
  try {
    const o = result.ok ? result.outcome : null;
    await sql`
      insert into store_checks (csc, source, ok, ms, error, prev_checked_at, stores, stocked, changed_stores, statewide_qty)
      values (${csc}, ${source}, ${result.ok}, ${Math.round(ms)}, ${result.ok ? null : result.error.slice(0, 300)},
              ${o ? o.prevCheckedAt : sql`(select store_checked_at from products where csc = ${csc})`},
              ${o?.stores ?? null}, ${o?.stocked ?? null}, ${o?.changedStores ?? null},
              ${o ? o.statewideQty : sql`(select store_qty from products where csc = ${csc})`})`;
  } catch (err) {
    if (!checkLogWarned) console.warn(`store_checks log unavailable: ${err instanceof Error ? err.message : err}`);
    checkLogWarned = true;
  }
}

/**
 * A failed detail fetch: note the attempt and back off (6h, 12h, 24h, 48h,
 * then 72h); the last good check stays as it was. The exponent is capped:
 * least() evaluates both sides, and 3h * 2^30 overflows Postgres's interval,
 * so an SKU that has failed 29 times in a row (an always-500 page, ~3 months
 * at 72h) used to throw "interval out of range" and end every run.
 */
export async function recordStoreFailure(csc: string) {
  await sql`
    update products set
      last_store_scrape = now(),
      store_check_failures = store_check_failures + 1,
      store_retry_at = now() + least(interval '3 hours' * power(2, least(store_check_failures, 5) + 1), interval '72 hours')
    where csc = ${csc}`;
}

/**
 * GitHub drops some scheduled triggers (2 of the first 4 slots of the 4-hourly
 * cron, 2026-09-25), so the workflow fires every 2h and the job itself keeps
 * the ~4h cadence: a scheduled run skips (no DABS requests, no run row) when
 * a successful run started less than STORE_MIN_GAP_HOURS ago. A dropped
 * trigger is then made up 2h later. Manual dispatch passes 0 and always runs.
 */
export async function shouldSkipStoreRun(minGapHours: number): Promise<Date | null> {
  if (!(minGapHours > 0)) return null;
  const [row] = await sql<{ started_at: Date }[]>`
    select started_at from scrape_runs
    where job = 'store_inventory' and ok and started_at > now() - make_interval(mins => ${Math.round(minGapHours * 60)})
    order by started_at desc limit 1`;
  return row?.started_at ?? null;
}

/** Hours since the last successful store run started (null = none on record). */
async function hoursSinceLastSuccess(): Promise<number | null> {
  const [row] = await sql<{ hours: number | null }[]>`
    select extract(epoch from now() - max(started_at)) / 3600 as hours
    from scrape_runs where job = 'store_inventory' and ok`;
  return row?.hours == null ? null : Number(row.hours);
}

/**
 * Budget: STORE_SCRAPE_BUDGET when set (manual dispatch), otherwise sized from
 * the time since the last successful run (runBudget), so a run after a long
 * gap does proportionally more.
 */
export async function runStoreInventoryJob(
  fixedBudget = Number(process.env.STORE_SCRAPE_BUDGET || 0),
  minGapHours = Number(process.env.STORE_MIN_GAP_HOURS ?? 0)
) {
  const recent = await shouldSkipStoreRun(minGapHours);
  if (recent) {
    return { ok: true, detail: { skipped: `last successful run started ${recent.toISOString()} (< ${minGapHours}h ago)` } };
  }
  const sinceLast = await hoursSinceLastSuccess();
  const budget = fixedBudget > 0 ? fixedBudget : runBudget(sinceLast);
  return withRun("store_inventory", async () => {
    const { watched, rotation, knownFailing } = await selectStoreTargets(budget);
    // Products that already failed last time (often SKUs DABS's detail page
    // always errors on) go last and don't count toward the outage breaker:
    // several of them in a row are expected, not a sign DABS is down.
    // (2026-09-25: eight such watched bottles at the front of the queue
    // tripped the breaker and aborted a whole run.)
    const failing = new Set(knownFailing);
    const targets = [...watched, ...rotation].sort((a, b) => Number(failing.has(a)) - Number(failing.has(b)));
    if (targets.length === 0) return { scraped: 0, note: "no targets" };

    let scraped = 0;
    let storeRows = 0;
    let consecutiveFailures = 0;
    let attempted = 0;
    const errors: string[] = [];
    const duplicates: string[] = [];
    const started = Date.now();

    const watchedSet = new Set(watched);
    for (const csc of targets) {
      if (Date.now() - started > TIME_BUDGET_MS) break;
      attempted++;
      const source: CheckSource = watchedSet.has(csc) ? "watched" : "rotation";
      const t0 = Date.now();
      let detail: ProductDetail;
      try {
        detail = await fetchProductDetail(csc);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${csc}: ${message}`);
        await logStoreCheck(csc, source, Date.now() - t0, { ok: false, error: message });
        await recordStoreFailure(csc);
        if (failing.has(csc)) continue;
        if (++consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          throw new Error(`store pass aborting after ${consecutiveFailures} consecutive failures: ${errors.slice(-MAX_CONSECUTIVE_FAILURES).join("; ")}`);
        }
        continue;
      }
      if (!failing.has(csc)) consecutiveFailures = 0;
      const ms = Date.now() - t0;
      if (detail.duplicateStoreIds.length > 0) duplicates.push(`${csc}: ${detail.duplicateStoreIds.join(",")}`);
      // One page we can't save must not end the run (2026-12-11: a duplicate
      // store row threw at the end of a 48-minute pass and lost its success).
      // Treated like a failed fetch: logged, backed off, last good check kept.
      // Not counted toward the DABS-down breaker; that's for fetches.
      let outcome: CheckOutcome;
      try {
        outcome = await persistDetail(detail);
      } catch (err) {
        const message = `save failed: ${err instanceof Error ? err.message : String(err)}`;
        errors.push(`${csc}: ${message}`);
        await logStoreCheck(csc, source, ms, { ok: false, error: message });
        await recordStoreFailure(csc);
        continue;
      }
      await logStoreCheck(csc, source, ms, { ok: true, outcome });
      scraped++;
      storeRows += detail.stores.length;
    }

    return {
      budget,
      hours_since_last_success: sinceLast == null ? null : +sinceLast.toFixed(1),
      scraped,
      attempted,
      // Stopped at the time budget before reaching every target (DABS slow).
      stopped_early: attempted < targets.length,
      seconds: Math.round((Date.now() - started) / 1000),
      watched_targets: watched.length,
      rotation_targets: rotation.length,
      store_rows: storeRows,
      failed: errors.length,
      // Pages that listed a store twice (collapsed by dedupeStores): csc: store ids.
      duplicate_store_pages: duplicates.slice(0, 20),
      known_failing_targets: knownFailing.length,
      errors: errors.slice(0, 20),
    };
  });
}

export async function persistDetail(detail: ProductDetail): Promise<CheckOutcome> {
  // Before anything is written: the previous check, and how many known stores changed.
  const [before] = await sql<{ store_checked_at: Date | null; store_qty: number | null }[]>`
    select store_checked_at, store_qty from products where csc = ${detail.sku}`;
  const counts = detail.stores.map((s) => ({ store_id: s.storeId, qty: s.qty }));
  const [{ changed }] = await sql<{ changed: number }[]>`
    with incoming as (
      select * from jsonb_to_recordset(${sql.json(counts as never)}) as x(store_id int, qty int)
    )
    select (
      (select count(*) from incoming i
         join store_inventory_current c on c.csc = ${detail.sku} and c.store_id = i.store_id
        where c.qty is distinct from i.qty)
      + (select count(*) from store_inventory_current c
          where c.csc = ${detail.sku} and c.qty > 0
            and not (c.store_id = any(${counts.map((c) => c.store_id)}::int[])))
    )::int as changed`;

  // Stores ride along on every detail page — keeps the store table fresh for free.
  const storeUpserts = detail.stores
    .filter((s) => s.storeId > 0)
    .map((s) => ({
      id: s.storeId,
      name: s.storeName,
      address: s.address,
      city: s.city,
      phone: s.phone,
      lat: s.lat,
      lng: s.lng,
      is_club: /CLUB/i.test(s.storeName),
    }));
  if (storeUpserts.length > 0) {
    await sql`
      insert into stores ${sql(storeUpserts, "id", "name", "address", "city", "phone", "lat", "lng", "is_club")}
      on conflict (id) do update set
        name = excluded.name,
        address = excluded.address,
        city = excluded.city,
        phone = excluded.phone,
        lat = coalesce(excluded.lat, stores.lat),
        lng = coalesce(excluded.lng, stores.lng),
        is_club = excluded.is_club,
        last_seen = now()`;
  }

  const current = detail.stores.map((s) => ({
    csc: detail.sku,
    store_id: s.storeId,
    qty: s.qty,
    scraped_at: new Date(),
  }));

  // Stores we previously saw stock at but that are missing from this page are
  // now at zero — otherwise a sell-out leaves phantom stock forever.
  const seenStoreIds = detail.stores.map((s) => s.storeId);
  await sql`
    with gone as (
      update store_inventory_current
      set qty = 0, scraped_at = now()
      where csc = ${detail.sku} and qty > 0
        and not (store_id = any(${seenStoreIds}::int[]))
      returning csc, store_id
    )
    insert into store_inventory (csc, store_id, qty, scraped_at)
    select csc, store_id, 0, now() from gone`;

  if (current.length > 0) {
    // Per-store restocks: a store we'd seen at zero now has stock. (A store's
    // first-ever observation isn't a restock — we don't know what came before.)
    // These feed "back at my store" alerts for users with that home store.
    await sql`
      with incoming as (
        select * from jsonb_to_recordset(${sql.json(current as never)})
          as x(csc text, store_id int, qty int)
      )
      insert into inventory_events (csc, event_type, detail)
      select i.csc, 'store_restock', jsonb_build_object(
               'name', ${detail.name}::text,
               'store_id', i.store_id,
               'store_name', s.name,
               'city', s.city,
               'qty', i.qty,
               'prev_checked_at', c.scraped_at)
      from incoming i
      join store_inventory_current c on c.csc = i.csc and c.store_id = i.store_id
      join stores s on s.id = i.store_id
      where c.qty = 0 and i.qty > 0
        -- Only against a recent "none there": after an outage or a long gap in
        -- rotation, the zero is too old to call this a restock.
        and c.scraped_at > now() - make_interval(hours => ${STORE_DATA_MAX_AGE_HOURS})`;

    // History rows only where qty actually changed (delta encoding)
    await sql`
      with incoming as (
        select * from jsonb_to_recordset(${sql.json(current as never)})
          as x(csc text, store_id int, qty int)
      )
      insert into store_inventory (csc, store_id, qty, scraped_at)
      select i.csc, i.store_id, i.qty, now()
      from incoming i
      left join store_inventory_current c
        on c.csc = i.csc and c.store_id = i.store_id
      where c.csc is null or c.qty is distinct from i.qty`;

    await sql`
      insert into store_inventory_current ${sql(current, "csc", "store_id", "qty", "scraped_at")}
      on conflict (csc, store_id) do update set
        qty = excluded.qty, scraped_at = excluded.scraped_at`;
  }

  // The detail page also carries product facts the list API lacks
  await sql`
    update products set
      description = coalesce(${detail.description}, description),
      status = coalesce(${parseStatusCode(detail.statusRaw)}, status),
      warehouse_qty = coalesce(${detail.warehouseQty}, warehouse_qty),
      on_order_qty = coalesce(${detail.onOrderQty}, on_order_qty),
      last_store_scrape = now(),
      store_checked_at = now(),
      store_check_failures = 0,
      store_retry_at = null
    where csc = ${detail.sku}`;

  return {
    stores: detail.stores.length,
    stocked: detail.stores.filter((s) => s.qty > 0).length,
    changedStores: changed,
    prevCheckedAt: before?.store_checked_at ?? null,
    statewideQty: before?.store_qty ?? null,
  };
}
