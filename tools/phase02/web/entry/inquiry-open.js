/* Emu Inquiry OS は別の無料サーバーにあり、15 分だれも使わないと眠る。起きるまでの黒い画面を見せず、この画面で待ってから、同じ人のまま進む（2026-12-31 創業者）。
   起こすのは、この画面を開いたときだけ */
(async function () {
  'use strict';
  var INQ = 'https://emu-inquiry-os.onrender.com/', $ = function (id) { return document.getElementById(id); }, from = Date.now(), sleep = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  var slow = setTimeout(function () { $('t').textContent = 'Emu Inquiry OS を起こしています'; $('m').textContent = 'はじめは 1 分ほどかかることがあります。このままお待ちください'; }, 4000);
  for (;;) {
    try {
      var r = await fetch('/api/phase02/inquiry-awake', { cache: 'no-store' });
      if (r.status < 500 && !r.ok) break;   // ログインが切れている・入れ替え中。待たずに進む
      if (r.ok && (await r.json()).awake) break;
    } catch (e) { /* 通信が切れた。もう一度 */ }
    if (Date.now() - from > 100000) { clearTimeout(slow); $('t').textContent = 'いまは確かめられませんでした'; $('m').textContent = '下のボタンから開けます。黒い画面が出たら、そのまま 1 分ほどお待ちください'; $('bar').hidden = true; $('go').hidden = false; return; }
    await sleep(2000);
  }
  var to = INQ;
  try { var o = await fetch('/api/phase02/emu/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ screen: 'inquiry' }) }); if (o.ok) to = (await o.json()).url; } catch (e) { /* あちらでログインできる */ }
  clearTimeout(slow); location.replace(to);
})();
