/**
 * Pro fake door (/pro): a bourbon-hunter tier described and priced, but not
 * built. Visitors who'd pay leave their plan, the features they'd use and an
 * email (pro_interest); nothing is charged. Every feature here is something
 * the data can support (store_inventory history, allocated_drops, drawings)
 * and none adds DABS requests: no faster checks, no extra "Check DABS now".
 */

export const PRO = {
  monthly: 4,
  yearly: 29,
  /** Home stores a Pro account would get (free: MAX_HOME_STORES). */
  stores: 10,
} as const;

export const PRO_PLANS = ["monthly", "yearly"] as const;
export type ProPlan = (typeof PRO_PLANS)[number];

export const PRO_FEATURES = [
  {
    id: "patterns",
    title: "Store restock history",
    body: "When each store last got a bottle, how many, and how often it comes back, from the store counts we've been logging.",
  },
  {
    id: "stores",
    title: `Up to ${PRO.stores} stores`,
    body: "Alerts when a watched bottle is back at any of your stores.",
  },
  {
    id: "families",
    title: "Watch a whole line",
    body: "One watch for every Blanton's, every E.H. Taylor or every Weller, including new releases DABS adds later.",
  },
  {
    id: "allocated",
    title: "Allocated list, sorted for you",
    body: "When DABS posts the allocated list, an email with only the bottles you watch and the stores near you.",
  },
  {
    id: "drawings",
    title: "Drawing reminders",
    body: "A reminder before a DABS drawing closes, with last year's odds for each bottle.",
  },
] as const;

export type ProFeature = (typeof PRO_FEATURES)[number]["id"];
export const PRO_FEATURE_IDS = PRO_FEATURES.map((f) => f.id) as [ProFeature, ...ProFeature[]];

/** Where a visitor reached /pro from (`?from=`); anything else is "direct". */
export const PRO_SOURCES = ["watchlist", "stores", "product", "home", "direct"] as const;
export type ProSource = (typeof PRO_SOURCES)[number];

export function proSource(v: unknown): ProSource {
  return typeof v === "string" && (PRO_SOURCES as readonly string[]).includes(v) ? (v as ProSource) : "direct";
}

/**
 * Bottles whose product page offers the Pro link: bourbon, rye and other
 * American whiskey, plus anything DABS files as an allocated spirit. Wine,
 * beer and everyday spirits never show it.
 */
export function isHuntBottle(p: { name: string; category: string | null }): boolean {
  const cat = (p.category ?? "").toUpperCase();
  if (cat.includes("ALLOCATED SPIRIT")) return true;
  if (/BOURBON|TENNESSEE|\bRYE\b|AMERICAN WHISK/.test(cat)) return true;
  // Special orders and offers: only when the name says bourbon or rye.
  return /SPECIAL ORDERS - SPIRITS|SPIRIT OFFER/.test(cat) && /\b(BOURBON|RYE)\b/.test(p.name.toUpperCase());
}
