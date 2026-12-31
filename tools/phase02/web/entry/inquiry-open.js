/* メイン画面から、Emu Inquiry OS（別の無料サーバー）か今までの Emu（?to=emu）を、同じ人のまま開く。
   Emu Inquiry OS は 15 分だれも使わないと眠る。起きるまでの黒い画面を見せず、この画面で数字を出して待ってから進む（2026-12-31 創業者）。
   起きたかどうかは、あちらの小さな絵が読めるかで見る。このサーバーから聞く形では、起きなかった（2026-12-31 22:20 の記録） */
(async function () {
  'use strict';
  var INQ = 'https://emu-inquiry-os.onrender.com/', emu = new URLSearchParams(location.search).get('to') === 'emu', $ = function (id) { return document.getElementById(id); }, from = Date.now(), sleep = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  /* 起きるまでの時間はサーバーから分からないので、％ はかかった時間からの目安（99 で止まり、起きたら次へ進む） */
  var top = 0, show = function (p) { top = Math.max(top, p); $('n').textContent = top; $('u').style.width = top + '%'; }, tick = setInterval(function () { show(Math.min(99, Math.floor(100 * (1 - Math.exp(-(Date.now() - from) / (Date.now() - from > 4000 ? 22000 : 14000)))))); }, 250);
  var stop = function (t, m, a, href) { clearInterval(tick); clearTimeout(slow); $('t').textContent = t; $('m').textContent = m; $('num').hidden = $('bar').hidden = true; $('go').textContent = a; $('go').href = href; $('go').hidden = false; };
  var name = emu ? 'Emu' : 'Emu Inquiry OS'; document.title = name; $('t').textContent = name + ' を開いています';
  var slow = setTimeout(function () { $('t').textContent = name + ' を起こしています'; $('m').textContent = 'はじめは 1 分ほどかかることがあります。このままお待ちください'; }, 4000);
  var awake = function () { return new Promise(function (ok) { var i = new Image(), t = setTimeout(function () { ok(false); i.src = ''; }, 40000); i.onload = function () { clearTimeout(t); ok(true); }; i.onerror = function () { clearTimeout(t); ok(false); }; i.src = INQ + 'icon.svg?' + Date.now(); }); };
  if (!emu) while (!await awake()) {
    if (Date.now() - from > 120000) return stop('いまは開けませんでした', '電波を確かめて、もう一度お試しください', 'もう一度開く', location.href);
    await sleep(1500);
  }
  var to = emu ? '' : INQ;
  try {
    var o = await fetch('/api/phase02/emu/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ screen: emu ? 'home' : 'inquiry' }) });
    if (o.ok) to = (await o.json()).url; else if (emu && o.status === 403) return stop('公式パスが必要です', '今までの Emu を使えるのは、公式パスを持っている人です', '公式パスを見る', '/entry/#/04/p2');
  } catch (e) { /* Emu Inquiry OS は、あちらでログインできる */ }
  if (!to) return stop('いまは開けませんでした', '電波を確かめて、もう一度お試しください', 'もう一度開く', location.href);
  clearTimeout(slow); clearInterval(tick); show(100); location.replace(to);
})();
