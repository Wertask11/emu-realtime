"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const COOKIE = "sp_city_asset";

function readCookie(header, name) {
  const parts = String(header || "").split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(name + "=")) return decodeURIComponent(trimmed.slice(name.length + 1));
  }
  return "";
}

function createAssetGate(options) {
  const root = options.root;
  const headerDoc = JSON.parse(fs.readFileSync(path.join(root, "headers.json"), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "MANIFEST.json"), "utf8"));
  const tokens = new Map();

  function issue(uid, expiresInSec, secure) {
    const token = crypto.randomBytes(32).toString("hex");
    const ttl = Math.min(Math.max(Number(expiresInSec) || 60, 30), 600);
    tokens.set(token, { uid, exp: Date.now() + ttl * 1000 });
    const flags = ["HttpOnly", "SameSite=Lax", "Path=/city-app/Build", "Max-Age=" + ttl];
    if (secure) flags.push("Secure");
    return { token, cookie: COOKIE + "=" + token + "; " + flags.join("; ") };
  }

  function clearCookie(secure) {
    const flags = ["HttpOnly", "SameSite=Lax", "Path=/city-app/Build", "Max-Age=0"];
    if (secure) flags.push("Secure");
    return COOKIE + "=; " + flags.join("; ");
  }

  function allow(cookieHeader) {
    const token = readCookie(cookieHeader, COOKIE);
    const row = token && tokens.get(token);
    if (!row) return false;
    if (row.exp <= Date.now()) {
      tokens.delete(token);
      return false;
    }
    return true;
  }

  function fileFor(urlPath) {
    if (urlPath === "/city-app/index.html") return "city-app/index.html";
    if (urlPath === "/city-app/Build/web_city_embed.loader.js") return "city-app/Build/web_city_embed.loader.js";
    if (urlPath === "/city-app/Build/web_city_embed.framework.js.unityweb") return "city-app/Build/web_city_embed.framework.js.unityweb";
    if (urlPath === "/city-app/Build/web_city_embed.wasm.unityweb") return "city-app/Build/web_city_embed.wasm.unityweb";
    if (urlPath === "/city-app/Build/web_city_embed.data.unityweb") return "city-app/Build/web_city_embed.data.unityweb";
    return "";
  }

  function send(req, res) {
    const rel = fileFor(req.path);
    if (!rel) return false;
    const needsPass = rel.startsWith("city-app/Build/");
    if (needsPass && !allow(req.headers.cookie)) {
      res.status(401).set("Cache-Control", "no-store").set("X-Content-Type-Options", "nosniff").type("text/plain").send("入場の確認が必要です");
      return true;
    }
    const headers = headerDoc.headers[rel] || {};
    const outgoing = {
      "Cache-Control": headers["Cache-Control"] || "no-cache",
      "X-Content-Type-Options": "nosniff"
    };
    if (headers["Content-Type"]) outgoing["Content-Type"] = headers["Content-Type"];
    if (headers["Content-Encoding"]) outgoing["Content-Encoding"] = headers["Content-Encoding"];
    if (headers["Referrer-Policy"]) outgoing["Referrer-Policy"] = headers["Referrer-Policy"];
    if (headers["X-Robots-Tag"]) outgoing["X-Robots-Tag"] = headers["X-Robots-Tag"];
    res.writeHead(200, outgoing);
    fs.createReadStream(path.join(root, rel)).pipe(res);
    return true;
  }

  return { issue, clearCookie, allow, send, manifest, buildId: manifest.buildId };
}

module.exports = { createAssetGate, COOKIE };
