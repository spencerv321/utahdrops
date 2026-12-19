import { test } from "node:test";
import assert from "node:assert/strict";
import { isHuntBottle, proSource, PRO_FEATURE_IDS } from "../lib/pro";
import { parseAttribution } from "../lib/discover-events";

test("Pro link shows on bourbon, rye and allocated spirits only", () => {
  const yes: [string, string][] = [
    ["BLANTON BOURBON SNGL BRRL 750ml", "WHISKEY - BOURBON SINGLE BARREL, BATCH"],
    ["BUFFALO TRACE BOURBON 750ml", "WHISKEY - BOURBON & TENNESSEE"],
    ["E H TAYLOR BARREL PROOF 750ml", "ALLOCATED SPIRIT"],
    ["SAZERAC RYE 750ml", "WHISKEY - RYE"],
    ["BLANTON'S GOLD SBS BARREL BOURBON 750ml", "SPECIAL ORDERS - SPIRITS"],
  ];
  const no: [string, string | null][] = [
    ["BLANTON'S GOLD SBS BARREL 750ml", "SPECIAL ORDERS - SPIRITS"],
    ["TITO'S VODKA 750ml", "VODKA"],
    ["GATO NEGRO CAB SAUV 750ml", "WINE - RED"],
    ["MYSTERY", null],
  ];
  for (const [name, category] of yes) assert.equal(isHuntBottle({ name, category }), true, name);
  for (const [name, category] of no) assert.equal(isHuntBottle({ name, category }), false, name);
});

test("Pro sources parse and unknown ones fall back to direct", () => {
  assert.equal(proSource("watchlist"), "watchlist");
  assert.equal(proSource("evil"), "direct");
  assert.equal(proSource(undefined), "direct");
  assert.deepEqual(parseAttribution("pro:product"), { surface: "pro", view: "product" });
  assert.equal(parseAttribution("pro:nowhere"), null);
  assert.equal(new Set(PRO_FEATURE_IDS).size, PRO_FEATURE_IDS.length);
});
