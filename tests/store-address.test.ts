import { test } from "node:test";
import assert from "node:assert/strict";
import { storeAddress } from "../lib/format";

test("storeAddress title-cases DABS caps addresses", () => {
  const cases: [string, string][] = [
    ["433 N MAIN ST", "433 N Main St"],
    ["3656 WEST 5600 SOUTH", "3656 West 5600 South"],
    ["579 LAGOON DR PO BOX 8", "579 Lagoon Dr PO Box 8"],
    ["402 E 6TH AVE - STE 1", "402 E 6th Ave - Ste 1"],
    ["50 N 1ST W", "50 N 1st W"],
    ["1612 UTE BLVD - #103", "1612 Ute Blvd - #103"],
    ["4455 S 2700 W", "4455 S 2700 W"],
    ["202 N FOOTHILLS CYN DR", "202 N Foothills Cyn Dr"],
  ];
  for (const [input, want] of cases) assert.equal(storeAddress(input), want);
});

test("storeAddress leaves mixed-case and empty input alone", () => {
  assert.equal(storeAddress("1115 W 12th St"), "1115 W 12th St");
  assert.equal(storeAddress("5432 High Market Drive, Suite F"), "5432 High Market Drive, Suite F");
  assert.equal(storeAddress(null), "");
  assert.equal(storeAddress("  43  S 100 W "), "43 S 100 W");
});
