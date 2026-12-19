import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getProduct,
  getProductEvents,
  getProductHistory,
  getProductRarity,
  getStoreAvailability,
  getUserStoreIds,
  getWatchedSet,
  type EventRow,
  type SnapshotPoint,
} from "@/lib/queries";
import { getCurrentUser } from "@/lib/supabase/server";
import { intentEmail } from "@/lib/watch-intent";
import { sql } from "@/lib/db";
import { StockChart } from "@/components/stock-chart";
import { WatchButton } from "@/components/watch-button";
import { ShareButton } from "@/components/share-button";
import { StoreAvailability, type HomeStore } from "@/components/store-availability";
import { RarityCard } from "@/components/rarity-card";
import { CheckDabsButton } from "@/components/check-dabs-button";
import { ProLink } from "@/components/pro-link";
import { isHuntBottle } from "@/lib/pro";
import { LocalAnswerCard } from "@/components/local-answer";
import { localAnswer, wantsLiveCheck } from "@/lib/local-availability";
import { getArea, getAreaOptions } from "@/lib/area-server";
import {
  categoryLabel,
  formatAsOf,
  formatPrice,
  formatQty,
  listingNote,
  productKind,
  productTitle,
  sizeLabel,
  storeLabel,
  unitWord,
  whenLabel,
} from "@/lib/format";
import { BottlePhoto } from "@/components/bottle-photo";
import { bottleDescription } from "@/lib/bottle-notes";
import { DABS_LOCATOR_URL, SITE_URL, STATUS_INFO, STATUS_LABELS, WATCH_REFRESH_NOTE, isFreshStoreCheck } from "@/lib/config";
import { noneStatewideSince } from "@/lib/store-freshness";
import { makerForProduct, makerPath } from "@/lib/makers";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ csc: string }>;
  searchParams: Promise<{ watch?: string; store?: string; intent?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { csc } = await params;
  const product = await getProduct(csc);
  if (!product) return { title: "Not found" };
  return {
    title: `${productTitle(product.name, product.size_ml)} ${sizeLabel(product.size_ml)} — price & where to find it`,
    description: `Price, stock at Utah state liquor stores, and price history for ${productTitle(product.name, product.size_ml)} ${sizeLabel(product.size_ml)} (DABS ${csc}).`,
    alternates: { canonical: `/product/${csc}` },
  };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { csc } = await params;
  const { watch: watchResult, store: storeResult, intent } = await searchParams;
  const [product, history, stores, events, user, rarity, area, areas] = await Promise.all([
    getProduct(csc),
    getProductHistory(csc),
    getStoreAvailability(csc),
    getProductEvents(csc),
    getCurrentUser(),
    getProductRarity(csc),
    getArea(),
    getAreaOptions(),
  ]);
  if (!product) notFound();

  const [watchedSet, homeIds, watchEmailOn, requestedFor] = await Promise.all([
    getWatchedSet(user?.id, [csc]),
    getUserStoreIds(user?.id),
    user
      ? (sql`select watchlist_email from alert_prefs where user_id = ${user.id}` as unknown as Promise<
          { watchlist_email: boolean }[]
        >).then((r) => r[0]?.watchlist_email ?? true)
      : Promise.resolve(true),
    user && watchResult === "mismatch" ? intentEmail(intent) : Promise.resolve(null),
  ]);
  const homeStores =
    homeIds.length > 0
      ? ((await sql`select id, name, city from stores where id = any(${homeIds})`) as unknown as HomeStore[])
      : [];

  const name = productTitle(product.name, product.size_ml);
  const maker = makerForProduct(product);
  const unit = { one: unitWord(product.category, product.size_ml, 1), many: unitWord(product.category, product.size_ml, 2) };
  const storeAsOf = stores.reduce<Date | null>(
    (latest, s) => (!latest || s.scraped_at > latest ? s.scraped_at : latest),
    null
  );
  // Store-by-store checks older than a week aren't shown as current anywhere.
  const storesFresh = isFreshStoreCheck(storeAsOf);
  // The catalog pass is usually newer than the store check: it can disprove
  // store counts (none statewide now, or fewer than a store had), never confirm them.
  const statewide = { qty: product.store_qty, at: product.last_seen };
  const soldOutSince = storesFresh && noneStatewideSince(statewide, storeAsOf);
  const storeRows = stores.map((s) => ({
    store_id: s.store_id,
    name: s.name,
    address: s.address,
    city: s.city,
    phone: s.phone,
    lat: s.lat,
    lng: s.lng,
    qty: s.qty,
    is_club: s.is_club,
  }));
  // DABS flags some products in stock with nothing on store shelves (warehouse only).
  const onShelves = product.in_stock && (product.store_qty ?? 0) > 0;
  const note = listingNote(product.status);
  // Bottles DABS releases by drawing aren't "gone for good" when unlisted.
  const drawingRelease = !!rarity?.evidence.some((e) => e.startsWith("DABS drawing"));
  // The one-glance answer for the chosen area (lib/local-availability.ts).
  const local = localAnswer({
    area,
    stores: storeRows,
    checkedAt: storeAsOf,
    statewide: { qty: onShelves ? product.store_qty : 0, at: product.last_seen },
    delisted: !!product.delisted_at,
    drawing: drawingRelease,
  });
  const watched = watchedSet.has(csc);

  const about = bottleDescription(csc, product.description);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: productTitle(product.name, product.size_ml),
    sku: product.csc,
    category: product.category ?? undefined,
    description: about?.text,
    url: `${SITE_URL}/product/${product.csc}`,
    ...(product.current_price
      ? {
          offers: {
            "@type": "Offer",
            price: Number(product.current_price).toFixed(2),
            priceCurrency: "USD",
            availability: product.in_stock
              ? "https://schema.org/InStock"
              : product.delisted_at
                ? "https://schema.org/Discontinued"
                : "https://schema.org/OutOfStock",
            seller: { "@type": "Organization", name: "Utah DABS" },
          },
        }
      : {}),
  };

  return (
    <div className="space-y-8 pt-2 sm:space-y-10 sm:pt-6">
      {user && watchResult ? (
        <WatchConfirmation
          result={watchResult}
          storeResult={storeResult}
          name={name}
          watching={watched}
          email={user.email ?? null}
          homeStores={homeStores}
          emailsOn={watchEmailOn}
          requestedFor={requestedFor}
        />
      ) : null}
      <script
        type="application/ld+json"
        // Escape "<" so product text can never close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      {/*
        Is this the right bottle, and what does it cost? Then: is it near me?
        Phone order is header, local answer + stores, then the long reading.
        On desktop the right column spans both rows, so the reading starts
        right under the header instead of under the (taller) local answer.
        The right column spans a 1fr row, so it doesn't stretch the header row.
      */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-10">
        <header className="flex gap-4 lg:col-start-1 lg:row-start-1 lg:self-start">
          <BottlePhoto csc={product.csc} alt={`${productTitle(product.name, product.size_ml)} bottle`} kind={productKind(product.category, product.size_ml)} className="h-20 w-16 sm:h-28 sm:w-20" photoClassName="h-36 w-20 sm:h-48 sm:w-28" />
          <div className="min-w-0 flex-1 space-y-1.5">
            {product.category ? (
              <Link prefetch={false}
                href={`/search?category=${encodeURIComponent(product.category)}&instock=1`}
                className="kicker inline-block text-muted-foreground hover:text-foreground"
              >
                {categoryLabel(product.category)}
              </Link>
            ) : null}
            <h1 className="font-sans text-[1.625rem] leading-tight font-medium tracking-[-0.015em] break-words sm:text-4xl">
              {name}
            </h1>
            <p className="text-[15px] text-muted-foreground">
              {[sizeLabel(product.size_ml), note].filter(Boolean).join(" · ")}
            </p>
            {maker ? (
              <p className="text-[15px]">
                Made in Utah by{" "}
                <Link prefetch={false} href={makerPath(maker.slug)} className="underline decoration-primary/60 underline-offset-4 hover:decoration-primary">
                  {maker.name}
                </Link>
              </p>
            ) : null}
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 pt-1">
              <p className="text-3xl font-medium tabular-nums">{formatPrice(product.current_price)}</p>
              {product.is_spa ? <span className="text-sm font-medium text-price-drop">On sale</span> : null}
              <p className="text-sm text-muted-foreground">{priceNote(history)}</p>
            </div>
          </div>
          <ShareButton
            title={name}
            surface="product"
            csc={product.csc}
            className="-mt-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground"
          />
        </header>

        <div className="space-y-10 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <LocalAnswerCard
            answer={local}
            area={area}
            areas={areas}
            unit={unit}
            csc={csc}
            statewide={{
              qty: onShelves ? product.store_qty : 0,
              at: product.last_seen,
              warehouseQty: product.in_stock ? product.warehouse_qty : null,
              drawingPrice: !!product.delisted_at && drawingRelease,
            }}
            watch={
              <div className="space-y-2">
                <WatchButton csc={csc} initialWatched={watched} signedIn={!!user} />
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  {watched
                    ? `We'll email you when DABS shows it back in stores anywhere in Utah${
                        homeStores.length > 0
                          ? `, or back at ${homeStores.map((h) => storeLabel(h.name, h.city).title).join(", ")}`
                          : ""
                      }, and if it sells out or changes price. `
                    : "Get an email when it's back in stores, sells out, or changes price. "}
                  {WATCH_REFRESH_NOTE}
                </p>
                {isHuntBottle(product) ? <ProLink from="product" compact /> : null}
              </div>
            }
          />

          <section className="space-y-4" aria-labelledby="where-title">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="where-title" className="font-display text-[2rem] leading-none sm:text-4xl">
                Every store
              </h2>
              {storeAsOf && storesFresh ? (
                <span className="text-[13px] text-muted-foreground">Store counts from {whenLabel(storeAsOf)}</span>
              ) : null}
            </div>
            {/* Offered once: in the card above when its answer needs a fresher check, otherwise here. */}
            {product.delisted_at || wantsLiveCheck(local) ? null : <CheckDabsButton csc={csc} />}
            {stores.length === 0 ? (
              <div className="space-y-2 border-y py-5 text-[15px]">
                <p>We don&apos;t have store-by-store counts for this bottle yet.</p>
                <p className="text-muted-foreground">
                  The{" "}
                  <a className="text-foreground underline underline-offset-4" href={DABS_LOCATOR_URL} rel="noopener">
                    official locator
                  </a>{" "}
                  lists stores by name.
                </p>
              </div>
            ) : !storesFresh || soldOutSince ? (
              <div className="space-y-3 border-y py-5 text-[15px]">
                <p>
                  {soldOutSince
                    ? `Our store-by-store counts from ${whenLabel(storeAsOf)} are out of date: DABS has shown none on store shelves statewide since then.`
                    : `Store-by-store counts were last checked ${whenLabel(storeAsOf)}, too long ago to rely on.`}
                </p>
                <p className="text-muted-foreground">
                  The{" "}
                  <a className="text-foreground underline underline-offset-4" href={DABS_LOCATOR_URL} rel="noopener">
                    official locator
                  </a>{" "}
                  lists stores by name.
                </p>
                <details className="group">
                  <summary className="cursor-pointer text-sm text-muted-foreground">
                    Show last known stores ({whenLabel(storeAsOf)})
                  </summary>
                  <div className="pt-3 opacity-70">
                    <StoreAvailability
                      unit={unit}
                      homeStores={homeStores}
                      stores={storeRows}
                      checkedAt={new Date(storeAsOf!).toISOString()}
                      statewide={{ qty: product.store_qty, at: new Date(product.last_seen).toISOString() }}
                      here={area ? { lat: area.lat, lng: area.lng } : null}
                    />
                  </div>
                </details>
              </div>
            ) : (
              <StoreAvailability
                unit={unit}
                homeStores={homeStores}
                stores={storeRows}
                checkedAt={new Date(storeAsOf!).toISOString()}
                statewide={{ qty: product.store_qty, at: new Date(product.last_seen).toISOString() }}
                here={area ? { lat: area.lat, lng: area.lng } : null}
              />
            )}
            {!user ? (
              <p className="text-sm text-muted-foreground">
                <Link prefetch={false} href={`/login?next=/product/${csc}`} className="text-foreground underline underline-offset-4">
                  Sign in
                </Link>{" "}
                and pick your store to see it listed first.
              </p>
            ) : homeStores.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                <Link prefetch={false} href="/watchlist" className="text-foreground underline underline-offset-4">
                  Pick your store
                </Link>{" "}
                to see it listed first and get &ldquo;back at my store&rdquo; emails.
              </p>
            ) : null}
          </section>
        </div>

        {/* The long reading: what it is, how rare, and its history. */}
        <div className="mt-5 space-y-10 lg:col-start-1 lg:row-start-2 lg:mt-0">
          {about ? (
            <section className="space-y-2" aria-labelledby="bottle-about-title">
              <h2 id="bottle-about-title" className="kicker text-muted-foreground">About this bottle</h2>
              <p className="max-w-prose text-[16px] leading-relaxed">{about.text}</p>
            </section>
          ) : null}

          {rarity ? <RarityCard csc={csc} rarity={rarity} /> : null}

          <section className="space-y-3" aria-labelledby="history-title">
            <h2 id="history-title" className="font-display text-[2rem] leading-none sm:text-4xl">
              Last 90 days
            </h2>
            <p className="text-sm text-muted-foreground">{unit.many.replace(/^./, (c) => c.toUpperCase())} in stores statewide.</p>
            {history.length >= 2 ? (
              <StockChart
                points={history.map((p) => ({ t: new Date(p.scraped_at).getTime(), v: p.store_qty ?? 0 }))}
                until={new Date(product.last_seen).getTime()}
              />
            ) : (
              <p className="border-y py-5 text-sm text-muted-foreground">The chart fills in after a few days of tracking.</p>
            )}
          </section>

          {events.length > 0 ? (
            <section className="space-y-3" aria-labelledby="changes-title">
              <h2 id="changes-title" className="font-display text-[2rem] leading-none sm:text-4xl">
                What changed
              </h2>
              <ol className="divide-y border-y">
                {events.map((e) => (
                  <li key={e.id} className="flex items-baseline gap-4 py-2.5">
                    <span className="w-14 shrink-0 text-[13px] text-subtle-foreground tabular-nums">
                      {new Date(e.created_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        timeZone: "America/Denver",
                      })}
                    </span>
                    <span className="text-[15px]">{eventText(e, unit.many)}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <details className="group border-y">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-[15px]">
              DABS listing details
              <span aria-hidden className="text-muted-foreground transition-transform group-open:rotate-45">+</span>
            </summary>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 pb-4 text-sm">
              <Detail term="Name at DABS">{product.name}</Detail>
              <Detail term="DABS code">{product.csc}</Detail>
              <Detail term="Listing status">
                {product.status ? `${STATUS_LABELS[product.status] ?? product.status}` : "—"}
                <span className="block text-xs text-subtle-foreground">
                  {product.status && STATUS_INFO[product.status] ? `${STATUS_INFO[product.status].explain} ` : ""}
                  How DABS carries it, not whether it&apos;s on a shelf.
                </span>
              </Detail>
              <Detail term="In stores">{formatQty(product.store_qty)}</Detail>
              <Detail term="At the DABS warehouse">
                {formatQty(product.warehouse_qty)}
                <span className="block text-xs text-subtle-foreground">Not for sale there; stock waiting to ship to stores.</span>
              </Detail>
              <Detail term="On order">{formatQty(product.on_order_qty)}</Detail>
              <Detail term="DABS category">{product.category ?? "—"}</Detail>
              <Detail term="Last in the catalog">{formatAsOf(product.last_seen)} MT</Detail>
            </dl>
          </details>
        </div>
      </div>

      <p className="text-xs text-subtle-foreground">
        Counts come from public DABS pages and can lag. Call ahead, or check the{" "}
        <a className="underline underline-offset-4" href={DABS_LOCATOR_URL} rel="noopener">
          official DABS locator
        </a>
        , before you drive.
      </p>
    </div>
  );
}

/**
 * After a "watch this bottle" sign-in (app/watch/confirm): what was set up, in
 * plain words. Success is shown only when the watch really exists.
 */
function WatchConfirmation({
  result,
  storeResult,
  name,
  watching,
  email,
  homeStores,
  emailsOn,
  requestedFor,
}: {
  requestedFor: string | null;
  result: string;
  storeResult?: string;
  name: string;
  watching: boolean;
  email: string | null;
  homeStores: HomeStore[];
  emailsOn: boolean;
}) {
  const stores = homeStores.map((s) => storeLabel(s.name, s.city).title);
  const storeText =
    stores.length === 0 ? "" : stores.length === 1 ? stores[0] : `${stores.slice(0, -1).join(", ")} or ${stores[stores.length - 1]}`;
  const box = "space-y-1.5 rounded-lg border px-4 py-3.5 text-[15px] leading-relaxed";

  if ((result === "added" || result === "already") && watching) {
    return (
      <div role="status" className={`${box} border-success/40`}>
        <p className="font-medium text-success">You&apos;re watching {name}.</p>
        <p>
          We&apos;ll email {email ?? "you"} when DABS shows it back in stores anywhere in Utah
          {storeText ? `, and when it's back at ${storeText}` : ""}.
        </p>
        {storeResult === "full" ? (
          <p className="text-muted-foreground">
            You already have 3 stores, so we didn&apos;t add another.{" "}
            <Link prefetch={false} href="/watchlist" className="text-foreground underline underline-offset-4">
              Change your stores
            </Link>
          </p>
        ) : null}
        {!emailsOn ? (
          <p className="text-warning">
            Watchlist emails are turned off for your account.{" "}
            <Link prefetch={false} href="/watchlist" className="underline underline-offset-4">
              Turn them on
            </Link>
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          <Link prefetch={false} href="/watchlist" className="underline underline-offset-4">
            Manage your watchlist
          </Link>
        </p>
      </div>
    );
  }

  if (result === "mismatch" && requestedFor) {
    return (
      <div role="alert" className={`${box} border-warning/50`}>
        <p className="font-medium">
          This link was for {requestedFor}, but this browser is signed in as {email ?? "another account"}, so we
          didn&apos;t add the watch here.
        </p>
        <p className="text-muted-foreground">
          To add it for {requestedFor}, sign out, tap Watch this bottle and enter that email. Or tap Watch this bottle
          below to watch it on {email ?? "this account"} instead.
        </p>
      </div>
    );
  }

  const why =
    result === "full"
      ? "your watchlist is full (50 bottles). Remove one on your watchlist, then tap Watch this bottle."
      : result === "expired"
        ? "that watch request is more than a day old. Tap Watch this bottle below to add it now."
        : result === "mismatch"
          ? `this watch was requested for a different email than ${email ?? "this account"}. Tap Watch this bottle below to add it here.`
          : "we couldn't add the watch. Tap Watch this bottle below to try again.";
  return (
    <div role="alert" className={`${box} border-warning/50`}>
      <p className="font-medium">You&apos;re signed in, but {why}</p>
    </div>
  );
}

function Detail({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="tabular-nums">{children}</dd>
    </>
  );
}

/** One line on price history: stable, or what it was before the last change. */
function priceNote(history: SnapshotPoint[]): string {
  const prices = history.filter((p) => p.price != null);
  if (prices.length === 0) return "";
  const current = Number(prices[prices.length - 1].price);
  for (let i = prices.length - 2; i >= 0; i--) {
    const was = Number(prices[i].price);
    if (was !== current) {
      const when = new Date(prices[i + 1].scraped_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "America/Denver",
      });
      return `${was > current ? "Down" : "Up"} from ${formatPrice(was)} on ${when}`;
    }
  }
  return "Same price for the last 90 days";
}

function eventText(e: EventRow, units: string): string {
  const d = e.detail;
  switch (e.event_type) {
    case "restock":
      return `Back in stores: ${formatQty(Number(d.qty))} ${units} statewide`;
    case "out_of_stock":
      return "Sold out statewide";
    case "new_product":
      return `Added to the DABS catalog at ${formatPrice(d.price as number)}`;
    case "price_change":
      return `Price ${formatPrice(d.old as number)} → ${formatPrice(d.new as number)}`;
    case "status_change":
      return `Status: ${STATUS_LABELS[String(d.old)] ?? d.old} → ${STATUS_LABELS[String(d.new)] ?? d.new}`;
    default:
      return e.event_type;
  }
}
