// Seeded property checks for the escrow codec and the off-chain close split.
// The program itself is exercised in programs/astroam-escrow/tests/escrow.rs
// (`seeded_walk_conserves_usdc_and_obeys_voucher_rules`). These checks lock the
// TypeScript side of the same bytes: the voucher message, the account layout,
// and `used + refund = deposit` with `used` never above the deposit.

import assert from "node:assert/strict";
import { test } from "node:test";
import { formatAtomic, usageAtomic } from "./amounts.ts";
import { VOUCHER_PREFIX } from "./constants.ts";
import { decodeEscrow, ESCROW_LEN } from "./escrow.ts";
import { buildClosePlan, closeVoucherMessage } from "./voucher.ts";

const U64 = (1n << 64n) - 1n;

function lcg(seed: bigint): () => bigint {
  let state = seed & U64;
  return () => {
    state = (state * 6364136223846793005n + 1n) & U64;
    return state;
  };
}

function bytes32(next: () => bigint, fill: (word: bigint) => number): Uint8Array {
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = fill(next());
  return out;
}

test("closeVoucherMessage round-trips prefix, ids and any u64 amount", () => {
  const next = lcg(0xa570e5c0n);
  for (let i = 0; i < 500; i++) {
    const amount = i === 0 ? 0n : i === 1 ? U64 : next();
    const programId = bytes32(next, (word) => Number(word & 0xffn));
    const escrowId = bytes32(next, (word) => Number((word >> 8n) & 0xffn));
    const message = closeVoucherMessage(programId, escrowId, amount);
    assert.equal(message.length, 94);
    assert.equal(Buffer.from(message.subarray(0, 22)).toString("utf8"), VOUCHER_PREFIX);
    assert.equal(VOUCHER_PREFIX.length, 22);
    assert.deepEqual(message.subarray(22, 54), programId);
    assert.deepEqual(message.subarray(54, 86), escrowId);
    assert.equal(new DataView(message.buffer, message.byteOffset, message.byteLength).getBigUint64(86, true), amount);
  }
});

test("decodeEscrow preserves random account fields and clamps attested below claimed", () => {
  const next = lcg(0xdec0de5cn);
  for (let i = 0; i < 300; i++) {
    const raw = new Uint8Array(ESCROW_LEN);
    const view = new DataView(raw.buffer);
    raw[0] = 1;
    const traveler = bytes32(next, (word) => Number(word & 0xffn));
    const escrowId = bytes32(next, (word) => Number((word >> 8n) & 0xffn));
    const session = bytes32(next, (word) => Number((word >> 16n) & 0xffn));
    raw.set(traveler, 1);
    const activeAt = Number(next() % 4_000_000_000n) - 1_000_000_000;
    view.setBigInt64(33, BigInt(activeAt), true);
    const deposit = next();
    const claimed = next() % (deposit + 1n);
    const attestedDraw = next();
    view.setBigUint64(41, deposit, true);
    raw[49] = next() % 2n === 0n ? 1 : 0;
    raw[50] = Number(next() & 0xffn);
    raw.set(escrowId, 51);
    raw.set(session, 83);
    view.setBigUint64(115, claimed, true);
    view.setBigUint64(123, attestedDraw, true);

    const decoded = decodeEscrow(raw);
    assert.ok(decoded);
    assert.equal(decoded.deposit, deposit);
    assert.equal(decoded.claimed, claimed);
    assert.equal(decoded.attested, attestedDraw < claimed ? claimed : attestedDraw);
    assert.equal(decoded.settled, raw[49] === 1);
    assert.equal(decoded.activeAt, activeAt);
    assert.ok(decoded.claimed <= decoded.attested);
    assert.ok(decoded.attested <= U64);
  }
});

test("usage never exceeds the deposit and the close refund is the remainder", () => {
  const next = lcg(0xc105e0n);
  const env = {
    SOLANA_PROGRAM_ID: "HgrzvLkRfWaH5t4NTaLpv952YXZdzsrmZrC9NZVSoRmk",
    SOLANA_PAYEE_ADDRESS: "9NMAvdKGJibTUFW4mWRfVd4sZRpLNo3fQCQMqdrXXV89",
    SOLANA_METER_PUBKEY: "3WqaNhVVCCnabBLGA9YWviQHDvo6fTmX1Y9otcmsdB7k",
  };
  for (let i = 0; i < 200; i++) {
    const budgetUsdc = Number(next() % 50n) + (i % 7 === 0 ? 0 : 1);
    const pricePerMbUsdc = (Number(next() % 20n) + 1) / 10;
    const meteredBytes = next() % 50_000_000_000n;
    const plan = buildClosePlan({
      missionId: `property-${i}`,
      budgetUsdc,
      meteredBytes,
      pricePerMbUsdc,
      traveler: "C1pGjANXS6wN28nuririx4MymgCDGPuydqjsUQqa7KZ2",
      env,
    });
    const deposit = BigInt(plan.amount);
    const used = BigInt(plan.cumulativeAmount);
    const refund = BigInt(plan.refundAtomic);
    assert.ok(used >= 0n);
    assert.ok(used <= deposit);
    assert.equal(used + refund, deposit);
    assert.equal(usageAtomic({ meteredBytes, pricePerMbUsdc, depositAtomic: deposit }), used);
    assert.equal(formatAtomic(used), plan.usedUsdc);
    assert.equal(formatAtomic(refund), plan.refundUsdc);
    if (plan.messageBase64) {
      const message = Buffer.from(plan.messageBase64, "base64");
      assert.equal(message.length, 94);
      assert.equal(message.subarray(0, 22).toString("utf8"), VOUCHER_PREFIX);
      assert.equal(new DataView(message.buffer, message.byteOffset, message.byteLength).getBigUint64(86, true), used);
    }
  }
});
