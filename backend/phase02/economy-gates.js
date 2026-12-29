"use strict";

/**
 * 未決裁の決済・移行・返却は実行しない。
 * 注文の照合と二重確定の拒否だけを、本番の台帳とは別に持つ。
 */

function createPayLedger() {
  const orders = new Map();

  function begin(order) {
    if (!order || typeof order.id !== "string" || !order.id) throw new Error("order_id");
    const existing = orders.get(order.id);
    if (existing) return { ...existing, replayed: true };
    const row = {
      id: order.id,
      method: order.method,
      amount: order.amount,
      currency: order.currency,
      state: "pending_payment",
      proof: null,
      replayed: false
    };
    orders.set(order.id, row);
    return { ...row };
  }

  function confirm(orderId, proof) {
    const row = orders.get(orderId);
    if (!row) return { ok: false, code: "UNKNOWN_ORDER" };
    if (row.state === "paid" || row.state === "fulfilled") {
      if (row.proof === proof) return { ok: true, state: row.state, replayed: true };
      return { ok: false, code: "PROOF_CONFLICT", state: row.state };
    }
    if (row.state !== "pending_payment") return { ok: false, code: "NOT_PAYABLE", state: row.state };
    row.state = "paid";
    row.proof = proof;
    return { ok: true, state: row.state, replayed: false };
  }

  return { begin, confirm };
}

function createMigrationDesk() {
  const applications = new Map();

  function request(id, body) {
    if (applications.has(id)) return { ok: true, state: "requested", replayed: true };
    applications.set(id, { id, asset: body && body.asset, state: "requested" });
    return { ok: true, state: "requested", replayed: false, executes: false };
  }

  function execute() {
    return { ok: false, code: "NOT_APPROVED", moved: false };
  }

  return { request, execute };
}

function createPassReturnDesk() {
  const intents = new Map();

  function submit(id) {
    if (intents.has(id)) return { ok: true, state: "recorded", replayed: true, settles: false };
    intents.set(id, { id, state: "recorded" });
    return { ok: true, state: "recorded", replayed: false, settles: false };
  }

  function settle() {
    return { ok: false, code: "NOT_APPROVED", passChanged: false };
  }

  return { submit, settle };
}

module.exports = { createPayLedger, createMigrationDesk, createPassReturnDesk };
