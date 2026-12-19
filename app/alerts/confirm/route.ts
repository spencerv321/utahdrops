import { type NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/supabase/server";
import { checkOptInToken, optInSecret } from "@/lib/alert-optin";
import { safePath } from "@/lib/auth-next";
import { SITE_URL } from "@/lib/config";

/**
 * Where a one-step alert signup link lands after /auth/confirm has signed the
 * visitor in: turn on the alert they asked for, for the email the link was
 * made for, then go back to the page they signed up on. Safe to hit again:
 * it only ever turns the alert on, never off.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const token = params.get("t");
  const back = safePath(params.get("next") ?? "/drops", [request.nextUrl.origin, new URL(SITE_URL).origin]);
  const land = (status: string) => {
    const url = new URL(back, request.url);
    url.searchParams.set("alerts", status);
    return NextResponse.redirect(url);
  };

  const user = await getCurrentUser();
  if (!user) {
    // Link opened where the session didn't stick: offer a fresh sign-in back here.
    const here = `/alerts/confirm?${new URLSearchParams({ t: token ?? "", next: back })}`;
    return NextResponse.redirect(new URL(`/login?error=link&next=${encodeURIComponent(here)}`, request.url));
  }

  const secret = optInSecret();
  const check = secret ? checkOptInToken(secret, token, user.email) : ({ ok: false, reason: "invalid" } as const);
  if (!check.ok) return land(check.reason);

  try {
    await sql`
      insert into alert_prefs (user_id, watchlist_email, allocated_email)
      values (${user.id}, true, true)
      on conflict (user_id) do update set allocated_email = true, updated_at = now()`;
  } catch (err) {
    console.error("alert opt-in failed", err);
    return land("failed");
  }
  revalidatePath("/watchlist");
  revalidatePath("/drops");
  return land("on");
}
