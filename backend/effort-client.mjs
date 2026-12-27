// Server-only. Call after checking the individual, event ownership and reviewer role.
export function effortClient({
  source,
  token,
  baseURL = "https://emu-realtime.onrender.com/api/schoolpark/effort/v1",
}) {
  const u = new URL(baseURL);
  if (
    !["bridge", "inquiry"].includes(source) ||
    typeof token !== "string" ||
    token.length < 40 ||
    !(u.protocol === "https:" || u.hostname === "127.0.0.1")
  )
    throw Error("Invalid issuer configuration");
  async function send(path, data) {
    const r = await fetch(baseURL + "/issuers/" + source + "/" + path, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!r.ok)
      throw Object.assign(Error("Issuer status " + r.status), {
        status: r.status,
      });
    const result = await r.json();
    if (result.ok !== true) throw Error("Invalid response");
    return result;
  }
  return {
    async issue({ eventId, grant, kind, code, evidenceBytes }) {
      if (!(evidenceBytes instanceof Uint8Array) || !evidenceBytes.length)
        throw Error("Missing evidence");
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", evidenceBytes)),
        (x) => x.toString(16).padStart(2, "0"),
      ).join("");
      return send("events", { eventId, grant, kind, code, digest });
    },
    revoke(id) {
      if (!/^[a-f0-9]{64}$/.test(id)) throw Error("Invalid id");
      return send(id + "/revoke", {});
    },
  };
}
