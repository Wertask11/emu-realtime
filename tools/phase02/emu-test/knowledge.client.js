/* City から開いた Emu の「知識を届ける」（knowledge.html の中）。既存のファイルには無く、配信のときに足している。
   - City の上に投稿の窓だけを出すとき、周りを透明にする
   - 届け終わった・窓を閉じたことを Emu（親）に知らせる。親が City に伝えて、City の中で紙飛行機を飛ばす
   - 冷蔵庫くんに整えてもらう（AI）は確認用の環境では使えないので、その旨を出す */
(function () {
  'use strict';
  var html = document.documentElement, on = false, wasOpen = false, sent = false;
  var css = document.createElement('style');
  css.textContent = 'html.city-panel{color-scheme:normal!important}html.city-panel,html.city-panel body{background:transparent!important;background-image:none!important}' +
    'html.city-panel body>*:not(#composer){visibility:hidden!important}html.city-panel #composer{visibility:visible!important}';
  html.appendChild(css);
  function tell(what, extra) { try { parent.postMessage(Object.assign({ cityKnowledge: what }, extra || {}), location.origin); } catch (e) { } }
  addEventListener('message', function (e) {
    if (e.origin !== location.origin || e.source !== parent) return; var m = e.data || {};
    if (typeof m.cityPanel === 'boolean') { on = m.cityPanel; html.classList.toggle('city-panel', on); sent = false; wasOpen = false; }
    if (m.type === 'emu-knowledge-proofread-result' && !m.ok) setTimeout(function () {
      var p = document.querySelector('[data-proofread-msg]'); if (p) p.textContent = '確認用の環境では、冷蔵庫くんに整えてもらう機能は使えません。本番の Emu では使えます。';
    }, 0);
  });
  /* 届けたかどうかは、既存の「保存のあとの案内」（#afterSave）が出し直されたことで知る。公開のときだけ紙飛行機 */
  var seenAfter = null;
  function watchAfter() {
    var after = document.getElementById('afterSave'); if (!after || seenAfter === after) return; seenAfter = after;
    new MutationObserver(function () {
      if (!on || sent || after.hidden) return; var b = after.querySelector('b'), t = b ? b.textContent : '';
      sent = true; tell(/^知識を公開/.test(t) ? 'posted' : 'closed', { title: t });
    }).observe(after, { attributes: true, childList: true, subtree: true, characterData: true });
  }
  setInterval(function () {
    watchAfter(); if (!on || sent) return;
    var c = document.getElementById('composer'), open = c && c.getAttribute('aria-hidden') === 'false';
    if (open) wasOpen = true; else if (wasOpen) setTimeout(function () { if (on && !sent && wasOpen && !(c.getAttribute('aria-hidden') === 'false')) { wasOpen = false; sent = true; tell('closed'); } }, 400);
  }, 200);
})();
