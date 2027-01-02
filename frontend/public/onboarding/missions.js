/* ミッション帳（12/1 オーナー：「連続ログイン3日とか通算7日とか、投稿したとか…クリアでそれぞれ報酬。ゲームみたいなやつ。世界観」）。
   メニューの「📜 ミッション」から開く。達成はサーバーが数える（/api/emu/onboarding/me）。受け取ると、アプリ内EMUER。 */
(function () {
  'use strict';
  if (window.EmuMissions) return;
  var API = 'https://emu-realtime.onrender.com/api/emu/onboarding';
  var d = document;
  var claiming = false;
  var ICON = { login3: '🔥', login7: '🗓️', login30: '🌕', post1: '✍️', post5: '🌱', good10: '🫶', cheer3: '💐', try1: '🧪', city3: '🏙️', tutorial: '🥚' };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  async function headers(i) { return typeof window.emuAuthHeaders === 'function' ? await window.emuAuthHeaders(!!i) : {}; }
  function style() {
    if (d.getElementById('emuMissionsStyle')) return;
    var s = d.createElement('style'); s.id = 'emuMissionsStyle';
    s.textContent = '.emm-back{position:fixed;inset:0;z-index:99990;background:rgba(30,20,10,.5);display:grid;place-items:center;padding:16px}'
      + '.emm{width:min(520px,100%);max-height:min(86vh,760px);overflow:auto;background:#fffaf0;border:3px solid #3a2a20;border-radius:22px;box-shadow:6px 8px 0 rgba(0,0,0,.2);font-family:"Zen Kaku Gothic New","Noto Sans JP",sans-serif;color:#3a2a20}'
      + '.emm-head{display:flex;align-items:center;gap:10px;padding:16px 18px 10px;border-bottom:2px dashed #e2cfae;position:sticky;top:0;background:#fffaf0}'
      + '.emm-head h2{margin:0;font-size:20px;flex:1}.emm-head button{width:34px;height:34px;border:0;border-radius:50%;background:#f3e7d3;font-size:16px;cursor:pointer}'
      + '.emm-sub{padding:8px 18px 0;font-size:12px;color:#7a6450}.emm-list{display:grid;gap:10px;padding:12px 14px 18px}'
      + '.emm-batch{padding:10px 18px}.emm-batch button{width:100%;padding:12px;border:2px solid #3a2a20;border-radius:14px;background:#c4552b;color:#fff;font:inherit;font-weight:700;cursor:pointer}.emm-batch button:disabled{opacity:.6;cursor:default}'
      + '.emm-row{display:grid;grid-template-columns:44px 1fr auto;gap:10px;align-items:center;padding:12px;border:2px solid #ead8b8;border-radius:16px;background:#fff}'
      + '.emm-row.is-ready{border-color:#f2b84b;box-shadow:0 0 0 3px rgba(242,184,75,.25)}.emm-row.is-claimed{opacity:.6}'
      + '.emm-ico{font-size:28px;text-align:center}.emm-row>div:nth-child(2){min-width:0}.emm-row b{display:block;font-size:15px}.emm-row small{color:#7a6450;font-size:12px}'
      + '.emm-bar{height:7px;border-radius:9px;background:#f1e4cd;overflow:hidden;margin-top:6px}.emm-bar i{display:block;height:100%;background:linear-gradient(90deg,#f2b84b,#e0603a)}'
      + '.emm-row button{border:2px solid #3a2a20;border-radius:999px;background:#c4552b;color:#fff;font:inherit;font-weight:700;padding:7px 12px;cursor:pointer;white-space:nowrap}'
      + '.emm-row button:disabled{background:#efe4d0;color:#8a7a66;border-color:#d9c6a6;cursor:default}.emm-msg{padding:0 18px 14px;font-size:13px;color:#c4552b;min-height:18px}'
      + '@media(max-width:520px){.emm-row{grid-template-columns:32px minmax(0,1fr);gap:8px}.emm-row button{grid-column:2;justify-self:start}.emm-head{z-index:1}.emm{max-height:calc(100dvh - 32px)}}';
    d.head.appendChild(s);
  }
  async function open() {
    style();
    var previous = d.querySelector('.emm-back'); if (previous && previous._close) previous._close();
    var back = d.createElement('div'); back.className = 'emm-back'; back.setAttribute('role', 'dialog'); back.setAttribute('aria-label', 'ミッション');
    back.innerHTML = '<div class="emm"><div class="emm-head"><span style="font-size:26px">📜</span><h2>ミッション帳</h2><button type="button" aria-label="閉じる">✕</button></div>'
      + '<div class="emm-sub">クリアすると、冷蔵庫くんから EMUER（アプリ内）がもらえるよ。</div><div class="emm-batch"><button type="button" data-claim-all disabled>受け取れるミッションを確認中…</button></div><div class="emm-list"><p style="margin:8px">読みこんでいます…</p></div><div class="emm-msg" aria-live="polite"></div></div>';
    d.body.appendChild(back);
    var owner = String(window.connectedAccount || ''), uid = window.auth && window.auth.currentUser && window.auth.currentUser.uid, resolveClosed;
    back._owner = owner; back._uid = uid;
    var closed = new Promise(function (resolve) { resolveClosed = resolve; });
    var close = function () { clearInterval(accountCheck); d.removeEventListener('keydown', keydown); back.remove(); resolveClosed(); };
    var accountCheck = setInterval(function () { if (owner !== String(window.connectedAccount || '') || uid !== (window.auth && window.auth.currentUser && window.auth.currentUser.uid)) close(); }, 500);
    var keydown = function (e) { if (e.key === 'Escape') close(); };
    back._close = close;
    back.querySelector('.emm-head button').onclick = close;
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    d.addEventListener('keydown', keydown);
    // Return the close handle before the read finishes. A slow/quota-limited
    // mission request must never swallow the farewell when the user presses ×.
    paint(back);
    return { closed: closed };
  }
  async function paint(back) {
    var list = back.querySelector('.emm-list'), msg = back.querySelector('.emm-msg');
    try {
      var owner = String(window.connectedAccount || ''), uid = window.auth && window.auth.currentUser && window.auth.currentUser.uid;
      var r = await fetch(API + '/me', { headers: await headers(false), signal: AbortSignal.timeout(20000) }), v = await r.json();
      if (!r.ok) throw new Error(v.error || r.status);
      if (!back.isConnected || owner !== String(window.connectedAccount || '') || uid !== (window.auth && window.auth.currentUser && window.auth.currentUser.uid)) return;
      back.querySelector('.emm-sub').textContent = 'クリアすると、冷蔵庫くんから EMUER（アプリ内）がもらえるよ。もらった合計 ' + (v.earned || 0) + ' / ' + (v.cap || 1000) + ' EMUER' + (v.title ? ' ／ 称号「' + v.title + '」' : '');
      v.missions = (v.missions || []).filter(function (m) { return m.id !== 'tutorial' || m.state === 'ready'; });   // 「はじめての冒険」は終わった（2027-01-02）
      list.innerHTML = (v.missions || []).map(function (m) {
        var pct = Math.round(Math.min(1, m.n / m.goal) * 100);
        var btn = m.state === 'claimed' ? '<button type="button" disabled>受け取り済み</button>'
          : m.state === 'ready' ? '<button type="button" data-claim="' + esc(m.id) + '">' + (m.reward ? '+' + m.reward + ' 受け取る' : 'クリア！') + '</button>'
          : '<button type="button" disabled>' + (m.reward ? '+' + m.reward : '—') + '</button>';
        return '<div class="emm-row is-' + m.state + '"><div class="emm-ico">' + (ICON[m.id] || '⭐') + '</div><div><b>' + esc(m.title) + '</b><small>' + esc(m.desc) + '（' + m.n + ' / ' + m.goal + '）</small><div class="emm-bar"><i style="width:' + pct + '%"></i></div></div>' + btn + '</div>';
      }).join('');
      var ready = (v.missions || []).filter(function (m) { return m.state === 'ready'; }), all = back.querySelector('[data-claim-all]');
      var maximum = Math.min(Math.max(0, Number(v.cap || 1000) - Number(v.earned || 0)), ready.reduce(function (n, m) { return n + Number(m.reward || 0); }, 0));
      all.disabled = claiming || !ready.length;
      all.textContent = ready.length ? 'まとめて受け取る（' + ready.length + '件・最大 ' + maximum + ' EMUER）' : 'いま受け取れる報酬はありません';
      all.onclick = function () { claim(back, ready.map(function (m) { return m.id; })); };
      list.querySelectorAll('[data-claim]').forEach(function (b) {
        b.disabled = claiming; b.onclick = function () { claim(back, [b.dataset.claim]); };
      });
    } catch (e) { if (back.isConnected) list.innerHTML = '<p style="margin:8px">ミッションを読み込めませんでした。通信を確認して、もう一度開いてください。報酬の記録は残っています。</p>'; }
  }
  async function claim(back, ids) {
    if (claiming || !back.isConnected) return;
    claiming = true;
    var owner = String(window.connectedAccount || ''), uid = window.auth && window.auth.currentUser && window.auth.currentUser.uid;
    var msg = back.querySelector('.emm-msg'), amount = 0, n = 0;
    var same = function () { return owner === String(window.connectedAccount || '') && uid === (window.auth && window.auth.currentUser && window.auth.currentUser.uid); };
    back.querySelectorAll('[data-claim],[data-claim-all]').forEach(function (b) { b.disabled = true; });
    try {
      // At most the server-provided mission list (10). Existing endpoints keep
      // Passport ownership, eligibility, cap and per-mission idempotency atomic.
      for (var i = 0; i < Math.min(ids.length, 10); i++) {
        if (!back.isConnected || !same()) return;
        msg.textContent = '受け取り中… ' + (i + 1) + ' / ' + ids.length;
        var h = Object.assign({ 'Content-Type': 'application/json' }, await headers(true)); if (!same() || !back.isConnected) return;
        var rr = await fetch(API + '/missions/' + encodeURIComponent(ids[i]) + '/claim', { method: 'POST', signal: AbortSignal.timeout(20000), headers: h });
        var vv = await rr.json(); if (!rr.ok || vv.ok !== true) throw new Error(vv.error || 'CLAIM_UNCONFIRMED');
        if (!same()) return;
        amount += Number(vv.amount || 0); n++;
      }
      if (back.isConnected && same()) msg.textContent = '🎉 ' + n + '件を確認し、+' + amount + ' EMUER を受け取りました（アプリ内EMUER）。称号も一覧で確認できます。';
    } catch (e) {
      if (back.isConnected && same()) msg.textContent = e.message === 'LINK_REQUIRED' ? 'パスポートを LINE・Google・メール・ウォレットのどれかにつなぐと受け取れます。' : n + '件の受取を確認しました。残りは確認できませんでした。一覧を確かめて、もう一度受け取れます（二重には付きません）。';
    } finally {
      claiming = false;
      if (same()) { try { if (typeof window.emuerV2RefreshBalance === 'function') window.emuerV2RefreshBalance(); } catch (_) {} }
      var current = d.querySelector('.emm-back');
      if (current && current._owner === String(window.connectedAccount || '') && current._uid === (window.auth && window.auth.currentUser && window.auth.currentUser.uid)) await paint(current);
    }
  }
  window.EmuMissions = { open: open };
  window.addEventListener('emu-quest-report-saved', function (event) {
    var v = event.detail || {}, ob = window.EmuOnboarding;
    if (!ob || !v.questId || !v.logId) return;
    // IDs only; the server reads the actual log and verifies its author/kind. No automatic reward claim.
    ob.tools.api('/quest/verify', { questId: v.questId, logId: v.logId }, true).catch(function () {});
  });
  // Only observe rendered movement. No Firestore query/poll; one acknowledged write per owner/day.
  var pose = null, poseOwner = '', nextWalk = 0;
  setInterval(async function () {
    if (d.hidden || Date.now() < nextWalk || !window.EmuOnboarding || !window.EmuOnboarding.dom) return;
    var owner = String(window.connectedAccount || ''); if (!owner) return;
    if (poseOwner !== owner) { poseOwner = owner; pose = null; }
    var canvas = window.EmuOnboarding.dom.find('.cs-canvas[data-position]');
    if (!canvas) { pose = null; return; }
    var current; try { current = JSON.parse(canvas.dataset.position); } catch (_) { return; }
    if (!pose) { pose = current; return; }
    if (Math.hypot(current.x - pose.x, current.z - pose.z) < 1.5) return;
    var day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), key = 'emuOb.walk:' + owner + ':' + day;
    try { if (localStorage.getItem(key)) return; } catch (_) {}
    nextWalk = Date.now() + 60000;
    try { var result = await window.EmuOnboarding.tools.api('/city/walk', { start: pose, end: current }, true); if (result.ok && owner === String(window.connectedAccount || '')) localStorage.setItem(key, '1'); } catch (_) {}
  }, 3000);

})();
