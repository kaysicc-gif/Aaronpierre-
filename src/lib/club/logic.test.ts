import assert from "node:assert/strict";
import test from "node:test";
import { assessBitcoinPayment, confirmationsAt, usdToSats } from "./btc.ts";
import { isValidBtcMainnetAddress } from "./bech32.ts";
import { nextExpiry, rejectGiftSecrets, safeNextPath, tierById } from "./plans.ts";

test("tier prices match the published schedule", () => {
  assert.equal(tierById("bronze")?.priceCents, 5000);
  assert.equal(tierById("silver")?.priceCents, 14000);
  assert.equal(tierById("gold")?.priceCents, 27000);
  assert.equal(tierById("platinum")?.priceCents, 30000);
});

test("bech32 accepts the deposit address and a BIP173 vector", () => {
  assert.equal(isValidBtcMainnetAddress("bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"), true);
  assert.equal(isValidBtcMainnetAddress("bc1qep92vgm5rlw3a4cczhupl79c8fjhxedxyv99mu"), true);
  assert.equal(isValidBtcMainnetAddress("bc1qep92vgm5rlw3a4cczhupI79c8fihxedxyv99mu"), false);
});

test("renewal stacks a year and upgrades keep leftover time", () => {
  const now = Date.UTC(2026, 0, 1);
  const year = 365 * 24 * 60 * 60 * 1000;
  const ends = now + 10 * 24 * 60 * 60 * 1000;
  assert.equal(nextExpiry({ now, currentTier: "bronze", currentEndsAt: ends, nextTier: "bronze" }), ends + year);
  assert.equal(nextExpiry({ now, currentTier: "bronze", currentEndsAt: ends, nextTier: "gold" }), now + year);
  assert.equal(nextExpiry({ now, currentTier: null, currentEndsAt: null, nextTier: "silver" }), now + year);
});

test("bitcoin assessment requires destination, amount, time, and a confirmation", () => {
  const invoice = Date.UTC(2026, 5, 1);
  const tx = {
    txid: "ab".repeat(32),
    status: { confirmed: true, block_height: 10, block_time: Math.floor(invoice / 1000) + 60 },
    vout: [{ scriptpubkey_address: "bc1qgood", value: 50_000 }],
  };
  const ok = assessBitcoinPayment({
    tx,
    txid: "ab".repeat(32),
    address: "bc1qgood",
    expectedSats: 50_000,
    invoiceCreatedAtMs: invoice,
  });
  assert.equal(ok.ok, true);
  const short = assessBitcoinPayment({
    tx,
    txid: "ab".repeat(32),
    address: "bc1qgood",
    expectedSats: 50_001,
    invoiceCreatedAtMs: invoice,
  });
  assert.equal(short.reason, "underpaid_or_wrong_address");
  const old = assessBitcoinPayment({
    tx: { ...tx, status: { confirmed: true, block_height: 9, block_time: Math.floor(invoice / 1000) - 10_000 } },
    txid: "ab".repeat(32),
    address: "bc1qgood",
    expectedSats: 50_000,
    invoiceCreatedAtMs: invoice,
  });
  assert.equal(old.reason, "transaction_predates_invoice");
  assert.equal(confirmationsAt(10, 12), 3);
  assert.equal(usdToSats(50, 100_000), 50_000);
});

test("gift secrets and open redirects are refused", () => {
  assert.throws(() => rejectGiftSecrets({ pin: "1234" }));
  assert.equal(safeNextPath("https://evil.example"), "/dashboard");
  assert.equal(safeNextPath("/checkout/gold"), "/checkout/gold");
});
