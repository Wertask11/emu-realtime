"use strict";

/**
 * P02_03 通信版 v1。
 * 親（/city）と子（/city-app/index.html）の postMessage だけを検査する。
 * トークン・住所・残高・本人情報はフィールドに載せない。
 */

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BUILD_ID = /^[A-Za-z0-9_-]{1,80}$/;
const STATION_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_BYTES = 2048;
const SAFE_INT = Number.MAX_SAFE_INTEGER;

const UNITY_OPS = {
  ready: ["build"],
  status: ["reason"],
  open: ["target", "from"],
  error: ["code"],
  tutorial: ["action", "step"]
};

const STATUS_REASONS = new Set(["visible", "online", "timeout", "reload"]);
const OPEN_TARGETS = new Set(["passport", "wallet", "pay"]);
const ERROR_CODES = new Set(["bad_message", "open_timeout"]);
const TUTORIAL_ACTIONS = new Set(["progress", "skip", "finish"]);
const SESSION_STATES = new Set(["entered", "checking", "expired", "revoked", "error"]);
const EXIT_REASONS = new Set(["logout", "expired", "revoked", "error"]);

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function utf8Size(value) {
  const json = JSON.stringify(value);
  if (typeof Buffer !== "undefined" && typeof Buffer.byteLength === "function") {
    return Buffer.byteLength(json, "utf8");
  }
  return new TextEncoder().encode(json).length;
}

function hasControlChar(value) {
  return typeof value === "string" && /[\u0000-\u001f\u007f]/.test(value);
}

function exactKeys(obj, keys) {
  const present = Object.keys(obj);
  if (present.length !== keys.length) return false;
  const allowed = new Set(keys);
  return present.every((key) => allowed.has(key));
}

function positiveInt(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= SAFE_INT;
}

function baseFields(data) {
  if (!isPlainObject(data)) return "not_object";
  if (data.v !== 1) return "version";
  if (typeof data.op !== "string") return "op";
  if (typeof data.requestId !== "string" || !UUID_V4.test(data.requestId)) return "request_id";
  if (!positiveInt(data.seq)) return "seq";
  if (hasControlChar(data.op) || hasControlChar(data.requestId)) return "control_char";
  if (utf8Size(data) > MAX_BYTES) return "size";
  return "";
}

/**
 * Unity → Web。形式が正しければ受信済み連番を進める。
 * 形式エラーと、既に受け取った連番以下は、受信済み最大値を進めない。
 */
function acceptUnityMessage(data, ctx) {
  const rxMax = ctx && positiveInt(ctx.rxMax) ? ctx.rxMax : (ctx && ctx.rxMax === 0 ? 0 : 0);
  const reason = baseFields(data);
  if (reason) return { ok: false, record: reason !== "not_object", reason, rxMax };
  const extra = UNITY_OPS[data.op];
  if (!extra) return { ok: false, record: true, reason: "op", rxMax };
  if (!exactKeys(data, ["v", "op", "requestId", "seq", ...extra])) {
    return { ok: false, record: true, reason: "keys", rxMax };
  }
  if (data.seq <= rxMax) return { ok: false, record: true, reason: "stale_seq", rxMax };
  const fieldError = validateUnityFields(data, ctx || {});
  if (fieldError) return { ok: false, record: true, reason: fieldError, rxMax };
  return { ok: true, record: false, reason: "", rxMax: data.seq, message: data };
}

function validateUnityFields(data, ctx) {
  if (data.op === "ready") {
    if (typeof data.build !== "string" || !BUILD_ID.test(data.build) || hasControlChar(data.build)) return "build";
    if (ctx.buildId && data.build !== ctx.buildId) return "build_mismatch";
    return "";
  }
  if (data.op === "status") {
    if (!STATUS_REASONS.has(data.reason)) return "reason";
    return "";
  }
  if (data.op === "open") {
    if (!OPEN_TARGETS.has(data.target)) return "target";
    if (!isPlainObject(data.from)) return "from";
    const fromKeys = Object.keys(data.from);
    if (fromKeys.length === 0) return "";
    if (fromKeys.length !== 1 || fromKeys[0] !== "stationId") return "from";
    const stationId = data.from.stationId;
    if (typeof stationId !== "string" || !STATION_ID.test(stationId) || hasControlChar(stationId)) return "station";
    const allowed = ctx.stationIds instanceof Set ? ctx.stationIds : new Set(ctx.stationIds || []);
    if (!allowed.has(stationId)) return "station";
    return "";
  }
  if (data.op === "error") {
    if (!ERROR_CODES.has(data.code)) return "code";
    return "";
  }
  if (data.op === "tutorial") {
    if (!TUTORIAL_ACTIONS.has(data.action)) return "action";
    if (!positiveInt(data.step) || data.step > 14) return "step";
    return "";
  }
  return "op";
}

function sessionMessage(view) {
  const state = view && view.state;
  if (!SESSION_STATES.has(state)) throw new Error("session_state");
  const roles = Array.isArray(view.roles) ? view.roles : [];
  if (roles.length > 1 || roles.some((role) => role !== "developer")) throw new Error("session_roles");
  const message = {
    v: 1,
    op: "session",
    requestId: view.requestId,
    seq: view.seq,
    state,
    roles: state === "entered" ? roles.filter((role) => role === "developer") : []
  };
  if (state === "entered") {
    if (!positiveInt(view.expiresInSec)) throw new Error("expires");
    if (typeof view.firstVisit !== "boolean") throw new Error("first_visit");
    message.expiresInSec = view.expiresInSec;
    message.firstVisit = view.firstVisit;
    if (view.tutorialStep != null) {
      if (!positiveInt(view.tutorialStep) || view.tutorialStep > 14) throw new Error("tutorial_step");
      message.tutorialStep = view.tutorialStep;
    }
  }
  if (!UUID_V4.test(message.requestId) || !positiveInt(message.seq)) throw new Error("session_correlation");
  if (utf8Size(message) > MAX_BYTES) throw new Error("size");
  return message;
}

function openedMessage(view) {
  return correlated("opened", view, {});
}

function closedMessage(view) {
  const refresh = ["session", "membership"];
  return correlated("closed", view, { refresh });
}

function exitMessage(view) {
  if (!EXIT_REASONS.has(view.reason)) throw new Error("exit_reason");
  return correlated("exit", view, { reason: view.reason });
}

function tutorialAckMessage(view) {
  if (typeof view.saved !== "boolean") throw new Error("saved");
  return correlated("tutorialAck", view, { saved: view.saved });
}

function correlated(op, view, extra) {
  if (!UUID_V4.test(view.requestId) || !positiveInt(view.seq)) throw new Error("correlation");
  const message = { v: 1, op, requestId: view.requestId, seq: view.seq, ...extra };
  if (utf8Size(message) > MAX_BYTES) throw new Error("size");
  return message;
}

function createParentBridge(deps) {
  const buildId = deps.buildId;
  const stationIds = deps.stationIds || [];
  let tx = 0;
  let rxMax = 0;
  let frame = 1;
  let unityEntered = false;
  let panelRequestId = "";
  const answered = new Set();

  function send(message) {
    tx += 1;
    const outgoing = { ...message, seq: tx };
    deps.send(outgoing);
    return outgoing;
  }

  function resetFrame() {
    frame += 1;
    tx = 0;
    rxMax = 0;
    unityEntered = false;
    panelRequestId = "";
    answered.clear();
    deps.unmountFrame();
  }

  async function replySession(requestId) {
    if (answered.has(requestId)) return;
    answered.add(requestId);
    const view = await deps.fetchSession();
    if (unityEntered && view.state !== "entered") {
      const reason = view.state === "expired" || view.state === "revoked" ? view.state : "error";
      send(exitMessage({ requestId: deps.createRequestId(), seq: 1, reason }));
      resetFrame();
      deps.showGate(view.state);
      return;
    }
    const message = sessionMessage({ ...view, requestId, seq: 1 });
    send(message);
    unityEntered = view.state === "entered";
    if (!unityEntered) deps.showGate(view.state);
  }

  return {
    get frame() { return frame; },
    mountIfAdmitted(view) {
      if (view.state !== "entered") {
        deps.showGate(view.state);
        return false;
      }
      deps.mountFrame();
      return true;
    },
    async onUnityMessage(data) {
      const accepted = acceptUnityMessage(data, { rxMax, buildId, stationIds });
      if (!accepted.ok) {
        if (accepted.record) deps.record(accepted.reason, data && data.op);
        return accepted;
      }
      rxMax = accepted.rxMax;
      const message = accepted.message;
      if (message.op === "ready" || message.op === "status") {
        await replySession(message.requestId);
        return accepted;
      }
      if (message.op === "open") {
        if (panelRequestId) {
          send(closedMessage({ requestId: message.requestId, seq: 1 }));
          return accepted;
        }
        const view = await deps.fetchSession();
        if (view.state !== "entered") {
          send(closedMessage({ requestId: message.requestId, seq: 1 }));
          if (unityEntered) {
            send(exitMessage({
              requestId: deps.createRequestId(),
              seq: 1,
              reason: view.state === "expired" || view.state === "revoked" ? view.state : "error"
            }));
            resetFrame();
            deps.showGate(view.state);
          }
          return accepted;
        }
        panelRequestId = message.requestId;
        deps.showPanel(message.target);
        send(openedMessage({ requestId: message.requestId, seq: 1 }));
        return accepted;
      }
      if (message.op === "error") {
        if (message.code === "open_timeout" && panelRequestId === message.requestId) {
          panelRequestId = "";
          deps.hidePanel();
        }
        return accepted;
      }
      if (message.op === "tutorial") {
        const saved = await deps.saveTutorial(message);
        send(tutorialAckMessage({ requestId: message.requestId, seq: 1, saved: !!saved.saved }));
        return accepted;
      }
      return accepted;
    },
    async closePanel() {
      if (!panelRequestId) return;
      const requestId = panelRequestId;
      const view = await deps.fetchSession();
      panelRequestId = "";
      deps.hidePanel();
      if (view.state !== "entered") {
        const reason = view.state === "expired" || view.state === "revoked" ? view.state : "error";
        send(exitMessage({ requestId: deps.createRequestId(), seq: 1, reason }));
        resetFrame();
        deps.showGate(view.state);
        return;
      }
      send(closedMessage({ requestId, seq: 1 }));
    },
    logout() {
      if (!unityEntered && !deps.frameMounted()) return;
      send(exitMessage({ requestId: deps.createRequestId(), seq: 1, reason: "logout" }));
      resetFrame();
      deps.showGate("expired");
    }
  };
}

const api = {
  BUILD_ID_PATTERN: BUILD_ID,
  MAX_BYTES,
  acceptUnityMessage,
  sessionMessage,
  openedMessage,
  closedMessage,
  exitMessage,
  tutorialAckMessage,
  createParentBridge
};

if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.SchoolParkPhase02 = api;
