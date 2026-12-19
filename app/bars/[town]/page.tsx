import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { checkedLabel } from "@/components/utah-101";
import { BarItem, BarRules, BarSources, Ref, barNotes } from "@/components/bars";
import { BAR_GROUPS, BARS_PATH, barTownPath, barTowns, groupOfType, townSlug, type BarTown } from "@/lib/bars";
import { getBars, type BarRow } from "@/lib/bars-query";
import { MAKERS, kindsLabel, makerPath } from "@/lib/makers";
import { SITE_NAME, SITE_URL } from "@/lib/config";

// Reads the licensees table (refreshed weekly).
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ town: string }> };

async function load(slug: string): Promise<{ town: BarTown; rows: BarRow[]; towns: BarTown[]; pulledAt: Date | null } | null> {
  const { rows, pulledAt } = await getBars();
  const towns = barTowns(rows);
  const town = towns.find((t) => t.slug === slug);
  if (!town) return null;
  return { town, rows: rows.filter((r) => r.city && townSlug(r.city) === slug), towns, pulledAt };
}

/** "12 bars, 3 taverns and 2 beer-only venues" from the groups present. */
function countsLine(rows: BarRow[]): string {
  const parts = BAR_GROUPS.map((g) => {
    const n = rows.filter((r) => groupOfType(r.type)?.key === g.key).length;
    if (n === 0) return null;
    const word = n === 1 ? g.one.toLowerCase() : g.label.toLowerCase();
    return `${n} ${word}`;
  }).filter((p): p is string => p != null);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load((await params).town);
  if (!data) return { title: "Not found" };
  const { town, rows } = data;
  const path = barTownPath(town.slug);
  const title = `Bars in ${town.city}, Utah: ${town.n} Licensed Bars, Taverns & Beer Venues`;
  const description = `Every bar, tavern and beer venue DABS licenses in ${town.city}, Utah (${countsLine(rows)}), with the house rules each license sets: 21+, food, beer only and hours.`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { siteName: SITE_NAME, title: `Bars & taverns in ${town.city}, Utah`, description, url: path },
    twitter: { card: "summary_large_image", title: `Bars & taverns in ${town.city}, Utah`, description },
  };
}

export default async function BarTownPage({ params }: Props) {
  const data = await load((await params).town);
  if (!data) notFound();
  const { town, rows, towns, pulledAt } = data;

  const groups = BAR_GROUPS.filter((g) => rows.some((r) => groupOfType(r.type)?.key === g.key));
  const notes = barNotes(groups);
  const makers = MAKERS.filter((m) => m.places.some((p) => p.city === town.city));
  const nearby = towns.filter((t) => t.slug !== town.slug && t.counties.some((c) => town.counties.includes(c)));
  const countyLabel = town.counties.join(" and ");

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(town)).replace(/</g, "\\u003c") }}
      />
      <div className="space-y-10 pt-2 sm:pt-6">
        <header className="max-w-3xl space-y-3">
          <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
            <Link prefetch={false} href={BARS_PATH} className="hover:text-foreground">
              Bars &amp; taverns
            </Link>
            <span aria-hidden> / </span>
            <span className="text-foreground">{town.city}</span>
          </nav>
          <p className="kicker text-primary">{countyLabel}</p>
          <h1 className="text-5xl leading-[0.95] sm:text-7xl">
            Bars &amp; taverns <span className="italic text-primary">in {town.city}</span>
          </h1>
          <p className="max-w-prose text-[17px] leading-relaxed text-muted-foreground">
            DABS currently licenses {countsLine(rows)} in {town.city}
            <Ref n={notes.get("licenseeList")!} />. In Utah the license decides the house rules (who gets in, whether
            you need to eat, beer only or a full bar), so each type&apos;s rules are below. Restaurants aren&apos;t
            listed: they can only serve you if you&apos;re dining.
          </p>
          <p className="text-sm text-subtle-foreground">
            {town.n} {town.n === 1 ? "license" : "licenses"}
            {pulledAt ? ` · DABS list read ${checkedLabel(pulledAt.toISOString().slice(0, 10))}` : ""} · refreshed weekly
          </p>
        </header>

        {groups.map((g) => {
          const list = rows.filter((r) => groupOfType(r.type)?.key === g.key);
          return (
            <section key={g.key} aria-labelledby={`list-${g.key}`} className="max-w-3xl space-y-2">
              <h2 id={`list-${g.key}`} className="font-display text-[2rem] leading-none sm:text-4xl">
                {g.label} <span className="text-subtle-foreground tabular-nums">{list.length}</span>
              </h2>
              <p className="text-sm text-muted-foreground">{g.short}</p>
              <ul className="divide-y border-y">
                {list.map((r) => (
                  <BarItem key={r.license_number} r={r} />
                ))}
              </ul>
            </section>
          );
        })}

        <section aria-labelledby="rules-title" className="space-y-4">
          <h2 id="rules-title" className="font-display text-[2rem] leading-none sm:text-4xl">
            House rules by license
          </h2>
          <BarRules groups={groups} notes={notes} />
        </section>

        {makers.length > 0 ? (
          <section aria-labelledby="makers-title" className="max-w-3xl space-y-3">
            <h2 id="makers-title" className="font-display text-[2rem] leading-none sm:text-4xl">
              Made in {town.city}
            </h2>
            <ul className="divide-y border-y">
              {makers.map((m) => (
                <li key={m.slug} className="py-3">
                  <Link prefetch={false} href={makerPath(m.slug)} className="text-[16px] font-medium underline-offset-4 hover:underline">
                    {m.name}
                  </Link>
                  <span className="block text-[13px] text-subtle-foreground">{kindsLabel(m.kinds)}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {nearby.length > 0 ? (
          <section aria-labelledby="nearby-title" className="max-w-3xl space-y-3">
            <h2 id="nearby-title" className="font-display text-[2rem] leading-none sm:text-4xl">
              Elsewhere in {countyLabel}
            </h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-2 text-[15px]">
              {nearby.map((t) => (
                <li key={t.slug}>
                  <Link prefetch={false} href={barTownPath(t.slug)} className="underline decoration-border underline-offset-4 hover:decoration-primary">
                    {t.city}
                  </Link>{" "}
                  <span className="text-subtle-foreground tabular-nums">{t.n}</span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">
              <Link prefetch={false} href={BARS_PATH} className="underline underline-offset-4">
                Every town in Utah
              </Link>
            </p>
          </section>
        ) : null}

        <BarSources groups={groups} />
      </div>
    </>
  );
}

function jsonLd(town: BarTown) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Bars & taverns in Utah", item: `${SITE_URL}${BARS_PATH}` },
      { "@type": "ListItem", position: 2, name: town.city, item: `${SITE_URL}${barTownPath(town.slug)}` },
    ],
  };
}
