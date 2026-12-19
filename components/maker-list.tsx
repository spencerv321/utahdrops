import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  KIND_LABEL,
  KIND_ORDER,
  MAKERS,
  MAKERS_PATH,
  REGIONS,
  citiesLabel,
  kindPath,
  kindsLabel,
  makerPath,
  regionOf,
  type Maker,
  type MakerKind,
} from "@/lib/makers";
import { cn } from "@/lib/utils";

/** "All · Breweries · Distilleries …" links; each type has its own page. */
export function MakerKindNav({ active }: { active: MakerKind | null }) {
  return (
    <nav aria-label="Makers by type" className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
      <KindLink href={MAKERS_PATH} active={active === null} label="All" n={MAKERS.length} />
      {KIND_ORDER.map((k) => (
        <KindLink
          key={k}
          href={kindPath(k)}
          active={active === k}
          label={KIND_LABEL[k].many}
          n={MAKERS.filter((m) => m.kinds.includes(k)).length}
        />
      ))}
    </nav>
  );
}

/** Makers grouped by region, with their statewide shelf counts. */
export function MakerRegionList({ makers, counts }: { makers: Maker[]; counts: Map<string, number> }) {
  return (
    <>
      {REGIONS.map((r) => {
        const inRegion = makers.filter((m) => regionOf(m) === r.key);
        if (inRegion.length === 0) return null;
        return (
          <section key={r.key} aria-labelledby={`region-${r.key}`} className="max-w-3xl space-y-3">
            <h2 id={`region-${r.key}`} className="font-display text-[2rem] leading-none sm:text-4xl">
              {r.label}
            </h2>
            <ul className="divide-y border-y">
              {inRegion.map((m) => {
                const n = counts.get(m.slug) ?? 0;
                return (
                  <li key={m.slug}>
                    <Link prefetch={false} href={makerPath(m.slug)} className="group flex gap-4 py-4">
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg font-medium leading-snug group-hover:text-primary">{m.name}</span>
                        <span className="block text-[13px] text-subtle-foreground">
                          {kindsLabel(m.kinds)} · {citiesLabel(m)}
                          {n > 0 ? (
                            <span className="text-success">
                              {" "}
                              · {n} {n === 1 ? "bottle" : "bottles"} in state stores
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-1 block text-[15px] text-muted-foreground">{m.summary.t}</span>
                      </span>
                      <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function KindLink({ href, active, label, n }: { href: string; active: boolean; label: string; n: number }) {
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
