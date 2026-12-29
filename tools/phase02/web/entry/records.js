/* パスポートの中身（記録・価値プロフィール・星空・マイライブラリー）。出典: 既存 Emu の index.html
   openSpPassport（1〜3 ページ目の行・文）／showEmuValueProfile（#emuValueProfile）／openRoom2・_emuSendStarCounts・_emuSendStarLayout（星空は Emu_room2 の複製そのもの）。
   d.rec: undefined=読み込み中 / null=読めなかった / false=まだ記録の無い新しいパスポート / それ以外=記録。読めなかったものを 0 と書かない */
(function (SP) {
  'use strict';
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }, hex = function (c) { return /^#[0-9a-f]{6}$/i.test(c) ? c : '#6E695C'; };
  var row = function (k, v) { return '<div class="spp-row"><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }, tag = function (k, t) { return '<span class="spp-state ' + k + '">' + t + '</span>'; }, note = function (t) { return '<p class="spp-note">' + t + '</p>'; };
  var day = function (ms) { var d = new Date(Number(ms)); return !ms || isNaN(d) ? '—' : d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'; };
  var UNREAD = '<span class="bk-unk">読み込めませんでした</span>', all = false, over = null, back = null;
  var R = SP.records = {};

  /* 1 ページ目: 証明写真・入った日・入り方・区分・Camellia ID・内部アドレス */
  var AGAIN = '<button type="button" class="spp-star-claim bk-effort" data-bk="again">もう一度</button>', why = function (d) { return { slow: '記録を読むのに時間がかかっています。このまま待つか、もう一度お試しください。', offline: '通信が切れていて、記録を読めませんでした。', login: 'ログインの時間が切れたので、記録を読めませんでした。もう一度押しても出ないときは、ログインし直してください。', other: 'ログインしている人が変わりました。もう一度押すと、いまの人のパスポートを開きます。' }[d.recWhy] || '記録を読み込めませんでした。少し待ってから、もう一度お試しください。'; };
  R.photo = function (d) { return d.avatar ? '<img src="' + esc(d.avatar) + '" alt="">' : ''; };
  R.joined = function (d) { return d.joined ? esc(d.joined) : d.rec && d.rec.joined ? day(d.rec.joined) : ''; };
  R.holder = function (d) { var r = d.rec; if (!r) return ''; return row('区分', r.tier ? esc(r.tier) + (d.pass === 'verified' ? '（公式パスあり）' : '') : UNREAD) + (r.camelliaId ? row('Camellia ID', esc(r.camelliaId)) : '') + (r.internal ? row('内部アドレス', esc(r.internal)) : ''); };

  /* 2 ページ目: SchoolPark の記録 */
  R.list = function (d) {
    var r = d.rec; if (r === undefined) return row('記録', '読み込んでいます…'); if (r === null) return note(why(d)) + AGAIN;
    if (!r) return note('まだ記録はありません。City で学んだこと、つくったことが、ここに増えていきます。');
    var q = r.quests, g = r.guilds, h = row('投票した議題', r.votes == null ? UNREAD : r.votes + '件');
    if (!q) h += row('完走したクエスト', UNREAD);
    else {
      h += row('完走したクエスト', q.reduce(function (n, x) { return n + (x.founder ? 0 : x.rounds); }, 0) + '件');
      (all ? q : q.slice(0, 10)).forEach(function (x) { h += row('　' + day(x.at), (x.guild ? '<span class="bk-guild" data-c="' + hex(x.color) + '">' + esc(x.guild) + '</span>' : '') + esc((x.label ? x.label + ' ' : '') + x.title) + (!x.founder && x.rounds > 1 ? '<span class="bk-round">' + x.rounds + '周</span>' : '')).replace('spp-row', 'spp-row spp-done-row'); });
      if (!all && q.length > 10) h += row('', '<button type="button" class="spp-star-claim" data-rec="more">残り' + (q.length - 10) + '件を見る</button>');
    }
    if (r.limited && r.limited.length) { h += row('限定星', r.limited.length + '個'); r.limited.forEach(function (x) { h += row('　' + day(x.at), '<span class="bk-guild" data-c="' + hex(x.color) + '" data-ink>星</span>' + esc(x.label)); }); }
    return h + row('参加ギルド', !g ? UNREAD : g.joined.map(esc).join(' / ') || 'まだありません') + row('応援ギルド', !g ? UNREAD : g.supported.map(esc).join(' / ') || 'まだありません');
  };
  R.starDoor = function () { return '<button type="button" class="spp-star" data-rec="star">星空を見る<small>Quest・探究・制作・貢献・実績。これまでの記録を見る</small></button>'; };
  R.valueDoor = function () { return '<button type="button" class="spp-star spp-value" data-rec="value">価値プロフィールを見る<small>Emu に積み上がっている、あなたが渡した価値を見る</small><img class="spp-door-reizo" src="emu/ehon/common/reizo-happy.webp" alt="" width="118" height="118"></button>'; };
  R.paint = function (root) { root.querySelectorAll('.bk-guild').forEach(function (e) { e.style.backgroundColor = e.dataset.c; }); };

  /* 重ねて開く画面。閉じると、もとのページへ戻る */
  function close() { if (!over) return; over.remove(); over = null; shown = ''; removeEventListener('message', starMail); if (back && back.isConnected) back.focus(); }
  function open(cls, label, html) { close(); back = document.activeElement; over = document.createElement('section'); over.className = 'bk-over ' + cls; over.setAttribute('role', 'dialog'); over.setAttribute('aria-modal', 'true'); over.setAttribute('aria-label', label); over.innerHTML = html; document.body.appendChild(over); over.querySelector('[data-rec=close]').focus(); }
  R.close = close; R.opened = function () { return !!over; };
  var CL = '<button type="button" class="emu-value-back" data-rec="close" aria-label="パスポートに戻る">✕ パスポートに戻る</button>', wait = function (d) { return d.rec === undefined ? '読み込んでいます…' : d.rec === null ? why(d) + '<br>' + AGAIN : ''; }, shown = '', shownRec;

  /* 価値プロフィール */
  function event(t, s) { return '<div class="eth-event"><span class="eth-event-dot" aria-hidden="true"></span><div><strong>' + esc(t) + '</strong>' + (s ? '<p>' + esc(s) + '</p>' : '') + '</div></div>'; }
  R.value = function (d) {
    var r = d.rec, v = r && r.value, w = wait(d), m = function (t, n, u) { return '<div class="eth-metric"><span>' + t + '</span><strong>' + (w ? '—' : !r ? '0' + u : n == null ? '—' : n + u) + '</strong></div>'; };
    v = v || { events: [] }; var voices = r && r.voices, by = {}, order = [];
    (voices || []).forEach(function (x) { if (!by[x.title]) { by[x.title] = []; order.push(x.title); } by[x.title].push(x); });
    open('bk-value', '価値プロフィール', CL + '<div class="eth-profile"><aside class="eth-card eth-profile-summary"><div class="eth-profile-head"><span class="eth-badge">VALUE PROFILE</span></div><h2>あなたが渡した価値</h2><p>日常の記録ではなく、誰かへ届き、改善され、学びになった価値だけを残します。</p><div class="eth-metric-list">' +
      m('役に立った人', v.people, '人') + m('役に立った回数', v.helpful, '回') + m('採用したChange', v.adopted, '件') + m('改善に参加', v.given, '回') + m('採用された改善', v.accepted, '件') + m('受け取った学び', v.learned, '件') + m('募集へ届けた知識', v.delivered, '件') + m('学びへ昇華', v.elevated, '件') + '</div></aside><div class="eth-profile-main">' +
      '<div class="eth-card"><div class="eth-section-head"><div><h3>届いた声</h3><p>あなたの知識に「役に立った」を押した人が、選んだ理由と、書いてくれた言葉です。</p></div></div>' + (w || r && !voices ? '<p class="eth-loading">' + (w || '届いた声を読めませんでした。少し待ってから開き直してください。') + '</p>' : !order.length ? '<p class="eth-loading">まだ届いていません。あなたの知識が誰かの役に立ったとき、その理由と言葉がここに並びます。</p>' :
        order.map(function (t) { return '<div class="bk-voice"><b>' + esc(t) + '</b> <small>' + by[t].length + '人から</small><ul>' + by[t].map(function (x) { return '<li><b>' + esc(x.who) + '</b> <small>' + day(x.at) + '</small>' + (x.reasons.length ? '<div class="bk-chips">' + x.reasons.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' : '') + (x.note ? '<p>' + esc(x.note) + '</p>' : '') + '</li>'; }).join('') + '</ul></div>'; }).join('')) + '</div>' +
      '<div class="eth-card"><div class="eth-section-head"><div><h3>残った価値</h3><p>投稿数ではなく、他者への影響を表示します。</p></div></div><div class="eth-timeline">' + (w ? '<div class="eth-loading">' + w + '</div>' : v.events.length ? v.events.map(function (e) { return event(e[0], e[1]); }).join('') : r && !v.read ? event('価値を読み込めませんでした', '時間をおいて、もう一度開いてください。') : event('最初の価値を届けよう', '投稿がGoodまたはChangeを受けると、ここに追加されます。')) + '</div></div></div></div>' + (d.where ? '<p class="bk-where">' + d.where + '</p>' : '')); shown = 'value'; shownRec = r;
  };
  /* マイライブラリー（自分が届けた知識。下書きと書き直しは Emu 側の機能） */
  R.library = function (d) {
    var r = d.rec, w = wait(d), l = r ? r.library : [];
    open('bk-value', 'マイライブラリー', CL + '<div class="bk-lib"><div class="eth-card"><div class="eth-section-head"><div><h3>マイライブラリー</h3><p>あなたが届けた知識です。</p></div></div>' + (w || !l ? '<p class="eth-loading">' + (w || '読み込めませんでした。') + '</p>' : !l.length ? '<p class="eth-loading">まだ記録がありません。知識を投稿し、誰かに届くとここに残ります。</p>' : l.map(function (x) { return '<div class="bk-voice"><b>' + esc(x.title) + '</b> <small>' + day(x.at) + '</small>' + (x.body ? '<p>' + esc(x.body) + '</p>' : '') + '<small>Good ' + x.good + '・Change ' + x.change + '</small></div>'; }).join('')) + '</div></div>' + (d.where ? '<p class="bk-where">' + d.where + '</p>' : '')); shown = 'library'; shownRec = r;
  };
  /* 星空。数は親が数えて渡し、並べ替えはこの端末だけに残す */
  var star = null;
  function post(m) { if (star && star.frame.contentWindow) star.frame.contentWindow.postMessage(m, location.origin); }
  function counts() { if (!star) return; var r = star.d.rec; if (r === undefined) return; post({ type: 'EMU_STAR_COUNTS', counts: r === false ? { post: 0, nft: 0, discussion: 0, learning: 0, change: 0, guilds: [], limited: [] } : r && r.stars || null }); }
  function layout() { var v = {}; try { v = JSON.parse(localStorage.getItem(star.key)) || {}; } catch (e) { } post({ type: 'EMU_STAR_LAYOUT', ok: true, layout: v }); }
  function starMail(e) { if (!star || e.source !== star.frame.contentWindow || e.origin !== location.origin || !e.data) return; if (e.data.type === 'EMU_STAR_LAYOUT_RELOAD') layout(); else if (e.data.type === 'EMU_STAR_LAYOUT_SAVE') { try { localStorage.setItem(star.key, JSON.stringify(e.data.layout || {})); } catch (x) { post({ type: 'EMU_STAR_LAYOUT_SAVED', ok: false }); } } }
  R.star = function (d) {
    open('bk-sky', '星空', '<iframe title="星空"></iframe><button type="button" id="room2CloseBtn" data-rec="close">✕ 星空を閉じる</button>'); var f = over.querySelector('iframe'), n = 0; for (var i = 0; i < d.id.length; i++) n = (n * 31 + d.id.charCodeAt(i)) >>> 0;
    star = { frame: f, d: d, key: 'sp_star_layout_' + n.toString(36) }; try { if (d.name) localStorage.setItem('ches_name', d.plain || d.name); } catch (e) { }
    addEventListener('message', starMail); f.onload = function () { post({ type: 'EMU_OPEN_STAR' }); counts(); layout(); }; f.src = '/Emu_room2/index.html?star=1';
  };
  R.late = function (d) { if (star && over && over.classList.contains('bk-sky')) { star.d = d; counts(); } else if (over && shown && d.rec !== shownRec) R[shown](d); };   // 記録が後から届いたとき
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-rec]'); if (!b) return; var a = b.dataset.rec; e.preventDefault();
    if (a === 'close') close(); else if (a === 'more') { all = true; SP.book.paint(); } else if (SP.book.d) R[a](SP.book.d);
  });
  document.addEventListener('keydown', function (e) { if (over && (e.key === 'Escape' || /^Arrow/.test(e.key))) { e.stopImmediatePropagation(); if (e.key === 'Escape') close(); } }, true);

  /* 見本の記録（実在の人の記録ではない） */
  var T = Date.parse('2026-11-30T03:00:00Z'), D = 864e5;
  R.sample = { joined: Date.parse('2026-04-10T03:00:00Z'), tier: 'Emu forS plus', internal: '0x5a31…（見本）', camelliaId: '', votes: 4, guilds: { joined: ['LEARN', 'WORK'], supported: ['LEARN'] },
    quests: [{ label: '#003 LEARN', title: '見本のクエスト：だれかに教えてみる', guild: 'LEARN', color: '#0F5C3F', rounds: 2, at: T }, { label: '#002 WORK', title: '見本のクエスト：仕事を1つ小さくする', guild: 'WORK', color: '#8A4B2A', rounds: 1, at: T - 20 * D }], limited: [{ label: '見本の限定星', color: '#D4A843', at: T - 40 * D }],
    value: { people: 12, helpful: 31, adopted: 3, given: 6, accepted: 2, learned: 18, delivered: 4, elevated: 2, read: true, events: [['「見本の知識」が誰かに届いた', '9 Good・2 Changeが、この知識の価値として残っています。'], ['「見本の知識 2」の改善が採用された', '具体的なChangeを投稿者へ渡しました。'], ['「見本の知識 3」から学びを受け取った', 'Goodを通じて、役立った知識として残しました。']] },
    voices: [{ title: '見本の知識', who: '見本の人', reasons: ['すぐ試せた', '分かりやすい'], note: '見本の言葉です。', at: T - 3 * D }], library: [{ title: '見本の知識', body: '見本の本文です。', at: T - 30 * D, good: 9, change: 2 }],
    stars: { post: 3, nft: 2, discussion: 4, learning: 18, change: 2, guilds: [{ key: 'quest:learn', label: 'LEARN星', color: '#0F5C3F', order: 0, count: 2 }, { key: 'quest:work', label: 'WORK星', color: '#8A4B2A', order: 1, count: 1 }], limited: [{ key: 'limited:sample', label: '見本の限定星', color: '#D4A843', count: 1 }] } };
})(window.SP);
