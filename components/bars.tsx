import Link from "next/link";
import { MapPin } from "lucide-react";
import { BAR_GROUPS, barSources, groupOfType, type BarClaim, type BarGroup } from "@/lib/bars";
import { makerAt, type BarRow } from "@/lib/bars-query";
import { displayName } from "@/lib/licensees";
import { makerPath } from "@/lib/makers";
import { articlePath } from "@/lib/utah-101";
import { CONTACT_EMAIL } from "@/lib/config";
import { cn } from "@/lib/utils";

/** Footnote numbers for a page that shows these groups' rules. */
export function barNotes(groups: BarGroup[] = BAR_GROUPS): Map<string, number> {
  return new Map(barSources(groups).map((s, i) => [s.id, i + 1]));
}

/** One card per license type: the house rules it sets, cited. */
export function BarRules({ groups, notes }: { groups: BarGroup[]; notes: Map<string, number> }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {groups.map((g) => (
          <div key={g.key} className="rounded-lg border bg-card p-4">
            <p className="font-display text-2xl leading-none">{g.label}</p>
            <ul className="mt-2 space-y-1 text-[15px] leading-relaxed">
              {g.rules.map((r, i) => (
                <li key={i}>
                  <Claim c={r} notes={notes} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        More on hours, pours and ID in{" "}
        <Link prefetch={false} href={articlePath("bars-and-restaurants")} className="underline underline-offset-4">
          Utah 101: bars &amp; restaurants
        </Link>
        .
      </p>
    </>
  );
}

export function BarSources({ groups = BAR_GROUPS }: { groups?: BarGroup[] }) {
  return (
    <section aria-labelledby="sources-title" className="max-w-3xl space-y-3 border-t pt-6">
      <h2 id="sources-title" className="font-display text-3xl leading-none">
        Sources
      </h2>
      <p className="text-sm text-muted-foreground">
        The list is DABS&apos;s own license data, read weekly; a license on it means the place may serve, not that
        it&apos;s open or good. Names and addresses are as DABS has them. House rules come from DABS and the Utah Code
        (checked with Utah 101). Corrections:{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4">
          {CONTACT_EMAIL}
        </a>
        .
      </p>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground marker:text-subtle-foreground">
        {barSources(groups).map(({ id, source: s }, i) => (
          <li key={id} id={`source-${i + 1}`} className="scroll-mt-20">
            <a href={s.url} rel="noopener" className="text-foreground underline decoration-border underline-offset-4 hover:decoration-primary">
              {s.title}
            </a>
            {" · "}
            {s.publisher}
            {s.date ? `, ${s.date}` : ""}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function BarItem({ r }: { r: BarRow }) {
  const maker = makerAt(r);
  const year = r.original_issue_date?.slice(0, 4);
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-[16px] font-medium">{displayName(r.business_name)}</span>
          {r.new_this_month ? <span className="text-[12px] font-medium text-success">New this month</span> : null}
        </span>
        <span className="block text-[13px] text-subtle-foreground">
          {groupOfType(r.type)?.one ?? r.type}
          {r.type === "Licensed as a Bar (LB)" ? " (DABS: “Licensed as a Bar”)" : ""}
          {year ? ` · licensed since ${year}` : ""}
          {maker ? (
            <>
              {" · "}
              <Link prefetch={false} href={makerPath(maker.slug)} className="underline underline-offset-4">
                Utah maker: {maker.name}
              </Link>
            </>
          ) : null}
        </span>
        {r.address ? <span className="block text-[13px] text-muted-foreground">{r.address}</span> : null}
      </span>
      {r.address ? (
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.business_name}, ${r.address}`)}`}
          rel="noopener"
          aria-label={`Map: ${displayName(r.business_name)}`}
          className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground"
        >
          <MapPin className="size-4" aria-hidden />
        </a>
      ) : null}
    </li>
  );
}

export function Claim({ c, notes }: { c: BarClaim; notes: Map<string, number> }) {
  return (
    <>
      {c.t}
      {c.s.map((id) => (
        <Ref key={id} n={notes.get(id)!} />
      ))}
    </>
  );
}

export function Ref({ n }: { n: number }) {
  return (
    <sup className="ml-0.5 text-[0.7em]">
      <a href={`#source-${n}`} aria-label={`Source ${n}`} className="text-primary no-underline hover:underline">
        [{n}]
      </a>
    </sup>
  );
}

export function Chip({ href, active, label, n }: { href: string; active: boolean; label: string; n: number }) {
  return (
    <Link
      prefetch={false}
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-2 rounded-md border px-3.5 text-sm transition-colors",
        active ? "border-primary bg-primary/12" : "border-border hover:border-input"
      )}
    >
      {label}
      <span className="text-subtle-foreground tabular-nums">{n}</span>
    </Link>
  );
}

export function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const list = m.get(k);
    if (list) list.push(it);
    else m.set(k, [it]);
  }
  return m;
}
