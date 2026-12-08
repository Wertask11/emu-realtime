"use strict";

/* SchoolPark API（INTERNAL 段階）：事業・サービス・ギルドの対応と提供状況を配る。
   全12章 第6章：API は Partner の中で管理し、INTERNAL → SANDBOX → LIMITED PARTNER → PUBLIC RELEASE の順。
   いまは INTERNAL（SchoolPark 自身の画面・公式サイト・管理画面が同じ正本を読むため）。
   個人の記録は返さない。価格は返さない（Pricing Master で一元管理）。読むだけ。

   正本は frontend/public/schoolpark/services-2027.js と guild-store.js（画面と同じファイル）。
   読めない配置（フロントのファイルが無い）では 503 を返し、推測で作らない。 */
const express = require("express");
const path = require("path");

function loadSources(root) {
  const base = root || path.join(__dirname, "..", "frontend", "public", "schoolpark");
  try {
    return {
      services: require(path.join(base, "services-2027.js")),
      guilds: require(path.join(base, "guild-store.js"))
    };
  } catch (e) {
    return null;
  }
}

function buildCatalog(src) {
  const S = src.services, G = src.guilds;
  const pick = (s) => ({ id: s.id, name: s.name, role: s.role, copy: s.copy || "", state: s.state, counted: s.counted !== false });
  return {
    version: "2027-draft",
    stage: "INTERNAL",
    businesses: S.BUSINESSES.map((b) => ({
      id: b.id, name: b.name, ja: b.ja, copy: b.copy, guild: b.guild,
      services: b.services.map((s) => pick(Object.assign({ counted: true }, s))),
      extras: (b.extras || []).map((s) => pick(Object.assign({}, s, { counted: false })))
    })),
    brands: S.BRANDS.map((s) => pick(Object.assign({}, s, { counted: false }))),
    guilds: {
      next: G.NEXT.map((g) => ({ id: g.id, short: g.short, concept: g.concept, legacy: g.legacy.slice() })),
      legacyToNext: Object.assign({}, G.LEGACY_TO_NEXT),
      threeGuildsApproved: !!G.THREE_GUILDS.approved
    },
    passport: S.PASSPORT_10.map((x) => ({ id: x.id, en: x.en, state: x.state })),
    aiAgents: S.AI_AGENTS.map((a) => ({ id: a.id, name: a.name, state: "preparing" })),
    states: Object.keys(S.STATE)
  };
}

function createSchoolParkCatalogRouter(options = {}) {
  const router = express.Router();
  const src = loadSources(options.root);
  const body = src ? buildCatalog(src) : null;
  router.get("/catalog", (req, res) => {
    if (!body) return res.status(503).json({ error: "CATALOG_UNAVAILABLE" });
    res.set("Cache-Control", "public, max-age=300");
    return res.json(body);
  });
  return router;
}

module.exports = { createSchoolParkCatalogRouter, buildCatalog, loadSources };
