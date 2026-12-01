/* 12月の「挑戦納めカレンダー」：アプリを開いたら「今日のログインボーナス」を知らせる（11/30 オーナー「ちゃんと12月イベントに向けてできてる？ログボとか」）。

   ログインボーナスの「報酬を受け取る」は、プロフィールのウォレットの欄の奥にしか無く、
   開いても何も出ないので、Xで「毎日ログインで最大1000 EMUER」と知っても受け取り方が分からない。
   12月のあいだ（日本時間 2026-12-01〜12-31）だけ、ログインしている人に、画面の上に小さな札を出す。
   - 押すと、いつもの「EMUERの受け取り」の窓（wallet-success-ui.js の wsOpenRewards）を開く。受け取りの仕組みは変えない。
   - 押した日・×で閉じた日・受け取り済みと分かった日（wallet-success-ui.js が emuLoginPillDone に日付を書く）は、その日は出さない。
   - 出すかどうかを決めるのにサーバーへは聞かない（開くたびに読みを増やさない）。今日の額は backend/emuer-v2/calendar.js と同じ表
     （tools/emu-tests/december-login-pill.test.cjs で同じかを確かめる）。正しい額は、窓の中でサーバーが返す。

   12/1 オーナー「ログボ受け取った後、同じ場所に次回予告おいて…次回につながるような導線。毎日入ってもらう」：
   受け取ったら、同じ場所に「次回予告」の札（#emuLoginNext）を出す。
   - 受け取り済み・連続日数（🔥）・あしたの額・次の特別な日まであと何日・今月の合計（最大1000）
   - 「カレンダー ›」で12月の予定（spCalendarOpen）。× で閉じたらその日は出さない
   - 15秒たったら小さくたたむ（押すと開く）。その日のうちに開き直しても、たたんだ形で出す
   連続日数・今月の合計はサーバー（/daily/login/status の month）が返す。読めないときは出さない。 */
(function () {
  'use strict';
  var MONTH = '2026-12';
  var NORMAL = 20;
  var SPECIAL = { '2026-12-05': [60, '週末のクエストDay'], '2026-12-15': [60, '知識シェアDay'], '2026-12-22': [60, '冬至'], '2026-12-25': [100, 'クリスマス'], '2026-12-31': [200, '挑戦納め'] };
  var JPYC = { '2026-12-05': 10, '2026-12-15': 10, '2026-12-25': 30, '2026-12-31': 50 };
  var KEY = 'emuLoginPillDone';
  var CLAIMED = 'emuLoginClaimed', NEXT_CLOSED = 'emuLoginNextClosed', MONTH_KEY = 'emuLoginMonth';
  function get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }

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
    if (!amountFor(day) || !window.connectedAccount) return;
    if (get(CLAIMED) === day) { if (get(NEXT_CLOSED) !== day) showNext(day, true); return; }
    if (done(day)) return;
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
  window.addEventListener('emu-login-claimed', function (e) {
    var day = today(), d = (e && e.detail) || {};
    markDone(day); hide();
    var first = get(CLAIMED) !== day;
    put(CLAIMED, day);
    if (d.month && typeof d.month === 'object') put(MONTH_KEY, JSON.stringify({ day: day, m: d.month }));
    if (amountFor(day) && get(NEXT_CLOSED) !== day) showNext(day, !first);
  });

  /* ── 次回予告（受け取ったあと、同じ場所に） ── */
  function addDays(day, n) { var t = Date.parse(day + 'T00:00:00Z') + n * 86400000; return new Date(t).toISOString().slice(0, 10); }
  function md(day) { return Number(day.slice(5, 7)) + '/' + Number(day.slice(8, 10)); }
  function esc(v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function nextSpecial(day) {
    var ks = Object.keys(SPECIAL).filter(function (k) { return k > day; }).sort();
    return ks.length ? ks[0] : null;
  }
  function monthOf(day) {
    try { var v = JSON.parse(get(MONTH_KEY) || 'null'); return v && v.day === day ? v.m : null; } catch (_) { return null; }
  }
  function nextLines(day) {
    var tomorrow = addDays(day, 1), lines = [];
    if (day === MONTH + '-31') {
      lines.push('🎍 挑戦納めカレンダー、完走おつかれさま！');
      lines.push('あしたからは毎日 +1 EMUER。来年もいっしょに積み上げよう');
      return lines;
    }
    var amt = amountFor(tomorrow), jp = JPYC[tomorrow] || 0, sp = SPECIAL[tomorrow];
    lines.push(sp ? '🎄 あしたは「' + sp[1] + '」！ +' + amt + ' EMUER' + (jp ? '＋' + jp + ' JPYC' : '')
                  : 'あした（' + md(tomorrow) + '）も +' + amt + ' EMUER');
    var ns = nextSpecial(tomorrow);
    if (ns) {
      var left = Math.round((Date.parse(ns) - Date.parse(day)) / 86400000);
      lines.push('次の特別な日：' + md(ns) + ' ' + SPECIAL[ns][1] + ' +' + SPECIAL[ns][0] + ' EMUER' + (JPYC[ns] ? '＋' + JPYC[ns] + ' JPYC' : '') + '（あと' + left + '日）');
    }
    return lines;
  }
  var foldTimer = 0;
  function showNext(day, folded) {
    var old = document.getElementById('emuLoginNext'); if (old) old.remove();
    var m = monthOf(day), lines = nextLines(day);
    var box = document.createElement('div');
    box.id = 'emuLoginNext';
    box.setAttribute('role', 'status');
    box.style.cssText = 'position:fixed;left:12px;right:12px;margin:0 auto;width:fit-content;max-width:min(560px,calc(100vw - 24px));top:calc(env(safe-area-inset-top,0px) + 10px);z-index:9000;'
      + 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 6px 6px 12px;border:2px solid #3a2a20;border-radius:18px;'
      + 'background:#fffaf0;box-shadow:3px 4px 0 rgba(58,42,32,.18);font-family:inherit;color:#3a2a20;font-size:13px;line-height:1.5';
    var body = document.createElement('button');
    body.type = 'button'; body.setAttribute('data-login-next-body', '');
    body.style.cssText = 'flex:1 1 300px;min-width:0;border:0;background:transparent;font:inherit;color:inherit;text-align:left;cursor:pointer;padding:2px 0';
    var head = '✅ 今日のぶん、受け取り済み' + (m && m.streak >= 2 ? '　<b style="color:#c4552b">🔥 ' + m.streak + '日連続</b>' : '');
    var bar = m ? '<span style="display:flex;align-items:center;gap:6px;margin-top:3px;font-size:11px;color:#7a6450;white-space:nowrap">今月 ' + m.earned + ' / ' + (m.max || 1000) + ' EMUER'
      + '<i style="flex:1;min-width:60px;height:6px;border-radius:9px;background:#efe2cb;overflow:hidden;display:block"><i style="display:block;height:100%;width:' + Math.min(100, Math.round(m.earned / (m.max || 1000) * 100)) + '%;background:linear-gradient(90deg,#f2b84b,#e0603a)"></i></i>'
      + m.claimedDays + '日</span>' : '';
    body.innerHTML = '<span data-next-full style="display:block"><b>' + head + '</b><br>' + lines.map(esc).join('<br>') + bar + '</span>'
      + '<span data-next-mini style="display:none;font-weight:700">🎁 ' + (m && m.streak >= 2 ? '🔥' + m.streak + '日連続・' : '') + esc(lines[0].replace(/^🎄 |^🎍 /, '')) + ' ›</span>';
    body.onclick = function () { setFolded(box, false); };
    var cal = document.createElement('button');
    cal.type = 'button'; cal.setAttribute('data-login-next-calendar', ''); cal.textContent = '📅 カレンダー ›';
    cal.style.cssText = 'flex:none;align-self:center;margin-left:auto;border:0;border-radius:999px;background:#c4552b;color:#fff;font:inherit;font-size:12px;font-weight:700;padding:6px 10px;cursor:pointer;white-space:nowrap';
    cal.onclick = function () { if (typeof window.spCalendarOpen === 'function') window.spCalendarOpen(); };
    if (typeof window.spCalendarOpen !== 'function') cal.hidden = true;
    var x = document.createElement('button');
    x.type = 'button'; x.setAttribute('aria-label', '閉じる'); x.setAttribute('data-login-next-close', ''); x.textContent = '×';
    x.style.cssText = 'flex:none;align-self:center;width:28px;height:28px;border:0;border-radius:50%;background:#f3e7d3;color:#3a2a20;font-size:15px;font-weight:700;cursor:pointer';
    x.onclick = function () { put(NEXT_CLOSED, day); box.remove(); };
    box.appendChild(body); box.appendChild(cal); box.appendChild(x);
    document.body.appendChild(box);
    setFolded(box, !!folded);
    clearTimeout(foldTimer);
    if (!folded) foldTimer = setTimeout(function () { if (box.isConnected) setFolded(box, true); }, 15000);
  }
  function setFolded(box, on) {
    var full = box.querySelector('[data-next-full]'), mini = box.querySelector('[data-next-mini]'), cal = box.querySelector('[data-login-next-calendar]');
    full.style.display = on ? 'none' : 'block'; mini.style.display = on ? 'block' : 'none';
    if (cal && typeof window.spCalendarOpen === 'function') cal.hidden = on;
    box.style.borderRadius = on ? '999px' : '18px';
    box.dataset.folded = on ? '1' : '0';
  }
  window.emuLoginNextShow = function (folded) { showNext(today(), folded); };
})();
