// These adapters take trusted objects loaded by the issuer server, never req.body.
// The caller checks the authenticated user's ownership and collects the required consents.
const bytes = (v) => new TextEncoder().encode(JSON.stringify(v));
function ensure(v) {
  if (!v) throw Error("Not eligible for Passport");
}
function prepare(context, kind, code, evidence, retainUntil) {
  const { eventId, grant, consent, nonce } = context;
  ensure(
    consent === true &&
      typeof nonce === "string" &&
      nonce.length >= 32 &&
      typeof eventId === "string" &&
      /^[\w-]{16,100}$/.test(eventId),
  );
  return {
    eventId,
    grant,
    kind,
    code,
    retainUntil,
    evidenceBytes: bytes([nonce, kind, code, evidence]),
  };
}
export async function inquiryEvent(ctx, project, room, index, retainDays = 90) {
  ensure(
    project.seatId &&
      project.seatId === ctx.seatId &&
      room.id &&
      room.id === project.classId &&
      room.gone === false &&
      room.staffId &&
      room.staffId === project.staffId &&
      Number.isSafeInteger(room.endsMs) &&
      Number.isSafeInteger(retainDays) &&
      retainDays > 0,
  );
  const log =
    typeof project.log === "string" ? JSON.parse(project.log) : project.log;
  const data =
    typeof project.data === "string" ? JSON.parse(project.data) : project.data;
  ensure(
    Array.isArray(log) &&
      Number.isSafeInteger(index) &&
      index >= 0 &&
      index < log.length &&
      project.salt,
  );
  let prev = "";
  for (const { k, x, at, h } of log.slice(0, index + 1)) {
    const raw = await crypto.subtle.digest(
      "SHA-256",
      bytes([prev, k, x, at, project.salt]),
    );
    prev = Array.from(new Uint8Array(raw), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    ensure(h === prev);
  }
  const e = log[index],
    key = e.k.replace(/（書き直し）$/, "");
  if (key === "先生の確認") {
    ensure(
      data.done &&
        e.x.endsWith("（確認した人：先生番号 " + room.staffId + "）"),
    );
    return prepare(
      ctx,
      "assessment",
      "teacher_checked",
      e.h,
      room.endsMs + retainDays * 86400000,
    );
  }
  ensure(key === "問い" || key === "見たこと");
  return prepare(
    ctx,
    "inquiry",
    key === "問い" ? "question" : "observed",
    e.h,
    room.endsMs + retainDays * 86400000,
  );
}
// Bridge supplies a separate, individually confirmed attendance entry, never a group roster.
export function bridgeEvent(ctx, attendance) {
  ensure(
    attendance.subject &&
      ctx.subject === attendance.subject &&
      attendance.confirmedBy &&
      attendance.confirmedBy !== attendance.subject &&
      attendance.individual === true &&
      ["attended", "completed"].includes(attendance.status) &&
      attendance.proofId,
  );
  // 完走は、話を聞いただけ・参加しただけでは出さない。最後まで行ったことを確かめたときだけ
  if (attendance.status === "completed")
    return prepare(
      ctx,
      "completion",
      "program_completed",
      attendance.proofId,
      attendance.retainUntil,
    );
  if (attendance.responseId)
    return prepare(
      ctx,
      "assessment",
      "partner_responded",
      [attendance.proofId, attendance.responseId],
      attendance.retainUntil,
    );
  return prepare(
    ctx,
    "action",
    "participated",
    attendance.proofId,
    attendance.retainUntil,
  );
}
// Optional new receipts for Emu. Existing public-proof URLs are not rewritten.
export function emuCompletion(ctx, cert) {
  ensure(
    cert.spid &&
      cert.spid === ctx.spid &&
      /^0x[a-f0-9]{64}$/.test(cert.id) &&
      cert.completedAt,
  );
  return prepare(
    ctx,
    "completion",
    "quest_completed",
    [cert.id, cert.completedAt],
    ctx.retainUntil,
  );
}
