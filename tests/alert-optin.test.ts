import { test } from "node:test";
import assert from "node:assert/strict";
import { checkOptInToken, createOptInToken, optInSecret, OPTIN_TTL_HOURS, postalAddress } from "../lib/alert-optin";

const KEY = "test-key";
const NOW = Date.UTC(2026, 11, 17, 15, 0, 0);

test("a token turns on the alert for the email it was made for", () => {
  const t = createOptInToken(KEY, "Hunter@Example.com", "allocated", NOW);
  assert.deepEqual(checkOptInToken(KEY, t, "hunter@example.com", NOW), { ok: true, kind: "allocated" });
  // The account email's case doesn't matter.
  assert.deepEqual(checkOptInToken(KEY, t, " HUNTER@example.com ", NOW + 1000), { ok: true, kind: "allocated" });
});

test("another account, another key or a tampered token is refused", () => {
  const t = createOptInToken(KEY, "a@example.com", "allocated", NOW);
  assert.deepEqual(checkOptInToken(KEY, t, "b@example.com", NOW), { ok: false, reason: "mismatch" });
  assert.deepEqual(checkOptInToken("other-key", t, "a@example.com", NOW), { ok: false, reason: "mismatch" });
  const [kind, exp, sig] = t.split(".");
  assert.deepEqual(checkOptInToken(KEY, `${kind}.${Number(exp) + 3600}.${sig}`, "a@example.com", NOW), {
    ok: false,
    reason: "mismatch",
  });
  assert.deepEqual(checkOptInToken(KEY, t, null, NOW), { ok: false, reason: "mismatch" });
});

test("malformed or unknown-kind tokens are invalid", () => {
  for (const bad of [null, "", "allocated", "allocated.1.x", "drawing.2000000000.abc", "<script>"]) {
    assert.deepEqual(checkOptInToken(KEY, bad, "a@example.com", NOW), { ok: false, reason: "invalid" });
  }
});

test("tokens expire after the TTL", () => {
  const t = createOptInToken(KEY, "a@example.com", "allocated", NOW);
  const later = NOW + OPTIN_TTL_HOURS * 3600_000 + 1000;
  assert.deepEqual(checkOptInToken(KEY, t, "a@example.com", later), { ok: false, reason: "expired" });
});

test("production needs a server secret; dev falls back", () => {
  assert.equal(optInSecret({ VERCEL_ENV: "production" }), null);
  assert.equal(optInSecret({ VERCEL_ENV: "production", CRON_SECRET: "c" }), "c");
  assert.equal(optInSecret({ VERCEL_ENV: "production", CRON_SECRET: "c", ALERT_OPTIN_SECRET: "o" }), "o");
  assert.ok(optInSecret({}));
});

test("postal address is optional", () => {
  assert.equal(postalAddress({}), null);
  assert.equal(postalAddress({ EMAIL_POSTAL_ADDRESS: "  " }), null);
  assert.equal(postalAddress({ EMAIL_POSTAL_ADDRESS: " PO Box 1, Salt Lake City, UT " }), "PO Box 1, Salt Lake City, UT");
});
