import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { checkedLabel } from "@/components/utah-101";
import { MakerKindNav, MakerRegionList } from "@/components/maker-list";
import { KIND_LABEL, KIND_ORDER, MAKERS, MAKERS_CHECKED, MAKERS_PATH, MAKER_SOURCES, kindPath, type MakerKind } from "@/lib/makers";
import { getMakerShelfCounts } from "@/lib/maker-products";
import { CONTACT_EMAIL } from "@/lib/config";

// Shelf counts are live.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Utah Breweries, Distilleries, Wineries & Cideries: The Makers Directory",
  description:
    "Every Utah brewery, distillery, winery and cidery on DABS's Proudly Utah list: what they make, taprooms and tasting rooms, bottles to go, what locals say, and their bottles in state liquor stores.",
  alternates: { canonical: MAKERS_PATH },
  openGraph: {
    title: "Utah makers: breweries, distilleries, wineries & cideries",
    description: "Every local maker on DABS's Proudly Utah list, with sourced facts and their bottles in state stores.",
    url: MAKERS_PATH,
  },
};

type Props = { searchParams: Promise<{ kind?: string }> };

export default async function MakersIndex({ searchParams }: Props) {
  const { kind: kindParam } = await searchParams;
  // The old ?kind= filter is now a page per type.
  if (KIND_ORDER.includes(kindParam as MakerKind)) permanentRedirect(kindPath(kindParam as MakerKind));
  const counts = await getMakerShelfCounts().catch(() => new Map<string, number>());
  const listings = MAKERS.flatMap((m) => m.dabs);
  const licensedOnly = MAKERS.filter((m) => m.dabs.length === 0).length;

  return (
    <div className="space-y-12 pt-2 sm:pt-6">
      <header className="max-w-3xl space-y-3">
        <p className="kicker text-primary">Utah makers</p>
        <h1 className="text-5xl leading-[0.95] sm:text-7xl">
          Made <span className="italic text-primary">in Utah</span>
        </h1>
        <p className="max-w-prose text-[17px] leading-relaxed text-muted-foreground">
          Every brewery, distillery, winery and cidery on DABS&apos;s{" "}
          <a href={MAKER_SOURCES.dabsProudlyUtah.url} rel="noopener" className="underline underline-offset-4">
            Proudly Utah
          </a>{" "}
          list, plus licensed makers that list leaves out: what they make, whether you can visit, whether they sell
          bottles to go, what locals say, and which of their bottles are on state store shelves near you. Every fact
          is sourced.
        </p>
      </header>

      <MakerKindNav active={null} />

      <MakerRegionList makers={MAKERS} counts={counts} />

      <p className="max-w-3xl text-sm text-subtle-foreground">
        DABS lists {listings.length} makers ({KIND_ORDER.map((k) => `${listings.filter((d) => d.kind === k).length} ${KIND_LABEL[k].many.toLowerCase()}`).join(", ")}
        ) on Proudly Utah; a few are one business listed twice, so they share a page here.
        {licensedOnly > 0
          ? ` ${licensedOnly} more hold a DABS manufacturing license but aren't on that list; we found them in DABS's license list.`
          : ""}{" "}
        Sources read {checkedLabel(MAKERS_CHECKED)}.
        &ldquo;Bottles in state stores&rdquo; counts listings on a store shelf statewide at the latest catalog check.
        Utah Drops is independent and isn&apos;t affiliated with DABS or any maker. Corrections are welcome at{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4">
          {CONTACT_EMAIL}
        </a>
        .
      </p>
    </div>
  );
}
