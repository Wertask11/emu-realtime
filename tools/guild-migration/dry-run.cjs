#!/usr/bin/env node
/* 旧5ギルド → 新3ギルドの移行を、書き出した記録で試す（DRY RUN・VALIDATION）。
   本番には何も書かない。

   使い方：node tools/guild-migration/dry-run.cjs <snapshot.json> [runId]
   snapshot.json の形は backend/guild-migration-2027.js の plan() の説明を参照。
   個人の名前や本文は入れない（ID と分類だけで照合できる）。 */
const fs = require('node:fs');
const path = require('node:path');
const m = require(path.join(__dirname, '../../backend/guild-migration-2027.js'));

const file = process.argv[2];
if (!file) { console.error('使い方: node tools/guild-migration/dry-run.cjs <snapshot.json> [runId]'); process.exit(2); }
const snap = JSON.parse(fs.readFileSync(file, 'utf8'));
const p = m.plan(snap);
const v = m.validate(p);
const out = { plan: p, validation: v };
if (process.argv[3]) {
  const b = m.backupDoc(snap, process.argv[3]);
  out.backupSummary = { runId: b.runId, guilds: Object.keys(b.members).length, votes: b.votes.length,
    quests: b.quests.length, wisdom: b.wisdom.length };
}
console.log(JSON.stringify(out, null, 2));
process.exit(v.ok ? 0 : 1);
