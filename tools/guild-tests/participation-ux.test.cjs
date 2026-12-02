'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const cp=require('node:child_process');
const {grab}=require('../year-goals-tests/extract.cjs');
const root=path.resolve(__dirname,'../..');
const baseline='f52dc21cbe20c7e09ea21bf7496a0f4e5487cd8a';
const before=file=>cp.execFileSync('git',['show',baseline+':'+file],{cwd:root,encoding:'utf8',maxBuffer:10*1024*1024});

test('UX does not change enrollment writes, Passport resolution, reports or wisdom submission',()=>{
 const file='frontend/public/index.html',old=before(file),now=fs.readFileSync(path.join(root,file),'utf8');
 // spGuildToggle was changed on purpose on 2026-10-24 (offline fallback for
 // read and write); quest-order.test.cjs and guild-counts.test.cjs cover it.
 // 11/2 (#260) added one opt-in anonymous measurement line after a confirmed join
 // (window.EmuAnalytics?.track('quest_join', …)). It does not change the action or
 // identity rules, so compare without that line (tools/emu-tests/analytics.test.cjs covers it).
 const withoutMeasure=src=>src.split('\n').filter(l=>!/window\.EmuAnalytics\?\.track\(/.test(l)).join('\n');
 // 11/24（オーナー：書き手キーで入った Muse・ChatGPT も利用者と同じことができるように）：spQuestToggle の
 // 「このクエストから降りますか？」だけを、道具に自動でキャンセルされる confirm() から画面の中の emuAsk に替えた。
 // その1行だけを元に戻してから比べる（ほかの行・受ける・降りる・本人の決まりは今までどおり一字一句比べる）。
 const QUEST_LEAVE_NOW="if (!(await emuAsk('このクエストから降りますか？', { ok: '降りる' }))) return;",QUEST_LEAVE_WAS="if (!confirm('このクエストから降りますか？')) return;";
 // 11/27（オーナー：「三回も報告はめんどい」）：報告を ①・② の2回にしたので、受けたときの案内の1行だけを2回の言い方に変えた。これも1か所だけ戻して比べる。
 const QUEST_JOIN_NOW="'クエストを受けました。詳細から、はじめに「①」を出してください。終わったら「② つまずいたところと学び」を出します。'",QUEST_JOIN_WAS="'クエストを受けました。詳細から「やってみた／つまずいた／気づいた」を記録できます。'";
 const undoLeaveAsk=(src,name)=>{if(name!=='spQuestToggle')return src;for(const [now,was] of [[QUEST_LEAVE_NOW,QUEST_LEAVE_WAS],[QUEST_JOIN_NOW,QUEST_JOIN_WAS]]){assert.equal(src.split(now).length,2,'spQuestToggle: 認めた変更が見つからない');src=src.replace(now,was);}return src;};
 // spPassportLoad changed on purpose: plan names (#232, 10/27) and, on 11/3 (#267),
 // tying the cached Passport to the signed-in UID so a previous user's Passport is never shown.
 // tools/unified-navigation-tests/navigation.test.cjs covers the account switch.
 for(const name of ['spQuestToggle','spLogSubmit','spWisdomSubmit'])
  assert.equal(withoutMeasure(undoLeaveAsk(grab(now,name),name)),grab(old,name),name+' must preserve the existing action and identity rules');
 const passport=grab(now,'spPassportLoad');
 assert.ok(passport.includes('window.auth?.currentUser?.uid'),'the Passport must stay tied to the signed-in UID');
});

test('quest rules, reward/identity backend and original quest/guild definitions are unchanged',()=>{
 // firestore.rules has since changed on purpose (Good/Change on 10/24, answers and
 // adoption within the Rules budget on 10/24); its emulator suites
 // (tools/quest-tests, tools/knowledge-lab-tests) cover quests and guilds now.
 for(const file of ['firestore.indexes.json','backend/identity.js','frontend/public/schoolpark/quest-store.js','frontend/public/schoolpark/guild-store.js'])
  assert.equal(file === 'backend/identity.js' ? require('../tour-tests/approved-identity.cjs')(fs.readFileSync(path.join(root,file),'utf8')) : fs.readFileSync(path.join(root,file),'utf8'),before(file),file);
 // backend/quest-completion.js changed on purpose on 2026-10-28: the certificate
 // claim also answers where the NFT went, and GET /certificates/mine was added
 // (backend/quest-completion.test.js covers both). The approval that issues
 // rewards and certificates must still be exactly the baseline's.
 const approval=src=>src.slice(src.indexOf('router.post("/:questId/:address/approve"'),src.indexOf('router.get("/:questId/:address/rewards"'));
 const qc=fs.readFileSync(path.join(root,'backend/quest-completion.js'),'utf8');
 assert.ok(approval(qc).length>1000,'the approval route was not found');
 // 11/20 owner: a completer without a linked wallet (LINE/Google) receives the reward on the account's own name,
 // like the login bonus. The approved change (tools/tour-tests/approved-2026-11-07.json) is undone exactly once;
 // everything else in the approval must still be the baseline's.
 const pairs=require('../tour-tests/approved-2026-11-07.json')['backend/quest-completion.js'].filter(([now])=>now.includes('appAddress'));
 assert.equal(pairs.length,1,'the approved wallet-less recipient change was not found');
 let approvalNow=approval(qc);for(const [now,was] of pairs){assert.equal(approvalNow.split(now).length,2,'approved change not found exactly once');approvalNow=approvalNow.replace(now,was);}
 assert.equal(approvalNow,approval(before('backend/quest-completion.js')),'quest approval (rewards and certificates) must be unchanged');
 const rules=fs.readFileSync(path.join(root,'firestore.rules'),'utf8');
 for(const block of ['match /sp_quests/{questId}','match /sp_guild_members/{guildId}'])
  assert.ok(rules.includes(block),block);
});
