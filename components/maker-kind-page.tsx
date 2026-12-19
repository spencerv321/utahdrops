import type { Metadata } from "next";
import Link from "next/link";
import { checkedLabel } from "@/components/utah-101";
import { MakerKindNav, MakerRegionList } from "@/components/maker-list";
import {
  KIND_LABEL,
  MAKERS,
  MAKERS_CHECKED,
  MAKERS_PATH,
  MAKER_SOURCES,
  kindPath,
  makerPath,
  type MakerKind,
} from "@/lib/makers";
import { getMakerShelfCounts } from "@/lib/maker-products";
import { BARS_PATH } from "@/lib/bars";
import { CONTACT_EMAIL, SITE_NAME, SITE_URL } from "@/lib/config";

/** Lower-case plural for sentences: "breweries", "cideries and meaderies". */
const plural = (kind: MakerKind) => KIND_LABEL[kind].many.toLowerCase().replace(" & ", " and ");

export function makerKindMetadata(kind: MakerKind): Metadata {
  const n = MAKERS.filter((m) => m.kinds.includes(kind)).length;
  const label = KIND_LABEL[kind].many;
  const title = `Utah ${label}: All ${n}, With Tasting Rooms, Bottles to Go & What Locals Say`;
  const description = `All of Utah's ${plural(kind)} on DABS's Proudly Utah list, plus licensed ones it leaves out: what they make, whether you can visit, bottles to go, local press, and their bottles in state liquor stores.`;
  return {
    title,
    description,
    alternates: { canonical: kindPath(kind) },
    openGraph: { siteName: SITE_NAME, title: `Utah ${plural(kind)}`, description, url: kindPath(kind) },
    twitter: { card: "summary_large_image", title: `Utah ${plural(kind)}`, description },
  };
}

export async function MakerKindPage({ kind }: { kind: MakerKind }) {
  const counts = await getMakerShelfCounts().catch(() => new Map<string, number>());
  const makers = MAKERS.filter((m) => m.kinds.includes(kind));
  const listed = makers.filter((m) => m.dabs.some((d) => d.kind === kind)).length;
  const onShelves = makers.filter((m) => (counts.get(m.slug) ?? 0) > 0).length;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(kind, makers)).replace(/</g, "\\u003c") }}
      />
      <div className="space-y-12 pt-2 sm:pt-6">
        <header className="max-w-3xl space-y-3">
          <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
            <Link prefetch={false} href={MAKERS_PATH} className="hover:text-foreground">
              Utah makers
            </Link>
            <span aria-hidden> / </span>
            <span className="text-foreground">{KIND_LABEL[kind].many}</span>
          </nav>
          <p className="kicker text-primary">Utah makers</p>
          <h1 className="text-5xl leading-[0.95] sm:text-7xl">
            Utah <span className="italic text-primary">{plural(kind)}</span>
          </h1>
          <p className="max-w-prose text-[17px] leading-relaxed text-muted-foreground">
            {makers.length} {plural(kind)}: {listed} on DABS&apos;s{" "}
            <a href={MAKER_SOURCES.dabsProudlyUtah.url} rel="noopener" className="underline underline-offset-4">
              Proudly Utah
            </a>{" "}
            list
            {makers.length > listed ? `, and ${makers.length - listed} more that hold a DABS license but aren't on it` : ""}.
            Each has its own page: what they make, whether you can visit, whether they sell bottles to go, what
            locals say, and their bottles in state liquor stores. Every fact is sourced.
          </p>
          {onShelves > 0 ? (
            <p className="text-sm text-subtle-foreground">
              {onShelves} of them had bottles on state store shelves at the latest catalog check.
            </p>
          ) : null}
        </header>

        <MakerKindNav active={kind} />

        <MakerRegionList makers={makers} counts={counts} />

        <p className="max-w-3xl text-sm text-subtle-foreground">
          Sources read {checkedLabel(MAKERS_CHECKED)}. &ldquo;Bottles in state stores&rdquo; counts listings on a store
          shelf statewide at the latest catalog check. Looking for a place to drink instead? See{" "}
          <Link prefetch={false} href={BARS_PATH} className="underline underline-offset-4">
            bars &amp; taverns by town
          </Link>
          . Utah Drops is independent and isn&apos;t affiliated with DABS or any maker. Corrections are welcome at{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </div>
    </>
  );
}

function jsonLd(kind: MakerKind, makers: typeof MAKERS) {
  const url = `${SITE_URL}${kindPath(kind)}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Utah makers", item: `${SITE_URL}${MAKERS_PATH}` },
        { "@type": "ListItem", position: 2, name: KIND_LABEL[kind].many, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `Utah ${plural(kind)}`,
      url,
      itemListElement: makers.map((m, i) => ({ "@type": "ListItem", position: i + 1, name: m.name, url: `${SITE_URL}${makerPath(m.slug)}` })),
    },
  ];
}
