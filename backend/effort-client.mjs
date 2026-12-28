// Server only. No default host: an offline installation must not silently send production traffic.
export function effortClient({
  source,
  token,
  baseURL,
  retryDelays = [1500, 5000, 12000, 20000],
}) {
  const u = new URL(baseURL);
  if (
    !["bridge", "inquiry", "emu"].includes(source) ||
    typeof token !== "string" ||
    token.length < 40 ||
    !(u.protocol === "https:" || u.hostname === "127.0.0.1") ||
    u.username ||
    u.password ||
    u.search ||
    u.hash
  )
    throw Error("Invalid issuer configuration");
  async function send(path, data) {
    const body = JSON.stringify(data);
    for (let n = 0; ; n++) {
      try {
        const r = await fetch(
          baseURL.replace(/\/$/, "") + "/issuers/" + source + "/" + path,
          {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(12000),
            headers: {
              authorization: "Bearer " + token,
              "content-type": "application/json",
            },
            body,
          },
        );
        if (!r.ok)
          throw Object.assign(Error("Issuer status " + r.status), {
            status: r.status,
          });
        const result = await r.json();
        if (result.ok !== true) throw Error("Invalid response");
        return result;
      } catch (e) {
        if (
          n >= retryDelays.length ||
          (e.status && ![408, 429, 500, 502, 503, 504].includes(e.status))
        )
          throw e;
        await new Promise((resolve) => setTimeout(resolve, retryDelays[n]));
      }
    }
  }
  function remove(id, op) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw Error("Invalid id");
    return send(id + "/" + op, {});
  }
  return {
    async issue({ eventId, grant, kind, code, evidenceBytes, retainUntil }) {
      if (
        !(evidenceBytes instanceof Uint8Array) ||
        !evidenceBytes.length ||
        !Number.isSafeInteger(retainUntil)
      )
        throw Error("Missing evidence or expiry");
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", evidenceBytes)),
        (x) => x.toString(16).padStart(2, "0"),
      ).join("");
      return send("events", {
        eventId,
        grant,
        kind,
        code,
        digest,
        retainUntil: String(retainUntil),
      });
    },
    revoke: (id) => remove(id, "revoke"),
    erase: (id) => remove(id, "erase"),
  };
}
