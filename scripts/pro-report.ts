/**
 * report.yml -> pro: would a paid tier find buyers? Aggregate counts only (no
 * emails, user ids or visitor ids). Who already pushes the free limits
 * (MAX_WATCHLIST, MAX_HOME_STORES), how often alerts reach people, how many
 * come back, and how fast store restocks of watched bottles sell out (the case
 * for faster alerts). +test accounts are left out where the account is known;
 * admins can't be told apart here (ADMIN_EMAILS isn't in Actions), so the
 * owner's own accounts are counted.
 */
import { MAX_HOME_STORES, MAX_WATCHLIST } from "../lib/config";

type Sql = typeof import("../lib/db").sql;

export async function proReport(sql: Sql) {
  const show = (t: string, rows: unknown) => console.log(`\n## ${t}\n${JSON.stringify(rows, null, 0).replace(/},{/g, "},\n{")}`);
  const real = sql`u.email !~* '\\+test[^@]*@'`;

  show("accounts (auth.users, +test excluded)", await sql`
    select count(*)::int as accounts,
           count(*) filter (where u.created_at > now() - interval '30 days')::int as new_30d,
           count(*) filter (where exists (select 1 from watchlist w where w.user_id = u.id))::int as with_watches,
           count(*) filter (where exists (select 1 from user_stores s where s.user_id = u.id))::int as with_home_store,
           count(*) filter (where exists (select 1 from alert_prefs a where a.user_id = u.id and a.allocated_email))::int as allocated_email_on,
           count(*) filter (where exists (select 1 from alert_prefs a where a.user_id = u.id and not a.watchlist_email))::int as watch_email_off
    from auth.users u where ${real}`);

  show(`accounts by number of watches (free cap today: ${MAX_WATCHLIST})`, await sql`
    with c as (
      select u.id, (select count(*) from watchlist w where w.user_id = u.id)::int as n
      from auth.users u where ${real}
    )
    select case when n = 0 then '0' when n = 1 then '1' when n <= 5 then '2-5' when n <= 10 then '6-10'
                when n <= 25 then '11-25' when n < ${MAX_WATCHLIST} then '26-49' else 'at cap' end as watches,
           count(*)::int as accounts, sum(n)::int as total_watches
    from c group by 1 order by min(n)`);

  show(`accounts by number of home stores (cap ${MAX_HOME_STORES})`, await sql`
    with c as (
      select u.id, (select count(*) from user_stores s where s.user_id = u.id)::int as n
      from auth.users u where ${real}
    )
    select n as home_stores, count(*)::int as accounts from c group by 1 order by 1`);

  show("signed-in return visits: accounts by days active in the last 30 days (page_events; admins excluded at write time)", await sql`
    with d as (
      select user_id, count(distinct (created_at at time zone 'America/Denver')::date)::int as days
      from page_events where user_id is not null and created_at > now() - interval '30 days' group by 1
    )
    select case when days = 1 then '1' when days <= 3 then '2-3' when days <= 7 then '4-7'
                when days <= 14 then '8-14' else '15+' end as days_active,
           count(*)::int as accounts
    from d group by 1 order by min(days)`);

  show("alert emails per account, last 30 days (alert_deliveries rows; +test excluded)", await sql`
    with d as (
      select d.user_id, count(*)::int as n,
             count(*) filter (where e.event_type = 'store_restock')::int as store_n
      from alert_deliveries d join inventory_events e on e.id = d.event_id
      join auth.users u on u.id = d.user_id
      where d.sent_at > now() - interval '30 days' and ${real} group by 1
    )
    select case when n = 1 then '1' when n <= 3 then '2-3' when n <= 10 then '4-10' else '11+' end as alerts,
           count(*)::int as accounts, sum(store_n)::int as store_restock_alerts
    from d group by 1 order by min(n)`);

  show("alert delay: hours from event detected to email sent, last 30 days, by event type", await sql`
    select e.event_type, count(*)::int as deliveries,
           round((percentile_cont(0.5) within group (order by extract(epoch from d.sent_at - e.created_at)) / 3600)::numeric, 1) as median_h,
           round((percentile_cont(0.9) within group (order by extract(epoch from d.sent_at - e.created_at)) / 3600)::numeric, 1) as p90_h
    from alert_deliveries d join inventory_events e on e.id = d.event_id
    where d.sent_at > now() - interval '30 days' group by 1 order by 2 desc`);

  // Store history is delta-encoded: a row only when a store's count changed.
  // A "run" is 0 -> positive -> back to 0; its length is a ceiling on how long
  // the bottle was on the shelf, blurred by the gap between checks.
  show("how long store restocks of watched bottles lasted, last 60 days (0 -> stock -> 0 at one store; blurred by check gaps)", await sql`
    with watched as (select distinct csc from watchlist),
    h as (
      select si.csc, si.store_id, si.qty, si.scraped_at,
             lag(si.qty) over w as prev_qty,
             lead(si.qty) over w as next_qty, lead(si.scraped_at) over w as next_at
      from store_inventory si join watched using (csc)
      where si.scraped_at > now() - interval '60 days'
      window w as (partition by si.csc, si.store_id order by si.scraped_at)
    ),
    starts as (
      select csc, store_id, scraped_at as start_at,
             (select min(x.scraped_at) from store_inventory x
               where x.csc = h.csc and x.store_id = h.store_id and x.qty = 0 and x.scraped_at > h.scraped_at) as end_at
      from h where qty > 0 and coalesce(prev_qty, 0) = 0 and prev_qty is not null
    )
    select count(*)::int as restocks,
           count(*) filter (where end_at is null)::int as still_on_shelf,
           count(*) filter (where end_at < start_at + interval '6 hours')::int as gone_within_6h,
           count(*) filter (where end_at < start_at + interval '24 hours')::int as gone_within_24h,
           count(*) filter (where end_at < start_at + interval '72 hours')::int as gone_within_3d,
           round((percentile_cont(0.5) within group (order by extract(epoch from end_at - start_at)) filter (where end_at is not null) / 3600)::numeric, 1) as median_h_when_gone
    from starts`);

  show("most-watched bottles (public product data; watchers = accounts)", await sql`
    select p.csc, p.name, p.category, p.status, r.tier, count(*)::int as watchers, p.in_stock
    from watchlist w join products p using (csc) left join product_rarity r using (csc)
    group by p.csc, p.name, p.category, p.status, r.tier order by watchers desc, p.name limit 25`);

  show("watches by rarity tier (product_rarity; null = no tier)", await sql`
    select coalesce(r.tier, 'none') as tier, count(*)::int as watches, count(distinct w.user_id)::int as accounts
    from watchlist w left join product_rarity r using (csc) group by 1 order by 2 desc`);

  show("'Check DABS now' use by week (store_checks source on_demand; no per-user data kept)", await sql`
    select date_trunc('week', created_at at time zone 'America/Denver')::date::text as week,
           count(*)::int as checks, count(*) filter (where ok)::int as ok, count(distinct csc)::int as bottles
    from store_checks where source = 'on_demand' and created_at > now() - interval '90 days'
    group by 1 order by 1`);

  show("allocated-list email signups by segment (bar_restaurant / supplier = business interest)", await sql`
    select coalesce(segment, 'none') as segment, count(*)::int as signups,
           count(*) filter (where created_at > now() - interval '30 days')::int as last_30d
    from email_signups group by 1 order by 2 desc`);

  show("weekly reach, last 8 weeks (page_events): visitors, signed-in accounts", await sql`
    select date_trunc('week', created_at at time zone 'America/Denver')::date::text as week,
           count(distinct visitor_id)::int as visitors, count(distinct user_id)::int as signed_in_accounts
    from page_events where created_at > now() - interval '56 days' group by 1 order by 1`);

  // The /pro fake door (lib/pro.ts). Page views by ?from= aren't kept
  // (page_events stores the path only), so sources come from the clicks
  // that led there and from the taps and saves on the page.
  show("Pro fake door: /pro page views by week (page_events)", await sql`
    select date_trunc('week', created_at at time zone 'America/Denver')::date::text as week,
           count(*)::int as views, count(distinct visitor_id)::int as visitors,
           count(distinct user_id)::int as signed_in
    from page_events where path = '/pro' group by 1 order by 1`);
  show("Pro fake door: entry clicks, price taps and saves by source (discover_events surface pro)", await sql`
    select view as source,
           count(*) filter (where kind = 'click')::int as entry_clicks,
           count(*) filter (where kind = 'pro_tap')::int as price_taps,
           count(distinct coalesce(visitor_id, user_id::text)) filter (where kind = 'pro_tap')::int as tappers,
           count(*) filter (where kind = 'pro_submit')::int as saves
    from discover_events where surface = 'pro' group by 1 order by 1`);
  // Homepage line (PR after #86): home views vs clicks on it, signed in and
  // out apart, from the day the first Pro link went live.
  show("Pro fake door: homepage line, home views vs clicks by day (page_events path '/', discover_events pro:home)", await sql`
    with v as (
      select (created_at at time zone 'America/Denver')::date as day,
             count(distinct session_id) filter (where user_id is null)::int as out_sessions,
             count(distinct session_id) filter (where user_id is not null)::int as in_sessions
      from page_events where path = '/' and created_at >= '2026-12-19' group by 1
    ), c as (
      select (created_at at time zone 'America/Denver')::date as day,
             count(*) filter (where user_id is null)::int as out_clicks,
             count(*) filter (where user_id is not null)::int as in_clicks
      from discover_events where surface = 'pro' and view = 'home' and kind = 'click' group by 1
    )
    select coalesce(v.day, c.day)::text as day,
           coalesce(out_sessions, 0) as home_sessions_signed_out, coalesce(out_clicks, 0) as clicks_signed_out,
           coalesce(in_sessions, 0) as home_sessions_signed_in, coalesce(in_clicks, 0) as clicks_signed_in
    from v full join c using (day) order by 1`);
  show("Pro fake door: funnel by source (entry click -> price tap -> saved; direct = no tracked entry link)", await sql`
    select coalesce(d.source, p.source) as source,
           coalesce(d.clickers, 0) as clickers, coalesce(d.tappers, 0) as tappers, coalesce(p.saved, 0) as saved
    from (
      select view as source,
             count(distinct coalesce(visitor_id, user_id::text)) filter (where kind = 'click')::int as clickers,
             count(distinct coalesce(visitor_id, user_id::text)) filter (where kind = 'pro_tap')::int as tappers
      from discover_events where surface = 'pro' group by 1
    ) d full join (
      select source, count(*)::int as saved from pro_interest where not is_test group by 1
    ) p using (source) order by 1`);
  show("Pro fake door: people who said they'd pay (pro_interest; test/admin rows apart)", await sql`
    select is_test, plan, count(*)::int as people,
           count(*) filter (where user_id is not null)::int as with_account,
           count(*) filter (where created_at > now() - interval '7 days')::int as last_7d
    from pro_interest group by 1, 2 order by 1, 2`);
  show("Pro fake door: features they'd use (real rows only)", await sql`
    select f as feature, count(*)::int as people
    from pro_interest, unnest(features) f where not is_test group by 1 order by 2 desc`);

  return sql.end();
}
