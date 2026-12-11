import { test } from "node:test";
import assert from "node:assert/strict";
import { dedupeStores, parseDetailPage, type DetailStoreRow } from "../lib/dabs/detail";

const row = (storeId: number, qty: number, storeName = `STORE ${storeId}`): DetailStoreRow => ({
  storeId, storeName, address: null, city: null, phone: null, qty, lat: null, lng: null,
});

test("dedupeStores keeps one row per store, first row's details, higher count", () => {
  const { stores, duplicateStoreIds } = dedupeStores([row(1, 3), row(2, 0, "A"), row(2, 5, "B"), row(1, 1)]);
  assert.deepEqual(stores.map((s) => [s.storeId, s.qty, s.storeName]), [[1, 3, "STORE 1"], [2, 5, "A"]]);
  assert.deepEqual(duplicateStoreIds.sort(), [1, 2]);
});

test("dedupeStores leaves a clean page alone", () => {
  const rows = [row(1, 2), row(3, 0)];
  const { stores, duplicateStoreIds } = dedupeStores(rows);
  assert.deepEqual(stores, rows);
  assert.deepEqual(duplicateStoreIds, []);
});

test("parseDetailPage collapses a store listed twice", () => {
  const tr = (id: number, qty: number) =>
    `<tr><td>${id}</td><td>STORE ${id}</td><td>1 MAIN ST</td><td>SLC</td><td>555</td><td>${qty}</td><td><a href="https://maps?q=40.7,-111.9">map</a></td></tr>`;
  const html = `<html><body><table id="storeTable"><tbody>${tr(5, 2)}${tr(5, 4)}${tr(9, 1)}</tbody></table></body></html>`;
  const d = parseDetailPage("000001", html);
  assert.deepEqual(d.stores.map((s) => [s.storeId, s.qty]), [[5, 4], [9, 1]]);
  assert.deepEqual(d.duplicateStoreIds, [5]);
});
