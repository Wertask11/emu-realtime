"use strict";

/**
 * チュートリアルの保存。入場判定とは別の記録で、報酬は付けない。
 * skip / finish のあとに届いた progress では再開させない。
 */

function createTutorialStore() {
  const rows = new Map();

  function rowFor(uid) {
    if (!rows.has(uid)) {
      rows.set(uid, { step: 0, status: "new", requestIds: new Map() });
    }
    return rows.get(uid);
  }

  function apply(uid, message) {
    if (!message || Object.keys(message).length !== 3 ||
        !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(message.requestId) ||
        !['progress', 'skip', 'finish'].includes(message.action) ||
        !Number.isInteger(message.step) || message.step < 1 || message.step > 14) return { saved: false };
    const row = rowFor(uid);
    const prior = row.requestIds.get(message.requestId);
    if (prior) return prior.action === message.action && prior.requestedStep === message.step ? prior : { saved: false };
    let saved = false;
    if (row.status === "finished" || row.status === "skipped") {
      saved = false;
    } else if (message.action === "skip" || message.action === "finish") {
      if (message.step < Math.max(1, row.step) || message.step > Math.max(1, row.step + 1) ||
          (message.action === 'finish' && message.step !== 14)) return { saved: false };
      row.status = message.action === "skip" ? "skipped" : "finished";
      row.step = message.step;
      saved = true;
    } else if (message.action === "progress") {
      const next = row.step === 0 ? 1 : row.step + 1;
      if (message.step === row.step || message.step === next) {
        row.step = message.step;
        row.status = "active";
        saved = true;
      }
    }
    const result = { saved, step: row.step, status: row.status, action: message.action, requestedStep: message.step };
    row.requestIds.set(message.requestId, result);
    return result;
  }

  function view(uid) {
    const row = rows.get(uid);
    if (!row || row.status === "new") return { firstVisit: true, tutorialStep: 1 };
    if (row.status === "finished" || row.status === "skipped") return { firstVisit: false };
    return { firstVisit: false, tutorialStep: row.step };
  }

  return { apply, view };
}

module.exports = { createTutorialStore };
