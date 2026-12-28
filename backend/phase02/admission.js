"use strict";

/**
 * City 入場は認証と公式パスが有効なとき entered。2026-12-15 決裁で、公開時の独自 KYC は入場条件から外した。
 * 不明なパスは非保有にしない。KYC が未確認でも確認済みにはしない。開発者ロールは entered のあとでだけ付ける。
 */

const PASS = new Set(["held", "absent", "unknown", "mismatch", "revoked"]);
const KYC = new Set(["verified", "pending", "unknown", "revoked"]);

function fixturesEnabled(env) {
  const source = env || {};
  if (source.APP_ENV === "production") return false;
  return source.PHASE02_FIXTURES === "1";
}

function kycProviderApproved(env) {
  return (env || {}).PHASE02_KYC_PROVIDER_APPROVED === "1" && (env || {}).APP_ENV !== "production";
}

function normalizePass(value) {
  return PASS.has(value) ? value : "unknown";
}

function normalizeKyc(value, env) {
  const raw = KYC.has(value) ? value : "unknown";
  if (raw === "unknown") return "unknown";
  if (!kycProviderApproved(env)) return "pending";
  return raw;
}

function developerIds(env) {
  return new Set(String((env || {}).PHASE02_DEVELOPER_UIDS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean));
}

/**
 * @returns {{state:string, roles:string[], expiresInSec?:number, firstVisit?:boolean, tutorialStep?:number}}
 */
function decideAdmission(input, env) {
  const source = input || {};
  if (!source.authenticated || !source.sessionValid) {
    return { state: "expired", roles: [] };
  }
  const pass = normalizePass(source.pass);
  normalizeKyc(source.kyc, env);
  if (pass === "unknown") return { state: "error", roles: [] };
  if (pass === "absent" || pass === "mismatch" || pass === "revoked") return { state: "revoked", roles: [] };
  if (pass !== "held") return { state: "error", roles: [] };

  const expiresInSec = Number(source.expiresInSec);
  const ttl = Number.isSafeInteger(expiresInSec) && expiresInSec > 0 ? expiresInSec : 300;
  const roles = developerIds(env).has(String(source.uid || "")) ? ["developer"] : [];
  const view = {
    state: "entered",
    roles,
    expiresInSec: ttl,
    firstVisit: source.firstVisit === true
  };
  if (source.tutorialStep != null) view.tutorialStep = source.tutorialStep;
  return view;
}

const FIXTURES = {
  "held-verified": { authenticated: true, sessionValid: true, pass: "held", kyc: "verified" },
  "held-pending": { authenticated: true, sessionValid: true, pass: "held", kyc: "pending" },
  "pass-absent": { authenticated: true, sessionValid: true, pass: "absent", kyc: "verified" },
  "pass-unknown": { authenticated: true, sessionValid: true, pass: "unknown", kyc: "verified" },
  "pass-mismatch": { authenticated: true, sessionValid: true, pass: "mismatch", kyc: "pending" },
  "kyc-unknown": { authenticated: true, sessionValid: true, pass: "held", kyc: "unknown" },
  "session-expired": { authenticated: true, sessionValid: false, pass: "held", kyc: "verified" }
};

function fixtureInput(name) {
  return FIXTURES[name] ? { ...FIXTURES[name] } : null;
}

module.exports = {
  decideAdmission,
  fixturesEnabled,
  kycProviderApproved,
  fixtureInput,
  FIXTURES
};
