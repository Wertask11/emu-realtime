/* ミッション帳（12/1 オーナー：「連続ログイン3日とか通算7日とか、投稿したとか…クリアでそれぞれ報酬。ゲームみたいなやつ。世界観」）。
   メニューの「📜 ミッション」から開く。達成はサーバーが数える（/api/emu/onboarding/me）。受け取ると、アプリ内EMUER。 */
(function () {
  'use strict';
  if (window.EmuMissions) return;
  var API = 'https://emu-realtime.onrender.com/api/emu/onboarding';
  var d = document;
  var ICON = { login3: '🔥', login7: '🗓️', login30: '🌕', post1: '✍️', post5: '🌱', good10: '🫶', cheer3: '💐', tutorial: '🥚' };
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
      + '.emm-row{display:grid;grid-template-columns:44px 1fr auto;gap:10px;align-items:center;padding:12px;border:2px solid #ead8b8;border-radius:16px;background:#fff}'
      + '.emm-row.is-ready{border-color:#f2b84b;box-shadow:0 0 0 3px rgba(242,184,75,.25)}.emm-row.is-claimed{opacity:.6}'
      + '.emm-ico{font-size:28px;text-align:center}.emm-row b{display:block;font-size:15px}.emm-row small{color:#7a6450;font-size:12px}'
      + '.emm-bar{height:7px;border-radius:9px;background:#f1e4cd;overflow:hidden;margin-top:6px}.emm-bar i{display:block;height:100%;background:linear-gradient(90deg,#f2b84b,#e0603a)}'
      + '.emm-row button{border:2px solid #3a2a20;border-radius:999px;background:#c4552b;color:#fff;font:inherit;font-weight:700;padding:7px 12px;cursor:pointer;white-space:nowrap}'
      + '.emm-row button:disabled{background:#efe4d0;color:#8a7a66;border-color:#d9c6a6;cursor:default}.emm-msg{padding:0 18px 14px;font-size:13px;color:#c4552b;min-height:18px}';
    d.head.appendChild(s);
  }
  async function open() {
    style();
    var back = d.createElement('div'); back.className = 'emm-back'; back.setAttribute('role', 'dialog'); back.setAttribute('aria-label', 'ミッション');
    back.innerHTML = '<div class="emm"><div class="emm-head"><span style="font-size:26px">📜</span><h2>ミッション帳</h2><button type="button" aria-label="閉じる">✕</button></div>'
      + '<div class="emm-sub">クリアすると、冷蔵庫くんから EMUER（アプリ内）がもらえるよ。</div><div class="emm-list"><p style="margin:8px">読みこんでいます…</p></div><div class="emm-msg" aria-live="polite"></div></div>';
    d.body.appendChild(back);
    var close = function () { back.remove(); };
    back.querySelector('.emm-head button').onclick = close;
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    d.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(); d.removeEventListener('keydown', k); } });
    await paint(back);
  }
  async function paint(back) {
    var list = back.querySelector('.emm-list'), msg = back.querySelector('.emm-msg');
    try {
      var r = await fetch(API + '/me', { headers: await headers(false) }), v = await r.json();
      if (!r.ok) throw new Error(v.error || r.status);
      back.querySelector('.emm-sub').textContent = 'クリアすると、冷蔵庫くんから EMUER（アプリ内）がもらえるよ。もらった合計 ' + (v.earned || 0) + ' / ' + (v.cap || 1000) + ' EMUER';
      list.innerHTML = (v.missions || []).map(function (m) {
        var pct = Math.round(Math.min(1, m.n / m.goal) * 100);
        var btn = m.state === 'claimed' ? '<button type="button" disabled>受け取り済み</button>'
          : m.state === 'ready' ? '<button type="button" data-claim="' + esc(m.id) + '">' + (m.reward ? '+' + m.reward + ' 受け取る' : 'クリア！') + '</button>'
          : '<button type="button" disabled>' + (m.reward ? '+' + m.reward : '—') + '</button>';
        return '<div class="emm-row is-' + m.state + '"><div class="emm-ico">' + (ICON[m.id] || '⭐') + '</div><div><b>' + esc(m.title) + '</b><small>' + esc(m.desc) + '（' + m.n + ' / ' + m.goal + '）</small><div class="emm-bar"><i style="width:' + pct + '%"></i></div></div>' + btn + '</div>';
      }).join('');
      list.querySelectorAll('[data-claim]').forEach(function (b) {
        b.onclick = async function () {
          b.disabled = true; b.textContent = '受け取り中…';
          try {
            var rr = await fetch(API + '/missions/' + encodeURIComponent(b.dataset.claim) + '/claim', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, await headers(true)) });
            var vv = await rr.json(); if (!rr.ok) throw new Error(vv.error || rr.status);
            msg.textContent = vv.amount ? '🎉 +' + vv.amount + ' EMUER を受け取りました（アプリ内EMUER）' : 'クリア！';
            try { if (typeof window.emuerV2RefreshBalance === 'function') window.emuerV2RefreshBalance(); } catch (e) {}
            await paint(back);
          } catch (e) { msg.textContent = e.message === 'LINK_REQUIRED' ? 'パスポートを LINE・Google・メール・ウォレットのどれかにつなぐと受け取れます（パスポートの「連携ログイン方法」から）。' : '受け取れませんでした（' + e.message + '）'; b.disabled = false; }
        };
      });
    } catch (e) { list.innerHTML = '<p style="margin:8px">ミッションを読めませんでした。ログインしてから開いてください。</p>'; }
  }
  window.EmuMissions = { open: open };
})();
