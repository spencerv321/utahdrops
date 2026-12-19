"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/db";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { MAX_HOME_STORES, MAX_WATCHLIST, SITE_URL } from "@/lib/config";
import { createWatchIntent } from "@/lib/watch-intent";
import { clientIp, withinLimit } from "@/lib/rate-limit";
import { recordDiscoverEvent } from "@/lib/discover-events";
import { isTestEmail, isUntracked } from "@/lib/admin";
import { createOptInToken, optInSecret } from "@/lib/alert-optin";
import { safePath } from "@/lib/auth-next";
import { PRO_FEATURE_IDS, PRO_PLANS, PRO_SOURCES } from "@/lib/pro";

const currentUser = getCurrentUser;

const Signup = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  segment: z.enum(["consumer", "bar_restaurant", "supplier", "other"]).default("consumer"),
});

/**
 * Records who signed up and which segment they're in (the demand-validation
 * instrument). The client then sends a magic link so the address gets real
 * alerts rather than sitting in a list nothing reads.
 */
export async function signUpForEmails(formData: FormData) {
  const parsed = Signup.safeParse({
    email: formData.get("email"),
    segment: formData.get("segment") ?? undefined,
  });
  if (!parsed.success) return { ok: false, error: "Enter a valid email address." };
  const { email, segment } = parsed.data;
  await sql`
    insert into email_signups (email, segment) values (${email}, ${segment})
    on conflict (email) do update set segment = excluded.segment`;
  return { ok: true, email };
}

const Csc = z.string().regex(/^\d{6}$/);

/**
 * Watch or unwatch for the signed-in user. `attribution` (from a "Worth a
 * look" result) is recorded only when a new watch is actually added.
 */
export async function toggleWatch(
  csc: string,
  watched: boolean,
  attribution?: { source?: string; visitorId?: string | null }
) {
  const user = await currentUser();
  if (!user) return { ok: false, error: "not_signed_in" };
  const parsed = Csc.safeParse(csc);
  if (!parsed.success || typeof watched !== "boolean") return { ok: false, error: "bad_request" };

  if (watched) {
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from watchlist where user_id = ${user.id}`;
    if (n >= MAX_WATCHLIST) return { ok: false, error: "watchlist_full" };
    const inserted = await sql`
      insert into watchlist (user_id, csc)
      select ${user.id}, csc from products where csc = ${parsed.data}
      on conflict do nothing
      returning 1`;
    if (inserted.length === 0) {
      const exists = await sql`select 1 from products where csc = ${parsed.data}`;
      if (exists.length === 0) return { ok: false, error: "not_found" };
    } else if (attribution?.source) {
      const visitorId = typeof attribution.visitorId === "string" ? attribution.visitorId.slice(0, 64) : null;
      await recordDiscoverEvent("watch_added", attribution.source, { csc: parsed.data, visitorId, user });
    }
  } else {
    await sql`delete from watchlist where user_id = ${user.id} and csc = ${parsed.data}`;
  }
  revalidatePath(`/product/${parsed.data}`);
  revalidatePath("/watchlist");
  return { ok: true };
}

const WatchRequest = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  csc: Csc,
  storeId: z.number().int().positive().nullable(),
  source: z.string().max(40).nullish(),
  visitorId: z.string().max(64).nullish(),
});

/**
 * A signed-out visitor asked to watch a bottle: save the request so the
 * watch can be added after they verify their email (lib/watch-intent.ts).
 * Returns the request id for the sign-in link; the client sends the link.
 */
export async function requestWatchSignIn(input: {
  email: string;
  csc: string;
  storeId: number | null;
  source?: string | null;
  visitorId?: string | null;
}) {
  const parsed = WatchRequest.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Enter a valid email address." };
  const { email, csc, storeId, source, visitorId } = parsed.data;
  const ip = clientIp(await headers());
  if (!(await withinLimit(`watch-intent:${email}`, 10, 3600)) || !(await withinLimit(`watch-intent-ip:${ip}`, 30, 3600))) {
    return { ok: false as const, error: "Too many requests. Try again in an hour." };
  }
  const id = await createWatchIntent(email, csc, storeId, { source, visitorId });
  if (!id) return { ok: false as const, error: "That bottle or store isn't available. Go back and try again." };
  // Test addresses still get the watch, but aren't counted (see lib/admin.ts).
  if (source && !isTestEmail(email)) await recordDiscoverEvent("watch_request", source, { csc, visitorId });
  return { ok: true as const, id };
}

const AlertRequest = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  next: z.string().max(500).optional(),
});

/**
 * One-step signup for the allocated-list alert: a signed-out visitor typed an
 * email next to "Email me the list". Returns where the sign-in link should
 * land (app/alerts/confirm), which turns the alert on for that email only.
 * The client sends the link. Nothing is emailed from here.
 */
export async function requestAlertSignIn(input: { email: string; next?: string }) {
  const parsed = AlertRequest.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Enter a valid email address." };
  const { email } = parsed.data;
  const secret = optInSecret();
  if (!secret) return { ok: false as const, error: "Sign-up is down for a moment. Try again later." };
  const ip = clientIp(await headers());
  if (!(await withinLimit(`alert-optin:${email}`, 5, 3600)) || !(await withinLimit(`alert-optin-ip:${ip}`, 30, 3600))) {
    return { ok: false as const, error: "Too many requests. Try again in an hour." };
  }
  // Same list the footer form fills, so signups are counted in one place.
  await sql`insert into email_signups (email, segment) values (${email}, 'consumer') on conflict (email) do nothing`;
  const back = safePath(parsed.data.next ?? "/drops", [new URL(SITE_URL).origin]);
  const params = new URLSearchParams({ t: createOptInToken(secret, email, "allocated"), next: back });
  return { ok: true as const, dest: `/alerts/confirm?${params}` };
}

const Prefs = z.object({
  watchlistEmail: z.boolean().optional(),
  allocatedEmail: z.boolean().optional(),
});

export async function setAlertPrefs(prefs: { watchlistEmail?: boolean; allocatedEmail?: boolean }) {
  const user = await currentUser();
  if (!user) return { ok: false, error: "not_signed_in" };
  const parsed = Prefs.safeParse(prefs);
  if (!parsed.success) return { ok: false, error: "bad_request" };
  const { watchlistEmail, allocatedEmail } = parsed.data;

  await sql`
    insert into alert_prefs (user_id, watchlist_email, allocated_email)
    values (${user.id}, ${watchlistEmail ?? true}, ${allocatedEmail ?? false})
    on conflict (user_id) do update set
      watchlist_email = coalesce(${watchlistEmail ?? null}, alert_prefs.watchlist_email),
      allocated_email = coalesce(${allocatedEmail ?? null}, alert_prefs.allocated_email),
      updated_at = now()`;
  revalidatePath("/watchlist");
  return { ok: true };
}

const StoreIds = z.array(z.number().int().positive()).max(MAX_HOME_STORES);

/** Replace the user's home stores (used for "back at my store" alerts). */
export async function setHomeStores(storeIds: number[]) {
  const user = await currentUser();
  if (!user) return { ok: false, error: "not_signed_in" };
  const parsed = StoreIds.safeParse([...new Set(storeIds)]);
  if (!parsed.success) return { ok: false, error: "bad_request" };

  await sql.begin(async (tx) => {
    await tx`delete from user_stores where user_id = ${user.id}`;
    if (parsed.data.length > 0) {
      await tx`
        insert into user_stores (user_id, store_id)
        select ${user.id}, id from stores where id = any(${parsed.data}::int[])`;
    }
  });
  revalidatePath("/watchlist");
  return { ok: true };
}

const ProInterest = z.object({
  plan: z.enum(PRO_PLANS),
  features: z.array(z.enum(PRO_FEATURE_IDS)).max(PRO_FEATURE_IDS.length),
  email: z.string().trim().toLowerCase().email().max(254).optional(),
  source: z.enum(PRO_SOURCES),
  visitorId: z.string().regex(/^[\w-]{8,64}$/).nullish(),
});

/**
 * Pro fake door (/pro): someone said they'd pay. Saves (or updates) one row
 * per person: the account's email when signed in, else the one typed. Nothing
 * is charged and nothing is emailed. Test addresses and admins are saved but
 * marked, and not counted as events.
 */
export async function registerProInterest(input: {
  plan: string;
  features: string[];
  email?: string;
  source: string;
  visitorId?: string | null;
}) {
  const parsed = ProInterest.safeParse({ ...input, features: [...new Set(input.features)] });
  if (!parsed.success) return { ok: false as const, error: "Enter a valid email address." };
  const { plan, features, source, visitorId } = parsed.data;
  const user = await currentUser();
  const email = user?.email?.toLowerCase() ?? parsed.data.email;
  if (!email) return { ok: false as const, error: "Enter a valid email address." };
  const ip = clientIp(await headers());
  if (!(await withinLimit(`pro-interest-ip:${ip}`, 10, 3600))) {
    return { ok: false as const, error: "Too many tries. Try again in an hour." };
  }
  const test = isUntracked(user ?? { email });
  await sql`
    insert into pro_interest (user_id, email, plan, features, source, visitor_id, is_test)
    values (${user?.id ?? null}, ${email}, ${plan}, ${features}, ${source}, ${visitorId ?? null}, ${test})
    on conflict (lower(email)) do update set
      user_id = coalesce(excluded.user_id, pro_interest.user_id),
      plan = excluded.plan, features = excluded.features, updated_at = now()`;
  if (!test) await recordDiscoverEvent("pro_submit", `pro:${source}`, { visitorId, user });
  return { ok: true as const, email };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
}
