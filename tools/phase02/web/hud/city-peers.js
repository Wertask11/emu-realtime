/* City のアバター（2026-12-30 創業者「公式パスをアバターにしよう」）。
   City（Unity）が自分の位置を data-hub-me に出し、hubPeerSkin・hubPeers を持っている版のときだけ動く。前の版の City では何もしない。
   近くの人の姿は City が 3D の中に立てる。ここは、サーバーとのやり取りと、絵（公式パスの姿＋名前）を作るだけ。
   City が見えていない間はつながない。「隠す」を選ぶと、自分の位置はだれにも届かない（決めるのはサーバー）。 */
(function () {
  'use strict';
  if (window.SPCityPeers) return;
  var frame = null, ws = null, me = null, timer = 0, send = 0, wait = 0, tries = 0, sent = '', names = {}, last = {}, near = 0, btn = null, asked = false, joining = false, off = false;
  var NAMES = { p3: '第三弾', p3x: '第三弾 premium' };
  function label(k) { var m = /^p([12])-(\d+)$/.exec(k); return m ? (m[1] === '1' ? '第一弾 ' + m[2] : '第二弾 No.' + m[2]) : NAMES[k] || k; }
  function win() { try { var w = frame && frame.contentWindow; return w && typeof w.hubPeers === 'function' && typeof w.hubPeerSkin === 'function' ? w : null; } catch (e) { return null; } }
  function pose() { try { return frame.contentDocument.documentElement.getAttribute('data-hub-me') || ''; } catch (e) { return ''; } }
  function shown() { var h = document.getElementById('spCityHud'); return !document.hidden && h && !h.hidden; }
  async function api(b) { var r = await fetch('/api/phase02/city/avatar', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }), j = await r.json().catch(function () { return {}; }); if (!r.ok) throw Error(j.error || 'ng'); return j; }
  /* 絵: 横に並んだコマの 1 つずつに名前を書く。City には base64 だけを渡す */
  function art(k, look) {
    var i = new Image(); i.onload = function () {
      try {
        var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = win() && win().hubPeerFrames ? i.width : 256; c.height = 320; g.drawImage(i, 0, 0); var t = String(look.n || 'SchoolPark の住民').slice(0, 16);
        g.font = '700 22px system-ui,"Noto Sans JP",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; while (g.measureText(t).width > 214 && t.length > 2) t = t.slice(0, -2) + '…'; var w = g.measureText(t).width + 26, d = g.getImageData(0, 0, 256, 320).data, top = 0; while (top < 320 * 256 && d[top * 4 + 3] < 200) top++; var y = Math.max(28, Math.floor(top / 256) - 28);   // 名前は、姿のすぐ上
        for (var x = 128; x < c.width; x += 256) { g.fillStyle = 'rgba(47,36,24,.86)'; g.beginPath(); if (g.roundRect) g.roundRect(x - w / 2, y - 17, w, 34, 17); else g.rect(x - w / 2, y - 17, w, 34); g.fill(); g.fillStyle = '#FBF5E9'; g.fillText(t, x, y + 1); }
        var u = win(); if (u) u.hubPeerSkin(k, c.toDataURL('image/png').split(',')[1]);
      } catch (e) { console.warn('PEER_SKIN_FAILED'); }
    }; i.src = '/hud/peers/' + look.s + '.png';
  }
  /* 4001 = 10 分ごとの確かめ直し、4009 = 同じ人が別の画面で開いた。本番では切れた合図がおくれて番号も届かないので、サーバーは先に文字（x）で知らせてくる */
  function ended(code) { shut(code === 4001); wait = Date.now() + (code === 4001 ? 0 : code === 4009 ? 6e4 : Math.min(6e4, 3000 * Math.pow(2, tries++))); }
  function heard(e) {
    var j, u = win(); try { j = JSON.parse(e.data); } catch (x) { return; } if (typeof j.x === 'number') return ended(j.x); if (!u || !Array.isArray(j.l)) return;
    if (j.s) for (var k in j.s) if (/^[a-z0-9]{6,12}$/.test(k) && /^p(1-\d+|2-\d+|3x?)$/.test(j.s[k].s)) { names[k] = j.s[k]; last[k] = Date.now(); art(k, j.s[k]); }
    /* City が覚えておく絵は 40 人分まで。しばらく離れていて戻った人には、もう一度渡す */
    j.l.forEach(function (x) { if (names[x.k] && Date.now() - (last[x.k] || 0) > 6000) art(x.k, names[x.k]); last[x.k] = Date.now(); });
    near = j.l.length; try { u.hubPeers(JSON.stringify({ l: j.l })); } catch (x) { console.warn('PEERS_FAILED'); } wave();
  }
  function push() { if (!ws || ws.readyState !== 1) return; var v = pose(); if (!v || v === sent) return; try { var p = JSON.parse(v); ws.send(JSON.stringify({ p: p.p, r: p.r, m: p.m })); sent = v; } catch (e) { } }
  function shut(keep) { clearInterval(send); send = 0; if (!keep) near = 0; sent = ''; var w = ws; ws = null; if (w) { w.onclose = null; try { w.close(); } catch (e) { } } var u = win(); if (!keep && u && Object.keys(names).length) try { u.hubPeers('{"l":[]}'); } catch (e) { } wave(); }
  async function join() {
    if (joining || ws || off || Date.now() < wait) return; joining = true;
    try {
      me = await api({ join: true }); if (!me.on) { off = true; joining = false; shut(); return; }
      if (window.SPCityLog && window.SPCityLog.draw) window.SPCityLog.draw();
      if (!me.skin && !me.wait && !me.hide && !asked) { asked = true; ask(); }
      var w = ws = new WebSocket(me.url), t = me.ticket; me.ticket = '';
      w.onopen = function () { tries = 0; w.send(JSON.stringify({ t: t })); sent = ''; clearInterval(send); send = setInterval(push, 300); };
      w.onmessage = heard;
      w.onclose = function (e) { if (ws === w) ended(e.code); };
    } catch (e) { shut(); wait = Date.now() + Math.min(12e4, 5000 * Math.pow(2, tries++)); }
    joining = false;
  }
  function guided() { var t = window.CityTour; return !!(t && t.isRunning && t.isRunning()); }
  function tick() { if (tip) tip.hidden = guided(); if (win() && pose() && shown()) join(); else if (ws) shut(); }
  /* 近くに人がいるときだけ「手を振る」 */
  function wave() {
    var on = near > 0 && !!me && me.on && !!me.skin && !me.hide; if (!btn) { if (!on) return; btn = document.createElement('button'); btn.type = 'button'; btn.className = 'cp-wave'; btn.setAttribute('aria-label', '近くの人に手を振る'); btn.textContent = '👋'; btn.onclick = function () { if (ws && ws.readyState === 1) ws.send('{"e":"wave"}'); btn.classList.remove('is-on'); void btn.offsetWidth; btn.classList.add('is-on'); if (window.SPCitySound) window.SPCitySound.play('page'); try { frame.contentWindow.focus(); } catch (e) { } }; (document.getElementById('spCityHud') || document.body).appendChild(btn); }
    btn.hidden = !on;
  }
  var tip = null;
  function ask() { if (tip) return; tip = document.createElement('div'); tip.className = 'cp-ask'; tip.hidden = guided(); tip.innerHTML = '<p>近くの人に見える「わたしの姿」を選べます。</p><button type="button">選ぶ</button><button type="button">あとで</button>'; var b = tip.querySelectorAll('button'); b[0].onclick = function () { tip.remove(); if (window.SPCityLog) window.SPCityLog.me(); }; b[1].onclick = function () { tip.remove(); }; (document.getElementById('spCityHud') || document.body).appendChild(tip); }
  /* 「わたしの姿」（ログの中の窓に出す） */
  function form(box, say) {
    if (!me || !me.on) return; box.textContent = '';
    var p = document.createElement('p'); p.textContent = '持っている公式パスの姿を選んでください。第二弾は、つないであるウォレットに持っている子だけが出ます。'; box.appendChild(p);
    var g = document.createElement('div'); g.className = 'cp-skins'; box.appendChild(g);
    me.skins.forEach(function (k) { var b = document.createElement('button'); b.type = 'button'; b.dataset.skin = k; b.setAttribute('aria-pressed', String(me.skin === k)); b.setAttribute('aria-label', label(k)); b.innerHTML = '<i style="background-image:url(/hud/peers/' + k + '.png)"></i><small>' + label(k) + '</small>'; b.onclick = function () { set({ skin: k }, '「' + label(k) + '」の姿にしました。'); }; g.appendChild(b); });
    var h = document.createElement('button'); h.type = 'button'; h.className = 'cp-hide'; h.textContent = me.hide ? '姿を見せる' : '姿を隠す'; h.onclick = function () { set({ hide: !me.hide }, me.hide ? 'ほかの人に、あなたの姿が見えるようになりました。' : 'ほかの人から、あなたの姿は見えません。'); }; box.appendChild(h);
    async function set(v, done) { try { var j = await api(v); me = Object.assign(me, j); if (tip) tip.remove(); form(box, say); say(done); wave(); } catch (e) { say('うまくいきませんでした。少し待ってから、もう一度お試しください。'); } }
  }
  window.SPCityPeers = {
    attach: function (f) { frame = f; off = false; asked = false; clearInterval(timer); timer = setInterval(tick, 1000); },
    detach: function () { clearInterval(timer); shut(); frame = null; me = null; names = {}; last = {}; if (tip) { tip.remove(); tip = null; } },
    on: function () { return !!(me && me.on); }, form: form, near: function () { return near; }
  };
  document.addEventListener('visibilitychange', function () { if (document.hidden) shut(); });
})();
