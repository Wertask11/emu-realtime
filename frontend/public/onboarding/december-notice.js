/* The existing calendar owns event dates, amounts and participation. This notice
   adds no requests or rewards: it is offered after verified onboarding completion. */
(function () {
  'use strict';
  var w = window, d = document, pending = '', timer = 0, shown = '', memory = Object.create(null);
  function uid() { return w.auth && w.auth.currentUser && w.auth.currentUser.uid || ''; }
  function inDecember() { return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7) === '2026-12'; }
  function key(owner) { return 'emuDecemberNotice:2026-12:' + owner; }
  function seen(owner) { try { return memory[owner] || localStorage.getItem(key(owner)) === '1'; } catch (_) { return memory[owner]; } }
  function remove() { var box = d.getElementById('obDecemberNotice'); if (box) box.remove(); shown = ''; }
  function acknowledge(owner) { memory[owner] = true; try { localStorage.setItem(key(owner), '1'); } catch (_) {} remove(); }
  function visible(node) { return node && !node.hidden && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden'; }
  function blocked() {
    if (w.EmuOnboarding && w.EmuOnboarding.isRunning()) return true;
    return Array.prototype.some.call(d.querySelectorAll('#obCoach, [aria-modal="true"], dialog[open], #spReizoPanel, #logoScreen'), visible)
      || Array.prototype.some.call(d.querySelectorAll('iframe'), function (frame) {
        if (!visible(frame)) return false;
        try { return Array.prototype.some.call(frame.contentDocument.querySelectorAll('.overlay.open, dialog[open], [aria-modal="true"][aria-hidden="false"]'), visible); } catch (_) { return false; }
      });
  }
  function check() {
    clearTimeout(timer);
    if (shown && (shown !== uid() || !inDecember())) remove();
    if (!pending || pending !== uid() || !inDecember() || seen(pending)) { pending = ''; return; }
    if (!w._chesEntered || blocked() || typeof w.spCalendarOpen !== 'function') { timer = setTimeout(check, 1000); return; }
    var owner = pending; pending = ''; shown = owner;
    var box = d.createElement('section'); box.id = 'obDecemberNotice'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'obDecemberTitle');
    box.innerHTML = '<button type="button" data-dec-close aria-label="12月のお知らせを閉じる">×</button><h2 id="obDecemberTitle">🎄 12月は「挑戦納め」</h2>'
      + '<p>今年やってみたことを、知識や知恵に残してみよう。毎日のログインや特別な日のお知らせ、Cityの催しは、カレンダーで見られるよ。</p>'
      + '<p>参加のしかた・日程・受け取り条件は、それぞれの案内で確かめてね。これからは自由に、気になることから遊んでみてね！</p>'
      + '<div><button type="button" data-dec-calendar>12月の予定を見る</button><button type="button" data-dec-close>あとで</button></div>'
      + '<small>カレンダーは名前のメニューの「📅 カレンダー」から、いつでも開けるよ。</small>';
    box.querySelectorAll('[data-dec-close]').forEach(function (button) { button.onclick = function () { acknowledge(owner); }; });
    box.querySelector('[data-dec-calendar]').onclick = function () {
      if (uid() !== owner || !inDecember()) { remove(); return; }
      acknowledge(owner); w.spCalendarOpen();
    };
    d.body.appendChild(box);
    // Background account switches remove a notice belonging to the previous user.
    timer = setTimeout(function monitor() { if (!shown) return; if (shown !== uid() || !inDecember()) { remove(); return; } timer = setTimeout(monitor, 1000); }, 1000);
  }
  w.addEventListener('emu-onboarding-finished', function (event) {
    var owner = event.detail && event.detail.uid;
    if (!owner || owner !== uid() || !inDecember() || seen(owner)) return;
    if (shown === owner) return;
    remove(); pending = owner; check();
  });
})();
