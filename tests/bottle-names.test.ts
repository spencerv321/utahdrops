import { test } from "node:test";
import assert from "node:assert/strict";
import { productTitle } from "../lib/format";

// Raw DABS names (as the catalog stores them) → what pages show.
const cases: [string, number | null, string][] = [
  ["BLANTON BOURBON SNGL BRRL          750ml", 750, "Blanton Bourbon Single Barrel"],
  ["WOODFORD RESERVE DBL OAK SNGL BRRL 750ml", 750, "Woodford Reserve Double Oak Single Barrel"],
  ["GATO NEGRO CAB SAUV                750ml", 750, "Gato Negro Cabernet Sauvignon"],
  ["BLACK STALLION SAUV BLNC NAPA      750ml", 750, "Black Stallion Sauvignon Blanc Napa"],
  ["REX HILL WILLAMETTE VALLEY PN      750ml", 750, "Rex Hill Willamette Valley Pinot Noir"],
  ["ABERLOUR 12YR SINGLE MALT SCOT     750ml", 750, "Aberlour 12 Year Single Malt Scot"],
  ["DEWARS 12 YR GLASS PACK            750ml", 750, "Dewars 12 Year Glass Pack"],
  ["THE WISEMAN KENTUCKY STR BOURBON   750ml", 750, "The Wiseman Kentucky Straight Bourbon"],
  ["EVAN WILLIAMS BIB WHITE LABEL      750ml", 750, "Evan Williams Bottled in Bond White Label"],
  ["DEKUYPER CR DE BANANA              750ml", 750, "Dekuyper Crème de Banana"],
  ["JADOT BATARD MONTRACHET GR CRU     750ml", 750, "Jadot Batard Montrachet Grand Cru"],
  ["ORBIS MODERANDI PET NAT      750ml", 750, "Orbis Moderandi Pét-Nat"],
  ["DOM DE LA PERRIERE SANCERRE 2020   750ml", 750, "Domaine De La Perriere Sancerre 2020"],
  ["CHAT MONTROSE'15                   750ml", 750, "Chateau Montrose '15"],
  ["BEAULIEU CDP ROUGE                 750ml", 750, "Beaulieu Châteauneuf-du-Pape Rouge"],
  ["CORBETT CANYON WH ZINFANDEL       1500ml", 1500, "Corbett Canyon White Zinfandel"],
  ["XANADU CIRCA 77 SAUV BLANC/SEMILLON750ml", 750, "Xanadu Circa 77 Sauvignon Blanc/Semillon"],
  ["ANTIQUUM PERPETUA ALBM III PG", null, "Antiquum Perpetua Albm III Pg"],
];

test("productTitle expands clear abbreviations", () => {
  for (const [raw, size, want] of cases) assert.equal(productTitle(raw, size), want, raw);
});

test("names that look abbreviated but aren't stay as DABS wrote them", () => {
  // Brands and words that collide with an abbreviation.
  assert.equal(productTitle("DOM PERIGNON P3 BLANC 1990         750ml", 750), "Dom Perignon P3 Blanc 1990");
  assert.equal(productTitle("B&B DOM LIQUEUR FRANCE             750ml", 750), "B&B Dom Liqueur France");
  assert.equal(productTitle("BIB & TUCKER BOURBON 6YR", null), "Bib & Tucker Bourbon 6 Year");
  assert.equal(productTitle("DOM CL BAROLO PAJANA GINESTRA 2016", null), "Dom Cl Barolo Pajana Ginestra 2016");
  assert.equal(productTitle("DOM ROMANO TINTO RIBERA DEL DUERO", null), "Dom Romano Tinto Ribera Del Duero");
  // Ambiguous on purpose: VV, CHAMB, GR (not before CRU), PET alone, SEL.
  assert.equal(productTitle("ALEXANDER VV PINOT NOIR         750ml", 750), "Alexander Vv Pinot Noir");
  assert.equal(productTitle("DROUHIN CHAMB MUSIGNY 2013         750ml", 750), "Drouhin Chamb Musigny 2013");
  assert.equal(productTitle("BRANSON VSOP GR CHAMP COGNAC       750ml", 750), "Branson VSOP Gr Champ Cognac");
  assert.equal(productTitle("CANADIAN MIST PET                  750ml", 750), "Canadian Mist Pet");
});

test("reserve follows the wine's language", () => {
  assert.equal(productTitle("WOODFORD RES DOUBLE OAKED          750ml", 750), "Woodford Reserve Double Oaked");
  assert.equal(productTitle("TORRENO CHIANTI CLASSICO RSV", null), "Torreno Chianti Classico Riserva");
  assert.equal(productTitle("LA RIOJA ALTA VINA ARDANZA RES", null), "La Rioja Alta Vina Ardanza Reserva");
  assert.equal(productTitle("RON ABUELO ANEJO RUM RES ESPECIAL  750ml", 750), "Ron Abuelo Anejo Rum Reserva Especial");
  assert.equal(productTitle("ALTO DEL CARMEN PISCO RES", null), "Alto Del Carmen Pisco Res");
});

test("accented letters don't restart capitalization", () => {
  assert.equal(productTitle("SÃO PAULO CRYSTAL CACHACA", null), "São Paulo Crystal Cachaca");
  assert.equal(productTitle("MARQUÉS MURRIÉTA YGAY GRAN RES", null), "Marqués Murriéta Ygay Gran Reserva");
  assert.equal(productTitle("MAKER'S MARK", null), "Maker's Mark");
});
