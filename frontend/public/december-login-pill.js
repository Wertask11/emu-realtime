/* 12月の「挑戦納めカレンダー」：アプリを開いたら「今日のログインボーナス」を知らせる（11/30 オーナー「ちゃんと12月イベントに向けてできてる？ログボとか」）。

   ログインボーナスの「報酬を受け取る」は、プロフィールのウォレットの欄の奥にしか無く、
   開いても何も出ないので、Xで「毎日ログインで最大1000 EMUER」と知っても受け取り方が分からない。
   12月のあいだ（日本時間 2026-12-01〜12-31）だけ、ログインしている人に、画面の上に小さな札を出す。
   - 押すと、いつもの「EMUERの受け取り」の窓（wallet-success-ui.js の wsOpenRewards）を開く。受け取りの仕組みは変えない。
   - 押した日・×で閉じた日・受け取り済みと分かった日（wallet-success-ui.js が emuLoginPillDone に日付を書く）は、その日は出さない。
   - 出すかどうかを決めるのにサーバーへは聞かない（開くたびに読みを増やさない）。今日の額は backend/emuer-v2/calendar.js と同じ表
     （tools/emu-tests/december-login-pill.test.cjs で同じかを確かめる）。正しい額は、窓の中でサーバーが返す。 */
(function () {
  'use strict';
  var MONTH = '2026-12';
  var NORMAL = 20;
  var SPECIAL = { '2026-12-05': [60, '週末のクエストDay'], '2026-12-15': [60, '知識シェアDay'], '2026-12-22': [60, '冬至'], '2026-12-25': [100, 'クリスマス'], '2026-12-31': [200, '挑戦納め'] };
  var JPYC = { '2026-12-05': 10, '2026-12-15': 10, '2026-12-25': 30, '2026-12-31': 50 };
  var KEY = 'emuLoginPillDone';

  function today() {
    var forced = window.__EMU_PILL_DATE;
    if (typeof forced === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(forced)) return forced;
    return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  }
  function amountFor(day) { return day.slice(0, 7) !== MONTH ? 0 : (SPECIAL[day] ? SPECIAL[day][0] : NORMAL); }
  function done(day) { try { return localStorage.getItem(KEY) === day; } catch (_) { return false; } }
  function markDone(day) { try { localStorage.setItem(KEY, day); } catch (_) {} }

  function hide() { var p = document.getElementById('emuLoginPill'); if (p) p.remove(); }
  function show(day) {
    if (document.getElementById('emuLoginPill')) return;
    var amt = amountFor(day), sp = SPECIAL[day], jp = JPYC[day] || 0;
    var label = '今日のログインボーナス +' + amt + ' EMUER' + (jp ? '＋' + jp + ' JPYC' : '') + (sp ? '（' + sp[1] + '）' : '');
    var box = document.createElement('div');
    box.id = 'emuLoginPill';
    box.setAttribute('role', 'status');
    box.style.cssText = 'position:fixed;left:12px;right:12px;margin:0 auto;width:fit-content;top:calc(env(safe-area-inset-top,0px) + 10px);z-index:9000;'
      + 'display:flex;align-items:center;gap:4px;padding:4px 4px 4px 6px;border:2px solid #3a2a20;border-radius:999px;'
      + 'background:#fffaf0;box-shadow:3px 4px 0 rgba(58,42,32,.18);font-family:inherit;color:#3a2a20';
    var go = document.createElement('button');
    go.type = 'button';
    go.setAttribute('data-login-pill-open', '');
    go.setAttribute('aria-label', '挑戦納めカレンダー：' + label + '。受け取る');
    go.style.cssText = 'border:0;background:transparent;font:inherit;font-size:14px;font-weight:700;color:#3a2a20;cursor:pointer;padding:6px 8px;text-align:left;line-height:1.4';
    go.innerHTML = '🎄 ' + label.replace(/&/g, '&amp;').replace(/</g, '&lt;') + ' <b style="color:#c4552b;white-space:nowrap">受け取る ›</b>';
    go.onclick = function () { markDone(day); hide(); if (typeof window.wsOpenRewards === 'function') window.wsOpenRewards(); };
    var x = document.createElement('button');
    x.type = 'button';
    x.setAttribute('aria-label', '閉じる');
    x.setAttribute('data-login-pill-close', '');
    x.textContent = '×';
    x.style.cssText = 'flex:none;width:30px;height:30px;border:0;border-radius:50%;background:#f3e7d3;color:#3a2a20;font-size:16px;font-weight:700;cursor:pointer';
    x.onclick = function () { markDone(day); hide(); };
    box.appendChild(go); box.appendChild(x);
    document.body.appendChild(box);
  }

  async function check() {
    var day = today();
    if (!amountFor(day) || done(day) || !window.connectedAccount) return;
    try {
      var c = typeof window.emuerV2ConfigOnce === 'function' ? await window.emuerV2ConfigOnce() : null;
      if (!c || !c.enabled) return;
    } catch (_) { return; }
    show(day);
  }
  window.emuLoginPillCheck = check;
  window.emuLoginPillAmountFor = amountFor;
  /* ログインが戻るのを待ってから見る（保存したウォレットの読み直し・LINE のログインは少しかかる） */
  window.addEventListener('load', function () { setTimeout(check, 2500); setTimeout(check, 8000); });
  /* 受け取り済みと分かったら閉じる（wallet-success-ui.js） */
  window.addEventListener('emu-login-claimed', function () { markDone(today()); hide(); });
})();
