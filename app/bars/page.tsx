import type { Metadata } from "next";
import Link from "next/link";
import { checkedLabel } from "@/components/utah-101";
import { BarItem, BarRules, BarSources, Chip, Ref, barNotes, groupBy } from "@/components/bars";
import { BAR_GROUPS, BARS_PATH, barTownPath, barTowns, groupOfType, townSlug, type BarGroupKey } from "@/lib/bars";
import { getBars } from "@/lib/bars-query";

// Reads the licensees table (refreshed weekly).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Utah Bars & Taverns: Every Licensed Bar, Tavern and Beer Venue",
  description:
    "Every bar, tavern, beer-only venue and airport lounge DABS licenses in Utah, by county and town, with what each license means: 21+, food rules, beer only and hours.",
  alternates: { canonical: BARS_PATH },
  openGraph: {
    title: "Bars & taverns in Utah",
    description: "Every licensed bar, tavern and beer venue, with the house rules each license type sets.",
    url: BARS_PATH,
  },
};

type Props = { searchParams: Promise<{ type?: string; county?: string; q?: string }> };

export default async function BarsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const { rows, pulledAt } = await getBars();
  const type = BAR_GROUPS.some((g) => g.key === sp.type) ? (sp.type as BarGroupKey) : null;
  const counties = [...new Set(rows.map((r) => r.county).filter(Boolean) as string[])].sort();
  const county = counties.includes(sp.county ?? "") ? sp.county! : null;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 60);
  const shown = rows.filter(
    (r) =>
      (!type || groupOfType(r.type)?.key === type) &&
      (!county || r.county === county) &&
      (!q || `${r.business_name} ${r.city ?? ""} ${r.address ?? ""}`.toLowerCase().includes(q))
  );
  const notes = barNotes();
  const towns = barTowns(rows);
  const townSlugs = new Set(towns.map((t) => t.slug));
  const byPlace = groupBy(shown, (r) => `${r.county ?? "Unknown county"}|${r.city ?? ""}`);
  const href = (p: { type?: string | null; county?: string | null }) => {
    const u = new URLSearchParams();
    const t = p.type === undefined ? type : p.type;
    const c = p.county === undefined ? county : p.county;
    if (t) u.set("type", t);
    if (c) u.set("county", c);
    if (q) u.set("q", q);
    const s = u.toString();
    return s ? `${BARS_PATH}?${s}` : BARS_PATH;
  };

  return (
    <div className="space-y-10 pt-2 sm:pt-6">
      <header className="max-w-3xl space-y-3">
        <p className="kicker text-primary">Where to drink</p>
        <h1 className="text-5xl leading-[0.95] sm:text-7xl">
          Bars &amp; taverns <span className="italic text-primary">in Utah</span>
        </h1>
        <p className="max-w-prose text-[17px] leading-relaxed text-muted-foreground">
          Every bar, tavern, beer-only venue and airport lounge that DABS currently licenses
          <Ref n={notes.get("licenseeList")!} />, by county and town. In Utah the license decides the house rules
          (who gets in, whether you need to eat, beer only or a full bar), so each type&apos;s rules are below.
          Restaurants aren&apos;t listed: they can only serve you if you&apos;re dining.
        </p>
        <p className="text-sm text-subtle-foreground">
          {rows.length.toLocaleString()} licenses
          {pulledAt ? ` · DABS list read ${checkedLabel(pulledAt.toISOString().slice(0, 10))}` : ""} · refreshed weekly
        </p>
      </header>

      <section aria-labelledby="rules-title" className="space-y-4">
        <h2 id="rules-title" className="sr-only">
          House rules by license type
        </h2>
        <BarRules groups={BAR_GROUPS} notes={notes} />
      </section>

      <section aria-labelledby="towns-title" className="space-y-3">
        <h2 id="towns-title" className="font-display text-[2rem] leading-none sm:text-4xl">
          By town
        </h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-[15px]">
          {towns.map((t) => (
            <li key={t.slug}>
              <Link prefetch={false} href={barTownPath(t.slug)} className="underline decoration-border underline-offset-4 hover:decoration-primary">
                {t.city}
              </Link>{" "}
              <span className="text-subtle-foreground tabular-nums">{t.n}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="list-title" className="space-y-4">
        <h2 id="list-title" className="font-display text-[2rem] leading-none sm:text-4xl">
          The list
        </h2>
        <nav aria-label="Filter by type" className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          <Chip href={href({ type: null })} active={!type} label="All" n={rows.filter((r) => !county || r.county === county).length} />
          {BAR_GROUPS.map((g) => (
            <Chip
              key={g.key}
              href={href({ type: g.key })}
              active={type === g.key}
              label={g.label}
              n={rows.filter((r) => groupOfType(r.type)?.key === g.key && (!county || r.county === county)).length}
            />
          ))}
        </nav>
        <form action={BARS_PATH} className="flex flex-col gap-2 sm:flex-row">
          {type ? <input type="hidden" name="type" value={type} /> : null}
          <select
            name="county"
            defaultValue={county ?? ""}
            aria-label="County"
            className="h-12 rounded-md border border-input bg-raised px-3 text-[15px] sm:w-56"
          >
            <option value="">All counties</option>
            {counties.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            name="q"
            defaultValue={q}
            placeholder="Name or town"
            aria-label="Name or town"
            className="h-12 w-full rounded-md border border-input bg-raised px-3 text-[15px] sm:flex-1"
          />
          <button type="submit" className="h-12 rounded-md border border-input px-5 text-[15px] hover:border-primary">
            Show
          </button>
        </form>

        <p className="text-sm text-subtle-foreground" aria-live="polite">
          {shown.length.toLocaleString()} {shown.length === 1 ? "place" : "places"}
        </p>

        {[...byPlace].map(([key, list]) => {
          const [cty, city] = key.split("|");
          return (
            <section key={key} className="space-y-1">
              <h3 className="kicker pt-3 text-muted-foreground">
                {city && townSlugs.has(townSlug(city)) ? (
                  <Link prefetch={false} href={barTownPath(townSlug(city))} className="underline underline-offset-4 hover:text-foreground">
                    {city}
                  </Link>
                ) : (
                  city
                )}
                {city ? " · " : ""}
                {cty}
              </h3>
              <ul className="divide-y border-y">
                {list.map((r) => (
                  <BarItem key={r.license_number} r={r} />
                ))}
              </ul>
            </section>
          );
        })}
      </section>

      <BarSources />
    </div>
  );
}
