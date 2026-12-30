/* 住民クエストの決まり（2026-12-19 創業者の資料 web/walkthrough/people）。画面の見本と、隔離環境のサーバーが、この同じファイルを使う。
   依頼名・★・内容・報酬は characters.json のまま。「未決」と書いた所は仮の値で、創業者の決定を待つ（OPEN が一覧） */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.SPQuests = make(); })(this, function () {
  'use strict';
  var OPEN = {   // 未決（仮の値）
    levels: [1, 3, 5],   // 未決: パストラルの★1・★2・★3の境目（上げる知恵カードの枚数）
    once: true,          // 未決: 同じ依頼を何回できるか（仮: 1回）
    limit: 'accept',     // 未決: 夜限定・朝限定が効くのは受けるときか、終えるときか（仮: 受けるとき）
    oldest: true         // 未決: 5つ以上あるとき、どの欠片から使うか（仮: 古い順）
  };
  /* 2026-12-25 創業者「作ろう」: 30 件とも（はじめは 37 件。前の絵が無い 7 人は同じ日に削除）、終わったことをサーバーの記録で確かめる。依頼名・内容・報酬は変えず、「終わりの条件」（how）だけを足した。
     数えるのは、受けた時より後の記録だけ。1 つの行動は 1 つの依頼にだけ使える。need を全部みたすと終わり。
     post 知識を届けた ／ good ほかの人の投稿に「役に立った」 ／ try 本の「やってみた」 ／ cheer ログの👏 ／ water 水やり ／ tree みんなの水やり ／ back 自分の本を、だれかがやってみた ／ days City に来た日 ／ emu 今の Emu のクエスト */
  var LIFE = ['健康', '育児', '掃除', '睡眠', '習慣', '日常', '体調管理', '生活リズム', '整える', '休息', '新生活', '雨の日', '暮らし'], WORKS = ['仕事', '営業', '改善', '飲食店', 'お金', 'マネーリテラシー'];
  var PROOF = {
    'MC-04:1': { how: 'City のログで、ほかの人の3件に👏を送る', need: [{ kind: 'cheer', n: 3 }] },
    'MC-04:2': { how: '冷蔵庫くんが、本棚の1冊にかくれています。手がかりの本を見つけて「やってみた」を押す', need: [{ kind: 'find', n: 1, easy: true }] },
    'MC-05:1': { how: 'ほかの人の投稿2つに「役に立った」を押す', need: [{ kind: 'good', n: 2 }] },
    'MC-05:2': { how: '話すきっかけになる知識を1つ届けて、ログで、ほかの人の1件に👏を送る', need: [{ kind: 'post', n: 1 }, { kind: 'cheer', n: 1 }] },
    'MC-06:1': { how: '夜（16時〜翌4時）に、本を1冊「やってみた」にして、ひとことを残す', need: [{ kind: 'try', n: 1, line: true, night: true }] },
    'MC-06:2': { how: 'ほかの人の投稿3つに「役に立った」を押す', need: [{ kind: 'good', n: 3 }] },
    'MC-01:1': { how: 'ほかの人の本を1冊「やってみた」にして、ひとことで報告する', need: [{ kind: 'try', n: 1, line: true, others: true }] },
    'MC-01:2': { how: '自分が届けた本を、ほかの人が1回「やってみた」にする', need: [{ kind: 'back', n: 1 }] },
    'MC-02:1': { how: '本を3冊「やってみた」にして、それぞれひとことで報告する（むずかしかった、でもよい）', need: [{ kind: 'try', n: 3, line: true }] },
    'MC-02:2': { how: '本を1冊やってみて「むずかしかった」を選び、学びをひとこと残す', need: [{ kind: 'try', n: 1, line: true, k: 'むずかしかった' }] },
    'MC-03:1': { how: 'ほかの人の本を2冊「やってみた」にして、ひとことを残し、自分の考えを知識として1つ届ける', need: [{ kind: 'try', n: 2, line: true, others: true }, { kind: 'post', n: 1 }] },
    'MC-03:2': { how: 'ほかの人の本を2冊「やってみた」にして、書いた人へひとことを届ける', need: [{ kind: 'try', n: 2, line: true, others: true }] },
    'NPC-13:1': { how: '本を1冊やってみて「できた」を選ぶ', need: [{ kind: 'try', n: 1, k: 'できた' }] },
    'NPC-08:1': { how: '冷蔵庫くんが、本棚の2冊にかくれています。手がかりの本を見つけて「やってみた」を押す', need: [{ kind: 'find', n: 2 }] },
    'NPC-09:1': { byTime: { morning: { how: '朝の依頼: 本を1冊「やってみた」にする', need: [{ kind: 'try', n: 1 }] }, day: { how: '昼の依頼: ほかの人の投稿1つに「役に立った」を押す', need: [{ kind: 'good', n: 1 }] }, night: { how: '夜の依頼: City のログで、ほかの人の1件に👏を送る', need: [{ kind: 'cheer', n: 1 }] } } },
    'NPC-10:1': { how: 'Emu で知識を1つ投稿して公開する', need: [{ kind: 'post', n: 1 }] },
    'NPC-11:1': { how: '本を1冊「やってみた」にして、今日のことをひとこと残す', need: [{ kind: 'try', n: 1, line: true }] },
    'NPC-12:1': { how: 'City のログで、ほかの人の1件に👏を送る', need: [{ kind: 'cheer', n: 1 }] },
    'NPC-14:1': { how: 'テーマを2つ以上つけて、知識を1つ届ける', need: [{ kind: 'post', n: 1, tags: 2 }] },
    'NPC-15A:1': { how: 'ほかの人の投稿1つに「役に立った」を押す', need: [{ kind: 'good', n: 1 }] },
    'NPC-15B:1': { how: 'ほかの人の本を1冊「やってみた」にして、その知恵をひとことで渡す', need: [{ kind: 'try', n: 1, line: true, others: true }] },
    'NPC-16:1': { how: 'ほかの人の本を2冊「やってみた」にして、ひとことを返す', need: [{ kind: 'try', n: 2, line: true, others: true }] },
    'NPC-17:1': { how: 'City のログで、ほかの人の2件に👏を送る', need: [{ kind: 'cheer', n: 2 }] },
    'NPC-06:1': { how: '知恵の木に水をやる（1回で★1、3回で★2、5回で★3）', need: [{ kind: 'water', levels: OPEN.levels }] },
    'NPC-07:1': { how: '自分も1回水をやり、みんなの水やりを合わせて5回ふやす', need: [{ kind: 'water', n: 1 }, { kind: 'tree', n: 5 }] },
    'NPC-02:1': { how: '3か月より前に届いた本を1冊「やってみた」にする', need: [{ kind: 'try', n: 1, old: 90 }] },
    'NPC-03:1': { how: '仕事やお金の本（テーマ: 仕事・営業・改善・飲食店・お金）を1冊「やってみた」にする', need: [{ kind: 'try', n: 1, themes: WORKS }] },
    'NPC-04:1': { how: '200文字以上の知識を1つ届ける', need: [{ kind: 'post', n: 1, chars: 200 }] },
    'NPC-05:1': { how: '本を3冊「やってみた」にして、ひとことを残す（「できた」「むずかしかった」「発見があった」のうち2種類以上）', need: [{ kind: 'try', n: 3, line: true, kinds: 2 }] },
    'NPC-01:1': { how: 'ほかの人の投稿2つに「役に立った」を押す', need: [{ kind: 'good', n: 2 }] }
  };
  /* 受けた時に決まる条件（日替わりは、受けた時間帯の分） */
  function terms(id, time) { var p = PROOF[id]; return p && p.byTime ? p.byTime[time] || p.byTime.morning : p; }
  /* 朝・昼・夜。ロゴ画面（既存 Emu の起動画面）と同じ区切り。ほかの場所で時刻を判定しない */
  function timeOfDay(d) { var h = (d || new Date()).getHours(); return h >= 4 && h < 10 ? 'morning' : h >= 10 && h < 16 ? 'day' : 'night'; }
  /* 2026-12-20: 後ろ姿の絵が届いたので、正面の絵が無い 7 人も City に立ち、依頼も出す（31 人全員） */
  function shown(data) { return data.characters.slice(); }
  function list(data) {
    var r = []; shown(data).forEach(function (c) { c.quests.forEach(function (q, i) { r.push({ id: c.id + ':' + (i + 1), who: c, title: q.title, stars: q.stars, description: q.description, reward: q.reward, only: /夜限定/.test(q.description) ? 'night' : /朝の時間帯限定/.test(q.description) ? 'morning' : '' }); }); }); return r;
  }
  function find(data, id) { var q = list(data).find(function (x) { return x.id === id; }); if (!q) throw Error('unknown_quest'); return q; }
  function ranged(q) { return /〜/.test(q.reward); }
  function prize(data, q, level) {
    var m = /^(.+?)×(\d+)(?:〜(\d+))?$/.exec(q.reward), n = m && +m[2]; if (!m) throw Error('unknown_reward');
    if (m[3]) { if ([1, 2, 3].indexOf(level) < 0) throw Error('level_required'); n = level; }
    if (m[1] === data.rewards.ticket) return { tickets: n, kind: m[1], n: n };
    if (data.rewards.fragments.indexOf(m[1]) < 0) throw Error('unknown_reward'); return { tickets: 0, kind: m[1], n: n };
  }
  function empty() { return { on: {}, done: {}, pieces: [], tickets: 0 }; }
  function copy(s) { s = s || empty(); return { on: Object.assign({}, s.on), done: Object.assign({}, s.done), pieces: (s.pieces || []).slice(), tickets: s.tickets || 0, used: (s.used || []).slice() }; }
  /* 確かめた記録を使う。同時に押されても、同じ記録を 2 つの依頼に使わない */
  function spend(s, id, p) {
    if (!s.on[id].base || JSON.stringify(s.on[id].base) !== p.seen || p.take.some(function (x) { return s.used.indexOf(x) >= 0; })) throw Error('not_yet');
    s.used = s.used.concat(p.take).slice(-600);
    Object.keys(s.on).forEach(function (o) { var b = s.on[o].base; if (o === id || !b) return; b = Object.assign({}, b); Object.keys(p.spend).forEach(function (k) { if (b[k] !== undefined) b[k] += p.spend[k]; }); s.on[o] = Object.assign({}, s.on[o], { base: b }); });
  }
  /* 次の状態を返す。できないときは理由の名前で throw。
     proof（サーバーだけが作る）: 受けるとき = 覚えておく基準。終えるとき = { take: 使う記録の番号, spend: 使う回数, seen: 確かめたときの基準 }。見本は true */
  function act(data, state, what, id, level, now, proof) {   // proof: 受けるときはサーバーが覚えておく基準、終えるときは確かめた結果（true）
    var s = copy(state), q, p;
    if (what === 'exchange') { var need = data.rewards.fragmentsPerTicket; if (s.pieces.length < need) throw Error('not_enough_pieces'); s.pieces.splice(0, need); s.tickets++; return s; }
    q = find(data, id); if (s.done[id]) throw Error('already_done');
    if (what === 'accept' && s.on[id] && (s.on[id].base || !proof || typeof proof !== 'object')) return s;   // もう受けている。もう一度押しても、数え始めは動かさない
    if (what === 'accept') { if (q.only && q.only !== timeOfDay(now)) throw Error('wrong_time'); s.on[id] = proof && typeof proof === 'object' ? proof : true; return s; }
    if (what === 'cancel') { delete s.on[id]; return s; }
    if (what === 'finish') { if (!s.on[id]) throw Error('not_accepted'); if (!proof) throw Error('not_yet'); if (proof !== true) spend(s, id, proof); p = prize(data, q, level); delete s.on[id]; s.done[id] = p.kind + '×' + p.n; if (p.tickets) s.tickets += p.n; else for (var i = 0; i < p.n; i++) s.pieces.push(p.kind); return s; }
    throw Error('unknown_action');
  }
  return { OPEN: OPEN, PROOF: PROOF, terms: terms, timeOfDay: timeOfDay, shown: shown, list: list, find: find, ranged: ranged, prize: prize, empty: empty, act: act };
});
