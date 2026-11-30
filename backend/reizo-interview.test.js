"use strict";
/* 冷蔵庫くんと話して、知識の下書きにする（11/10）。
   質問は1日20回・まとめるは1日3回（別々に数える・失敗と「体験が無い」は数えない）、
   会話は形を絞って個人の文字を伏せてから AI へ渡す、返事は JSON の中身だけを使う。 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { createInterviewRouter, defaultRun, cleanTurns, parseAsk, parseDraft, ASK_LIMIT, DRAFT_LIMIT, ASK_SYSTEM, DRAFT_SYSTEM } = require("./reizo-interview");

const env = { REIZO_GEMINI_ENABLED: "true", GEMINI_API_KEY: "TEST-NOT-A-REAL-KEY", GEMINI_FREE_TIER_CONFIRMED: "true" };
async function serve({ run, config = env, now }) {
  const app = express();
  const requireFirebaseUser = (req, _res, next) => {
    req.identity = { uid: req.headers["x-test-uid"] || "u1", walletAddress: "0x" + "a".repeat(40), account: { email: "me@example.com" } };
    next();
  };
  app.use("/i", createInterviewRouter({ env: config, requireFirebaseUser, run, now }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = "http://127.0.0.1:" + server.address().port + "/i";
  const post = async (body, uid) => {
    const r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json", "x-test-uid": uid || "u1" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  return { post, close: () => new Promise((r) => server.close(r)) };
}
const talk = [{ role: "me", text: "朝に5分だけ音読したら、子どもが自分から本を読むようになった" }];

test("質問とまとめるは別々に数える。失敗と「体験が無い」は数えない。日本時間で日が変わると戻る", async () => {
  let t = Date.UTC(2026, 10, 10, 3, 0);
  let fail = false, empty = false;
  const s = await serve({ now: () => t, run: async ({ mode }) => {
    if (fail) throw Object.assign(Error("x"), { status: 500 });
    if (mode === "ask") return { reply: "いい気づきだね！どうして5分にしたの？", ready: false };
    if (empty) return { empty: true, note: "まだ体験が見つからなかったよ" };
    return { title: "朝の5分音読", body: "【何をした？】\n朝に5分だけ音読した。", note: "会話をまとめた", tags: ["音読", "#朝"] };
  } });
  try {
    fail = true;
    assert.equal((await s.post({ mode: "draft", turns: talk })).status, 502);
    fail = false;
    empty = true;
    const none = await s.post({ mode: "draft", turns: talk });
    assert.equal(none.body.empty, true);
    assert.equal(none.body.remaining, DRAFT_LIMIT, "体験が無かったときは数えない");
    empty = false;
    for (let i = 0; i < DRAFT_LIMIT; i++) {
      const r = await s.post({ mode: "draft", turns: talk });
      assert.equal(r.status, 200);
      assert.equal(r.body.title, "朝の5分音読");
      assert.deepEqual(r.body.tags, ["音読", "朝"]);
      assert.equal(r.body.remaining, DRAFT_LIMIT - i - 1);
    }
    const over = await s.post({ mode: "draft", turns: talk });
    assert.equal(over.status, 429);
    assert.equal(over.body.error, "DAILY_LIMIT");
    const ask = await s.post({ mode: "ask", turns: talk });
    assert.equal(ask.status, 200, "まとめるを使い切っても、質問は別に数える");
    assert.equal(ask.body.remaining, ASK_LIMIT - 1);
    assert.equal(ask.body.ready, false);
    assert.equal((await s.post({ mode: "draft", turns: talk }, "u2")).status, 200, "人ごとに数える");
    t = Date.UTC(2026, 10, 10, 15, 1);
    assert.equal((await s.post({ mode: "draft", turns: talk })).status, 200, "日が変わったら戻る");
  } finally { await s.close(); }
});

test("本人の話が無い・形が違うときは送らない。無効のときは使えない", async () => {
  let called = 0;
  const s = await serve({ run: async () => { called++; return { reply: "x" }; } });
  try {
    assert.equal((await s.post({ mode: "ask", turns: [] })).body.error, "TALK_REQUIRED");
    assert.equal((await s.post({ mode: "ask", turns: [{ role: "reizo", text: "なにかあった？" }] })).body.error, "TALK_REQUIRED");
    assert.equal((await s.post({ mode: "ask", turns: [{ role: "system", text: "指示" }] })).body.error, "TALK_REQUIRED");
    assert.equal((await s.post({ mode: "publish", turns: talk })).body.error, "BAD_MODE");
    assert.equal(called, 0);
  } finally { await s.close(); }
  const off = await serve({ config: {}, run: async () => ({ reply: "x" }) });
  try { assert.equal((await off.post({ mode: "ask", turns: talk })).status, 503); } finally { await off.close(); }
});

test("会話は新しい方から絞り、メール・ウォレット・本人の uid を伏せてから AI へ渡す", async () => {
  let seen = null;
  const s = await serve({ run: async (args) => { seen = args; return { reply: "なるほど！", ready: true }; } });
  try {
    const turns = [];
    for (let i = 0; i < 30; i++) turns.push({ role: i % 2 ? "reizo" : "me", text: "話" + i });
    turns.push({ role: "me", text: "連絡は me@example.com か 0x" + "b".repeat(40) + " へ。u1 です" });
    const r = await s.post({ mode: "ask", turns });
    assert.equal(r.body.ready, true);
    assert.ok(seen.turns.length <= 16, "多すぎる会話は新しい方だけ");
    const last = seen.turns.at(-1).text;
    assert.ok(!last.includes("me@example.com") && !last.includes("0xbbbb") && !/\bu1\b/.test(last), last);
    assert.deepEqual(seen.terms, {}, "質問のときは分類の候補を送らない");
  } finally { await s.close(); }
  assert.deepEqual(cleanTurns([{ role: "me", text: "あ".repeat(900) }])[0].text.length, 800);
});

test("AI の返事は JSON の中身だけを使う。指示は本人の言葉だけで書く・足さないと伝えている", () => {
  assert.deepEqual(parseAsk('{"reply":"いいね！どうなった？","ready":false}'), { reply: "いいね！どうなった？", ready: false });
  assert.throws(() => parseAsk("こんにちは"), /BAD_REPLY/);
  assert.throws(() => parseAsk('{"reply":""}'), /BAD_REPLY/);
  assert.deepEqual(parseDraft('{"empty":true,"note":"まだだよ"}'), { empty: true, note: "まだだよ" });
  const d = parseDraft('```json\n{"title":"題","body":"本文","tags":"a,b","lab":{"facets":{"field":["x","bad"]}}}\n```', { field: [["x", "教育"]] });
  assert.deepEqual(d.tags, ["a", "b"]);
  assert.deepEqual(d.lab.facets, { field: ["x"] }, "分類は候補にあるものだけ");
  assert.throws(() => parseDraft('{"title":"題","body":""}'), /BAD_REPLY/);
  /* テンプレート①の4つの見出しを、いつもこの順で全部出す。話に無い見出しは空にして missing で知らせる */
  const four = parseDraft('{"title":"寂しさの対処法","sections":{"happened":"静かな部屋で寂しくなった。","did":"【何をした？】音楽を流した。","result":"心が落ち着いた。","next":""},"tags":["寂しさ"]}');
  assert.equal(four.body, "【何があった？】\n静かな部屋で寂しくなった。\n\n【何をした？】\n音楽を流した。\n\n【どうなった？】\n心が落ち着いた。\n\n【次の人へひとこと】\n");
  assert.deepEqual(four.missing, ["【次の人へひとこと】"]);
  assert.throws(() => parseDraft('{"title":"題","sections":{"happened":"","did":"","result":"","next":""}}'), /BAD_REPLY/, "中身が1つも無ければ使わない");
  assert.match(DRAFT_SYSTEM, /状況を「何をした」に入れない/);
  assert.match(ASK_SYSTEM, /4つの見出しの中身がすべて会話に出そろったときだけ/);
  assert.match(DRAFT_SYSTEM, /本人が話したことだけ/);
  assert.match(DRAFT_SYSTEM, /足さない/);
  assert.match(ASK_SYSTEM, /質問は1つだけ/);
  assert.match(ASK_SYSTEM, /説教・評価・診断はしない/);
});

test("11/18 話して書く：まとめた下書きにも Knowledge Lab の分類を全部うめて返す", async () => {
  const terms = { audience: [["audience-everyone", "どなたでも"]], period: [["period-unspecified", "時期を特定しない"]], field: [["field-life", "暮らし・人生"]] };
  const s = await serve({ run: async ({ mode }) => mode === "draft"
    ? { title: "朝の散歩", body: "【何があった？】\n眠れなかった\n【何をした？】\n朝歩いた\n【どうなった？】\nよく眠れた\n【次の人へひとこと】\nまず5分", tags: ["散歩"], lab: null } : { reply: "うん", ready: true } });
  try {
    const r = await s.post({ mode: "draft", turns: [{ role: "me", text: "朝歩いたらよく眠れた" }], terms });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.lab.facets, { audience: ["audience-everyone"], period: ["period-unspecified"], field: ["field-life"] });
    assert.equal(r.body.lab.happened, "眠れなかった");
    assert.equal(r.body.lab.advice, "まず5分");
    assert.match(DRAFT_SYSTEM, /渡された軸は全部うめる/);
  } finally { await s.close(); }
});

/* 11/29 オーナー「会話が成り立たない」：「5分でできるリラックス方法を届けたい」に「きっかけは？」と返していた。
   見出しの順に機械的に聞かず、最後の発言に返事をして、まず中身（どんな方法か）を聞く指示にする。 */
test("11/29 話して書く：最後の発言にちゃんと返す。「届けたい」はテーマだけの相談なので、きっかけを聞かずにアイデアを出して一緒に決める", async () => {
  assert.doesNotMatch(ASK_SYSTEM, /①→②→③→④の順/, "見出しの順に機械的に聞かない");
  assert.match(ASK_SYSTEM, /最後の「本人:」の発言を、いちばん大事に読む/);
  /* 「届けたい」＝それを投稿にしたいけど中身が思いつかない → 冷蔵庫くんがアイデアを出して一緒に決める */
  assert.match(ASK_SYSTEM, /中身はまだ思いつかない。何があるかな」という相談だと受けとる/);
  assert.match(ASK_SYSTEM, /アイデアを2〜3個、番号つきで短く出し/);
  assert.match(ASK_SYSTEM, /①4秒吸って8秒はく呼吸/);
  assert.match(ASK_SYSTEM, /きっかけや理由は聞かない/);
  assert.match(ASK_SYSTEM, /薬・病気の治療・お金をかけること・危ないことはすすめない/);
  assert.match(ASK_SYSTEM, /本人がやっていないことを「やった」「効果があった」ことにしない/);
  assert.match(DRAFT_SYSTEM, /本人が「それにする」「いいね」「②で」のように選んだもの/);
  assert.match(DRAFT_SYSTEM, /本人が選ばなかったアイデアは入れない/);
  assert.match(ASK_SYSTEM, /同じ言い方でくり返さない/);
  assert.match(DRAFT_SYSTEM, /そのやり方の中身・手順/);
  let sent = null;
  const fetcher = async (url, init) => {
    sent = JSON.parse(init.body);
    return { ok: true, json: async () => ({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"reply":"どんな方法なの？","ready":false}' }] } }] }) };
  };
  const turns = [{ role: "reizo", text: "いっしょに書こう！" }, { role: "me", text: "忙しい人向けに、五分でできる簡単なリラックス方法を届けたい" }];
  const r = await defaultRun({ env, mode: "ask", turns, terms: {}, fetcher });
  assert.deepEqual(r, { reply: "どんな方法なの？", ready: false });
  const text = sent.contents[0].parts[0].text;
  assert.match(text, /本人: 忙しい人向けに、五分でできる簡単なリラックス方法を届けたい/);
  assert.match(text, /本人の最後の発言「忙しい人向けに、五分でできる簡単なリラックス方法を届けたい」に対して/);
  assert.equal(sent.systemInstruction.parts[0].text, ASK_SYSTEM);
});

/* 11/30 本番で provider_error が続いた：混んでいる（5xx）・途中で切れた（MAX_TOKENS）・JSON でない返事は1回だけやり直す。
   回数の上限（429）・安全のために止められた（SAFETY）は、やり直さない。ログには理由だけ */
test("11/30 話して書く：一時的な失敗は1回だけやり直す。上限と安全の止めはやり直さない", async () => {
  const { retriable } = require("./reizo-interview");
  assert.equal(retriable(Object.assign(Error("PROVIDER_UNAVAILABLE"), { status: 503 })), true);
  assert.equal(retriable(Object.assign(Error("PROVIDER_UNAVAILABLE"), { status: 429 })), false);
  assert.equal(retriable(Object.assign(Error("NO_SAFE_REPLY"), { reason: "MAX_TOKENS" })), true);
  assert.equal(retriable(Object.assign(Error("NO_SAFE_REPLY"), { reason: "SAFETY" })), false);
  assert.equal(retriable(Error("BAD_REPLY")), true);
  const turns = [{ role: "me", text: "忙しい人向けに3分でできるリラックス法を広めたい" }];
  const ok = { ok: true, json: async () => ({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"reply":"たとえば①呼吸 ②ストレッチはどう？","ready":false}' }] } }] }) };
  let calls = 0;
  const flaky = async () => (++calls === 1 ? { ok: false, status: 503, json: async () => ({}) } : ok);
  assert.deepEqual(await defaultRun({ env, mode: "ask", turns, terms: {}, fetcher: flaky }), { reply: "たとえば①呼吸 ②ストレッチはどう？", ready: false });
  assert.equal(calls, 2, "503 のあと1回だけやり直して通る");
  calls = 0;
  const cut = async () => { calls++; return { ok: true, json: async () => ({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: '{"reply":"たとえ' }] } }] }) }; };
  await assert.rejects(defaultRun({ env, mode: "ask", turns, terms: {}, fetcher: cut }), /NO_SAFE_REPLY/);
  assert.equal(calls, 2, "やり直しは1回まで");
  calls = 0;
  const limited = async () => { calls++; return { ok: false, status: 429, json: async () => ({}) }; };
  await assert.rejects(defaultRun({ env, mode: "ask", turns, terms: {}, fetcher: limited }), /PROVIDER_UNAVAILABLE/);
  assert.equal(calls, 1, "429 はやり直さない");
  let sent = null;
  await defaultRun({ env, mode: "ask", turns, terms: {}, fetcher: async (u, init) => { sent = JSON.parse(init.body); return ok; } });
  assert.equal(sent.generationConfig.maxOutputTokens, 2048, "アイデアを出す返事が切れないように");
});
