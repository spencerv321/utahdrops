/**
 * Readable bottle names. DABS squeezes names into about 35 characters, so they
 * arrive as "BLANTON BOURBON SNGL BRRL". This expands the abbreviations whose
 * meaning is clear from the name alone, for display only: search, slugs and
 * the "Name at DABS" line keep the raw name.
 *
 * Rules for adding to the list (reviewed against all ~27,000 DABS names):
 * - Only add an abbreviation that means one thing everywhere it appears.
 *   Ambiguous ones stay as DABS wrote them: VV (Vieilles Vignes, or Alexander
 *   Valley Vineyards), CHAMB (Chambertin or Chambolle), EST, SEL, GRN, SB, BL,
 *   CDR (Côtes du Rhône or cider), WH, CH, NAC, VAP.
 * - Context rules (DOM, CHAT, GR CRU, PET NAT) are spelled out below with the
 *   names that would break without them.
 * - Matching is on whole words, ignoring case.
 */

/** Whole-word abbreviation → expansion (written as it should display). */
export const BOTTLE_ABBREVIATIONS: Record<string, string> = {
  // grapes and wine words
  SAUV: "Sauvignon",
  CAB: "Cabernet",
  CHARD: "Chardonnay",
  BLNC: "Blanc",
  PN: "Pinot Noir",
  ZIN: "Zinfandel",
  RVR: "River",
  RSSN: "Russian",
  RIS: "Riserva",
  CDP: "Châteauneuf-du-Pape",
  RRV: "Russian River Valley",
  CHASS: "Chassagne",
  VNYRD: "Vineyard",
  // whiskey and spirits words
  SNGL: "Single",
  SGL: "Single",
  SNGLE: "Single",
  BRRL: "Barrel",
  BRL: "Barrel",
  DBL: "Double",
  DBLE: "Double",
  // RSV / RES: Reserve, Riserva or Reserva by language — see reserveWord().
  BRBN: "Bourbon",
  STRT: "Straight",
  STRNGTH: "Strength",
  SLCT: "Select",
  PRV: "Private",
  PRVT: "Private",
  BIB: "Bottled in Bond", // not the Bib & Tucker brand, see below
  CSK: "Cask",
  LIQ: "Liqueur",
  "LIQ.": "Liqueur",
  // beer
  IMP: "Imperial",
  // general
  MTN: "Mountain",
  LTD: "Limited",
  EDTN: "Edition",
  SPCL: "Special",
  GLD: "Gold",
  BLK: "Black",
  HRD: "Hard",
  GLSS: "Glasses",
  HCKLBRRY: "Huckleberry",
  PPRMINT: "Peppermint",
};

// Names that are Italian or Spanish wines/spirits, where DOM is a person or
// "Dominio" (Domenico Clerico, Dominio Romano) and RES means Riserva/Reserva.
const ITALIAN = /\b(barolo|barbaresco|langhe|chianti|amarone|brunello|montepulciano|valpolicella|toscana|tuscany|tenuta|clerico|piemonte|etna)\b/i;
const SPANISH = /\b(rioja|ribera|tinto|priorat|toro|gran|grans|ron|anejo|añejo|especial|malbec|mendoza)\b/i;

function reserveWord(name: string): string | null {
  if (/\bpisco\b/i.test(name)) return null; // "Reservado" on pisco; leave it
  if (ITALIAN.test(name)) return "Riserva";
  if (SPANISH.test(name)) return "Reserva";
  return "Reserve";
}

const WORD = /[A-Za-z0-9.&'’]+/g;
const LOOKUP = new Map(Object.entries(BOTTLE_ABBREVIATIONS).map(([k, v]) => [k.toLowerCase(), v]));

/**
 * Expand clear abbreviations in a bottle name (any case; run it after
 * title-casing). Expansions are inserted exactly as written in the list.
 */
export function expandBottleName(name: string): string {
  let s = name;

  // A vintage glued to the last word: "Blnc'18" → "Blnc '18".
  s = s.replace(/([A-Za-z])['’](\d{2})\b/g, "$1 '$2");
  // "Dom" at the start is Domaine, except Dom Pérignon (B&B's "DOM" isn't at
  // the start) and Italian/Spanish names (Dom Clerico Barolo, Dom Romano Ribera).
  if (!ITALIAN.test(s) && !SPANISH.test(s)) s = s.replace(/^dom\.?\s+(?!perignon\b|cl\b)/i, "Domaine ");
  // "Wh Zin" is White Zinfandel; Wh alone stays (whiskey, white, …).
  s = s.replace(/\bwh\s+(?=zin\b|zinfandel\b)/gi, "White ");
  // "Chat" at the start is Château (Chat Monet, Chat Ste Michelle, Chat Margaux…). Brands vary on the accent; keep it plain.
  s = s.replace(/^chat\.?\s+/i, "Chateau ");
  // Only before Cru: GR also means Grande (Champagne cognac), Grand (Estates) and Green.
  s = s.replace(/\bgr\s+cru\b/gi, "Grand Cru").replace(/\bprem\s+cru\b/gi, "Premier Cru");
  // Pet alone is a plastic bottle; Pet Nat is a wine style.
  s = s.replace(/\bpet\s+nat\b/gi, "Pét-Nat");
  // Cr before De is Crème de (Crème de Menthe); Cr alone stays.
  s = s.replace(/\bcr\s+de\b/gi, "Crème de");
  // Str is Straight only before a whiskey word.
  s = s.replace(/\bstr\s+(?=bourbon\b|rye\b|whiskey\b|brbn\b)/gi, "Straight ");
  // "12yr" / "12 Yr" → "12 Year".
  s = s.replace(/\b(\d{1,3})\s?yrs?\b/gi, "$1 Year");

  const reserve = reserveWord(s);
  return s.replace(WORD, (w, offset: number) => {
    const lower = w.toLowerCase();
    if (lower === "res" || lower === "rsv") return reserve ?? w;
    // Bib & Tucker is a bourbon brand, not "Bottled in Bond".
    if (lower === "bib" && /^\s*&\s*tucker\b/i.test(s.slice(offset + w.length))) return w;
    return LOOKUP.get(lower) ?? w;
  });
}
