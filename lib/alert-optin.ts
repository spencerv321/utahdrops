import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * One-step alert signup for signed-out visitors: they type an email next to
 * "Email me the list", get a sign-in link, and the alert is on when they land
 * (app/alerts/confirm). No table: the link carries a short signed token bound
 * to that email and alert, so it can't be reused for another address and
 * expires after OPTIN_TTL_HOURS. Applying only ever turns an alert on.
 */
export const OPTIN_TTL_HOURS = 24;
export const OPTIN_KINDS = ["allocated"] as const;
export type OptInKind = (typeof OPTIN_KINDS)[number];

const isKind = (v: string): v is OptInKind => (OPTIN_KINDS as readonly string[]).includes(v);

/**
 * The signing key. Production reuses CRON_SECRET (server-only, already set on
 * Vercel), separated by the "alert-optin:v1" prefix in every signature.
 * Local and preview runs without one fall back to a fixed dev key.
 */
export function optInSecret(env: Record<string, string | undefined> = process.env): string | null {
  const key = env.ALERT_OPTIN_SECRET || env.CRON_SECRET;
  if (key) return key;
  return env.VERCEL_ENV === "production" ? null : "utahdrops-dev-optin";
}

function sign(secret: string, email: string, kind: OptInKind, exp: number): string {
  return createHmac("sha256", secret)
    .update(`alert-optin:v1|${email.trim().toLowerCase()}|${kind}|${exp}`)
    .digest("base64url");
}

/** A token for `email` to turn on `kind`, valid OPTIN_TTL_HOURS from `now`. */
export function createOptInToken(secret: string, email: string, kind: OptInKind, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + OPTIN_TTL_HOURS * 3600;
  return `${kind}.${exp}.${sign(secret, email, kind, exp)}`;
}

export type OptInCheck = { ok: true; kind: OptInKind } | { ok: false; reason: "invalid" | "expired" | "mismatch" };

/** Check a token against the signed-in account's email. */
export function checkOptInToken(secret: string, token: string | null, email: string | null | undefined, now = Date.now()): OptInCheck {
  const m = /^([a-z]+)\.(\d{9,11})\.([A-Za-z0-9_-]{43})$/.exec(token ?? "");
  if (!m || !isKind(m[1])) return { ok: false, reason: "invalid" };
  const kind = m[1];
  const exp = Number(m[2]);
  if (!email) return { ok: false, reason: "mismatch" };
  const want = Buffer.from(sign(secret, email, kind, exp));
  const got = Buffer.from(m[3]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false, reason: "mismatch" };
  if (exp * 1000 < now) return { ok: false, reason: "expired" };
  return { ok: true, kind };
}

/** Postal address for email footers, when set (EMAIL_POSTAL_ADDRESS). */
export function postalAddress(env: Record<string, string | undefined> = process.env): string | null {
  const v = env.EMAIL_POSTAL_ADDRESS?.trim();
  return v ? v : null;
}
