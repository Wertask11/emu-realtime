/* City のアバター（2026-12-30 創業者「公式パスをアバターにしよう」）。
   City（Unity）が自分の位置を data-hub-me に出し、hubPeerSkin・hubPeers を持っている版のときだけ動く。前の版の City では何もしない。
   近くの人の姿は City が 3D の中に立てる。ここは、サーバーとのやり取りと、絵（公式パスの姿＋名前）を作るだけ。
   City が見えていない間はつながない。「隠す」を選ぶと、自分の位置はだれにも届かない（決めるのはサーバー）。 */
(function () {
  'use strict';
  if (window.SPCityPeers) return;
  var frame = null, ws = null, me = null, timer = 0, send = 0, wait = 0, tries = 0, sent = '', names = {}, last = {}, near = 0, dock = null, tray = null, seen = {}, back = {}, asked = false, joining = false, off = false;
  var NAMES = { p0: '住民の姿', p3: '第三弾', p3x: '第三弾 premium' };
  function label(k) { var m = /^p([12])-(\d+)$/.exec(k); return m ? (m[1] === '1' ? '第一弾 ' + m[2] : '第二弾 No.' + m[2]) : NAMES[k] || k; }
  function win() { try { var w = frame && frame.contentWindow; return w && typeof w.hubPeers === 'function' && typeof w.hubPeerSkin === 'function' ? w : null; } catch (e) { return null; } }
  function pose() { try { return frame.contentDocument.documentElement.getAttribute('data-hub-me') || ''; } catch (e) { return ''; } }
  function shown() { var h = document.getElementById('spCityHud'); return !document.hidden && h && !h.hidden; }
  async function api(b) { var r = await fetch('/api/phase02/city/avatar', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }), j = await r.json().catch(function () { return {}; }); if (!r.ok) throw Error(j.error || 'ng'); return j; }
  /* リアクション: [名前, 絵文字, 読み上げ, City の中の動き]。City の体は 3 つの動きだけを知っているので、近いものにする。絵文字は名前の代わりに頭の上へ出す */
  var ACTS = [['wave', '👋', '手を振る', 'wave'], ['clap', '👏', '拍手', 'jump'], ['laugh', '😄', '笑う', 'jump'], ['love', '❤️', '大好き', 'nod'], ['good', '👍', 'いいね', 'nod'], ['party', '🎉', 'おめでとう', 'jump'], ['wow', '😲', 'びっくり', 'jump'], ['bow', '🙇', 'ありがとう', 'nod']];
  function act(e) { return ACTS.filter(function (a) { return a[0] === e; })[0]; }
  var pics = {}; function picture(s, f) { var i = pics[s]; if (i && i.complete && i.width) return f(i); i = new Image(); i.onload = function () { pics[s] = i; f(i); }; i.src = '/hud/peers/' + s + '.png'; }
  /* 絵: 横に並んだコマの 1 つずつに名前を書く。City には base64 だけを渡す */
  function art(k, look, mark) {
    picture(look.s, function (i) {
      try {
        var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = win() && win().hubPeerFrames ? i.width : 256; c.height = 320; g.drawImage(i, 0, 0); var t = String(look.n || 'SchoolPark の住民').slice(0, 16);
        g.font = '700 22px system-ui,"Noto Sans JP",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; while (g.measureText(t).width > 214 && t.length > 2) t = t.slice(0, -2) + '…'; var w = g.measureText(t).width + 26, d = g.getImageData(0, 0, 256, 320).data, top = 0; while (top < 320 * 256 && d[top * 4 + 3] < 200) top++; var y = Math.max(28, Math.floor(top / 256) - 28);   // 名前は、姿のすぐ上
        if (mark) { var my = Math.max(44, y - 8); g.font = '46px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; for (var q = 128; q < c.width; q += 256) { g.fillStyle = '#FBF5E9'; g.strokeStyle = '#2f2418'; g.lineWidth = 4; g.beginPath(); g.arc(q, my, 38, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#2f2418'; g.fillText(mark, q, my + 3); } }
        else for (var x = 128; x < c.width; x += 256) { g.fillStyle = 'rgba(47,36,24,.86)'; g.beginPath(); if (g.roundRect) g.roundRect(x - w / 2, y - 17, w, 34, 17); else g.rect(x - w / 2, y - 17, w, 34); g.fill(); g.fillStyle = '#FBF5E9'; g.fillText(t, x, y + 1); }
        var u = win(); if (u) u.hubPeerSkin(k, c.toDataURL('image/png').split(',')[1]);
      } catch (e) { console.warn('PEER_SKIN_FAILED'); }
    });
  }
  /* 4001 = 10 分ごとの確かめ直し、4009 = 同じ人が別の画面で開いた。本番では切れた合図がおくれて番号も届かないので、サーバーは先に文字（x）で知らせてくる */
  function ended(code) { shut(code === 4001); wait = Date.now() + (code === 4001 ? 0 : code === 4009 ? 6e4 : Math.min(6e4, 3000 * Math.pow(2, tries++))); }
  function heard(e) {
    var j, u = win(); try { j = JSON.parse(e.data); } catch (x) { return; } if (typeof j.x === 'number') return ended(j.x); if (!u || !Array.isArray(j.l)) return;
    if (j.s) for (var k in j.s) if (/^[a-z0-9]{6,12}$/.test(k) && /^p(0|1-\d+|2-\d+|3x?)$/.test(j.s[k].s)) { names[k] = j.s[k]; last[k] = Date.now(); art(k, j.s[k]); }
    /* City が覚えておく絵は 40 人分まで。しばらく離れていて戻った人には、もう一度渡す */
    j.l.forEach(function (x) { if (names[x.k] && Date.now() - (last[x.k] || 0) > 6000) art(x.k, names[x.k]); last[x.k] = Date.now(); });
    /* 初めて届いた数を基準にし、増えたら 3 秒だけ絵文字を出す */
    j.l.forEach(function (x) {
      var a = act(x.e), n = names[x.k]; if (n && a && seen[x.k] !== undefined && x.c !== seen[x.k]) { art(x.k, n, a[1]); clearTimeout(back[x.k]); back[x.k] = setTimeout(function () { delete back[x.k]; if (names[x.k]) art(x.k, names[x.k]); }, 3000); }
      seen[x.k] = x.c; if (a) x.e = a[3];
    });
    near = j.l.length; try { u.hubPeers(JSON.stringify({ l: j.l })); } catch (x) { console.warn('PEERS_FAILED'); } wave();
  }
  function push() { if (!ws || ws.readyState !== 1) return; var v = pose(); if (!v || v === sent) return; try { var p = JSON.parse(v); ws.send(JSON.stringify({ p: p.p, r: p.r, m: p.m })); sent = v; } catch (e) { } }
  function shut(keep) { clearInterval(send); send = 0; if (!keep) near = 0; sent = ''; var w = ws; ws = null; if (w) { w.onclose = null; try { w.close(); } catch (e) { } } var u = win(); if (!keep && u && Object.keys(names).length) try { u.hubPeers('{"l":[]}'); } catch (e) { } wave(); }
  async function join() {
    if (joining || ws || off || Date.now() < wait) return; joining = true;
    try {
      me = await api({ join: true }); if (!me.on) { off = true; joining = false; shut(); return; }
      if (window.SPCityLog && window.SPCityLog.draw) window.SPCityLog.draw();
      if (me.first && !me.hide && !asked) { asked = true; ask(); }
      var w = ws = new WebSocket(me.url), t = me.ticket; me.ticket = '';
      w.onopen = function () { tries = 0; w.send(JSON.stringify({ t: t })); sent = ''; wave(); clearInterval(send); send = setInterval(push, 300); };
      w.onmessage = heard;
      w.onclose = function (e) { if (ws === w) ended(e.code); };
    } catch (e) { shut(); wait = Date.now() + Math.min(12e4, 5000 * Math.pow(2, tries++)); }
    joining = false;
  }
  function guided() { var t = window.CityTour; return !!(t && t.isRunning && t.isRunning()); }
  function tick() { if (tip) tip.hidden = guided(); if (win() && pose() && shown()) join(); else if (ws) shut(); }
  /* 右はしの丸いボタン: いまの自分の姿（押すと選べる）と、近くに人がいるときだけリアクション */
  function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; if (t === 'button') n.type = 'button'; return n; }
  function focusCity() { try { frame.contentWindow.focus(); } catch (e) { } }
  function react(a) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ e: a[0] })); if (window.SPCitySound) window.SPCitySound.play('page');
    var f = el('span', 'cp-float', a[1]); f.setAttribute('aria-hidden', 'true'); dock.appendChild(f); setTimeout(function () { f.remove(); }, 1400);   // 自分の体は見えないので、送ったことを絵文字で見せる
    folded(true); focusCity();
  }
  function folded(v) { if (!tray) return; tray.hidden = v; dock.querySelector('.cp-act').setAttribute('aria-expanded', String(!v)); }
  function wave() {
    var on = !!(me && me.on && ws); if (!dock) {
      if (!on) return; dock = el('div', 'cp-dock');
      var m = el('button', 'cp-me'), b = el('button', 'cp-act', '👋'); m.innerHTML = '<i></i>'; m.onclick = function () { folded(true); if (window.SPCityLog) window.SPCityLog.me(); };
      tray = el('div', 'cp-tray'); tray.setAttribute('role', 'group'); tray.setAttribute('aria-label', 'リアクション'); tray.hidden = true;
      ACTS.forEach(function (a) { var x = el('button', ''); x.dataset.act = a[0]; x.innerHTML = '<span aria-hidden="true">' + a[1] + '</span><small>' + a[2] + '</small>'; x.onclick = function () { react(a); }; tray.appendChild(x); });
      b.setAttribute('aria-label', '近くの人にリアクションする'); b.setAttribute('aria-expanded', 'false'); b.onclick = function () { folded(!tray.hidden); };
      dock.appendChild(m); dock.appendChild(b); dock.appendChild(tray); (document.getElementById('spCityHud') || document.body).appendChild(dock);
    }
    dock.hidden = !on; if (!on) return; var i = dock.querySelector('.cp-me'), can = near > 0 && !me.hide;
    if (i.dataset.skin !== me.skin) { i.dataset.skin = me.skin; i.firstChild.style.backgroundImage = 'url(/hud/peers/' + me.skin + '.png)'; }
    i.classList.toggle('is-off', !!me.hide); i.setAttribute('aria-label', 'わたしの姿（' + (me.hide ? '隠しています' : label(me.skin)) + '）。押すと変えられます'); dock.querySelector('.cp-act').hidden = !can; if (!can) folded(true);
  }
  var tip = null;
  function ask() {
    if (tip) return; tip = el('div', 'cp-ask'); tip.hidden = guided(); tip.innerHTML = '<p>近くの人に、あなたの姿と名前が見えます。姿は、右の丸いボタンでいつでも変えたり隠したりできます。</p><button type="button">姿を変える</button><button type="button">このままでいい</button>';
    var b = tip.querySelectorAll('button'); b[0].onclick = function () { tip.remove(); if (window.SPCityLog) window.SPCityLog.me(); }; b[1].onclick = function () { tip.remove(); api({ hide: false }).catch(function () { }); focusCity(); }; (document.getElementById('spCityHud') || document.body).appendChild(tip);
  }
  /* 「わたしの姿」（ログの中の窓に出す） */
  function form(box, say) {
    if (!me || !me.on) return; box.textContent = '';
    var p = document.createElement('p'); p.textContent = '近くの人に見える姿です。あなたが持っている公式パスの姿だけが出ます。第一弾・第三弾は、運営が持っている人を登録すると出ます。'; box.appendChild(p);
    var g = document.createElement('div'); g.className = 'cp-skins'; box.appendChild(g);
    me.skins.forEach(function (k) { var b = document.createElement('button'); b.type = 'button'; b.dataset.skin = k; b.setAttribute('aria-pressed', String(me.skin === k)); b.setAttribute('aria-label', label(k)); b.innerHTML = '<i style="background-image:url(/hud/peers/' + k + '.png)"></i><small>' + label(k) + '</small>'; b.onclick = function () { set({ skin: k }, '「' + label(k) + '」の姿にしました。'); }; g.appendChild(b); });
    var h = document.createElement('button'); h.type = 'button'; h.className = 'cp-hide'; h.textContent = me.hide ? '姿を見せる' : '姿を隠す'; h.onclick = function () { set({ hide: !me.hide }, me.hide ? 'ほかの人に、あなたの姿が見えるようになりました。' : 'ほかの人から、あなたの姿は見えません。'); }; box.appendChild(h);
    async function set(v, done) { try { var j = await api(v); me = Object.assign(me, j); if (tip) tip.remove(); form(box, say); say(done); wave(); } catch (e) { say('うまくいきませんでした。少し待ってから、もう一度お試しください。'); } }
  }
  window.SPCityPeers = {
    attach: function (f) { frame = f; off = false; asked = false; clearInterval(timer); timer = setInterval(tick, 1000); },
    detach: function () { clearInterval(timer); shut(); frame = null; me = null; names = {}; last = {}; seen = {}; if (tip) { tip.remove(); tip = null; } },
    on: function () { return !!(me && me.on); }, form: form, near: function () { return near; }
  };
  document.addEventListener('visibilitychange', function () { if (document.hidden) shut(); });
})();
