import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/supabase/server";
import { ProInterest } from "@/components/pro-interest";
import { MAX_HOME_STORES } from "@/lib/config";
import { PRO, PRO_FEATURES, proSource } from "@/lib/pro";

export const dynamic = "force-dynamic";

// A demand test, not a product: kept out of search results and the sitemap.
export const metadata: Metadata = {
  title: "Utah Drops Pro for bourbon hunters",
  description: "Store restock history, more stores, whole-line watches and allocated alerts sorted for you.",
  robots: { index: false, follow: false },
};

export default async function ProPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const user = await getCurrentUser().catch(() => null);

  return (
    <div className="max-w-3xl space-y-10 pt-2 sm:pt-6">
      <header className="space-y-3">
        <p className="kicker text-muted-foreground">For bourbon hunters</p>
        <h1 className="text-5xl leading-[0.95] sm:text-6xl">Utah Drops Pro</h1>
        <p className="max-w-prose text-[17px] leading-relaxed text-muted-foreground">
          Utah Drops stays free: search, watches, store counts and alerts. Pro would add tools for people chasing
          allocated bourbon across the state.
        </p>
        <p className="max-w-prose border-l-2 border-primary pl-3 text-[15px] leading-relaxed">
          Pro isn&apos;t open yet. We&apos;ll build it if enough people want it. Tell us what you&apos;d pay and what
          you&apos;d use. Nothing is charged.
        </p>
      </header>

      <section aria-labelledby="pro-features" className="space-y-4">
        <h2 id="pro-features" className="font-display text-[2rem] leading-none sm:text-4xl">
          What Pro would add
        </h2>
        <ul className="divide-y border-y">
          {PRO_FEATURES.map((f) => (
            <li key={f.id} className="space-y-1 py-4">
              <p className="text-[17px] font-medium">{f.title}</p>
              <p className="text-[15px] leading-relaxed text-muted-foreground">
                {f.id === "stores" ? `${f.body} Free accounts get ${MAX_HOME_STORES}.` : f.body}
              </p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">
          Like the free site, every store count would show when we checked it.
        </p>
      </section>

      <section aria-labelledby="pro-price" className="space-y-4">
        <h2 id="pro-price" className="font-display text-[2rem] leading-none sm:text-4xl">
          ${PRO.yearly} a year, or ${PRO.monthly} a month
        </h2>
        <ProInterest source={proSource(from)} signedInEmail={user?.email ?? null} />
      </section>

      {user ? (
        <p className="text-sm text-muted-foreground">
          <Link prefetch={false} href="/watchlist" className="text-foreground underline underline-offset-4">
            Back to your watchlist
          </Link>
        </p>
      ) : null}
    </div>
  );
}
