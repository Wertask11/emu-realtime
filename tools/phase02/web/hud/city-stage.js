/* 大階段のステージ（2026-12-21 創業者「大階段のステージの仕組み作って使えるようにして」。1/1 以降、実況・セミナー・イベントを開く側と見る側）。
   ・見る側: 大スクリーン（YouTube Live、または主催が出す文字・選んだ質問）、👏、質問を送る、いま見ている人数（人数だけ。名前や場所は出さない）
   ・開く側: 題名・YouTube Live の URL（任意）・画面の文字で始める → 画面の文字を変える・質問を画面に出す・終える。主催だけが変えられる（サーバーが決める）
   ・City の中: 催しのあいだ、大階段の上に大型スクリーンが降りる（hubHudSet('stage')）。大階段の案内カードの「開く」で、この窓が開く
   記録はこの PC の確認用データベースだけ（/api/phase02/city/stage）。見本の画面では「見本では開けない」と出す */
(function () {
  'use strict';
  if (window.SPCityStage) return;
  var API = '/api/phase02/city/stage', box = null, frame = null, st = null, open = false, timer = 0, off = false, pill = null, busy = false, lastLive = null;
  var $ = function (s) { return box.querySelector(s); };
  function node(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; if (t === 'button') n.type = 'button'; return n; }
  var MSG = { need_title: '題名を書いてください。', bad_video: 'YouTube の URL を入れてください（ほかのサイトは使えません）。', stage_busy: 'いまは別の人の催しが開かれています。終わってから始めてください。', not_live: 'この催しは終わりました。', host_only: '主催の人だけが変えられます。', owner_only: '催しを始められるのは、いまは運営だけです。', need_text: '質問を書いてください。', too_many: '質問は 1 つの催しで 5 つまでです。', too_fast: '' };
  async function call(body) {
    var r = await fetch(API + (body ? '' : open ? '?watch=1' : ''), body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin', cache: 'no-store' });
    if (r.status === 404 || r.status === 401 || !/json/.test(r.headers.get('content-type') || '')) { off = true; throw Object.assign(Error('off'), { off: true }); }
    var j = await r.json().catch(function () { return {}; }); if (!r.ok) throw Object.assign(Error(j.error || 'ng'), { code: j.error }); return j;
  }
  function say(t, ok) { var m = $('.cs-msg'); m.textContent = t || ''; m.classList.toggle('ok', !!ok); }
  function live() { return !!(st && st.event && st.event.state === 'live'); }
  function screen3d() {   // City の中の大型スクリーン（催しのあいだだけ降りる）
    var on = live(); if (on === lastLive || !frame) return; lastLive = on; try { frame.contentWindow.hubHudSet('stage', on ? '1' : '0'); } catch (e) { }
  }
  function drawPill() {
    if (!pill) { pill = node('button', 'cs-pill'); pill.onclick = function () { if (window.SPReizoAgent && window.SPReizoAgent.goStage) window.SPReizoAgent.goStage(); show(); }; (document.getElementById('spCityHud') || document.body).appendChild(pill); }
    var on = live() && !open; pill.hidden = !on; if (on) pill.textContent = '🔴 大階段でライブ中「' + st.event.title + '」　見る';
  }
  function draw() {
    screen3d(); drawPill(); if (!box || !open) return;
    var e = st && st.event, on = live(), host = on && e.host;
    $('.cs-state').textContent = off ? '見本' : on ? '🔴 ライブ中　👀 ' + st.viewers + ' 人' : 'いまは催しはありません';
    var scr = $('.cs-screen'), vid = on && e.video ? e.video : '';
    if (scr.dataset.v !== vid) { scr.dataset.v = vid; scr.textContent = ''; if (vid) { var f = node('iframe'); f.title = e.title; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.src = 'https://www.youtube-nocookie.com/embed/' + vid + '?autoplay=1&playsinline=1&rel=0'; scr.appendChild(f); } else { scr.appendChild(node('div', 'cs-slide')); } }
    var sl = scr.querySelector('.cs-slide');
    if (sl) { sl.textContent = ''; sl.appendChild(node('b', '', on ? e.title : '大階段のステージ')); sl.appendChild(node('p', '', off ? '見本の画面では、催しは開けません。3443 の確認用の画面で開けます。' : on ? e.screen || '' : st && st.canOpen ? '発表・セミナー・イベントの場所です。開きたいときは、下の「催しを始める」から。' : '発表・セミナー・イベントの場所です。催しが始まると、ここで見られます。')); if (on && e.shown) sl.appendChild(node('q', '', e.shown)); }
    var cap = $('.cs-caption'); cap.textContent = vid ? (e.screen || '') + (e.shown ? '　Q. ' + e.shown : '') : ''; cap.hidden = !cap.textContent;
    $('.cs-view').hidden = !on; $('.cs-clap span').textContent = on ? String(e.claps || 0) : '';
    var my = $('.cs-mine'); my.textContent = ''; if (on && !host) st.questions.filter(function (q) { return q.mine; }).forEach(function (q) { my.appendChild(node('li', q.shown ? 'on' : '', (q.shown ? '画面に出ています: ' : '送った質問: ') + q.text)); });
    $('.cs-open').hidden = on || off || !(st && st.canOpen); $('.cs-host').hidden = !host;
    if (host) {
      var L = $('.cs-qs'); L.textContent = ''; if (!st.questions.length) L.appendChild(node('li', 'none', 'まだ質問はありません'));
      st.questions.forEach(function (q) { var li = node('li', q.shown ? 'on' : ''), b = node('button', '', q.shown ? '画面から下げる' : '画面に出す'); li.appendChild(node('span', '', (q.name ? q.name + '：' : '') + q.text)); b.onclick = function () { act({ what: 'show', id: q.shown ? '' : q.id }); }; li.appendChild(b); L.appendChild(li); });
      if (document.activeElement !== $('.cs-hscreen')) $('.cs-hscreen').value = e.screen || '';
    }
  }
  async function pull() {
    clearTimeout(timer); if (off) return;
    var hud = document.getElementById('spCityHud');
    if (!document.hidden && hud && !hud.hidden && !busy) { busy = true; try { st = await call(null); } catch (x) { if (x.off) { draw(); busy = false; return; } } busy = false; draw(); }
    timer = setTimeout(pull, open ? 3000 : 20000);
  }
  async function act(body, done) {
    say(''); try { st = await call(body); draw(); if (done) say(done, true); return true; } catch (x) { if (x.off) { say('見本の画面では、催しは開けません。'); draw(); } else if (MSG[x.code] !== '') say(MSG[x.code] || 'うまくいきませんでした。少し待ってから、もう一度お試しください。'); return false; }
  }
  function make() {
    box = node('section', 'city-stage'); box.id = 'cityStage'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '大階段のステージ'); box.hidden = true;
    box.innerHTML = '<div class="cs-card"><header><b>🎤 大階段のステージ</b><small class="cs-state"></small><button type="button" class="cs-close" aria-label="閉じる">✕</button></header>' +
      '<div class="cs-screen" data-v="x"></div><p class="cs-caption" hidden></p>' +
      '<div class="cs-view" hidden><button type="button" class="cs-clap" aria-label="拍手">👏 <span></span></button><form class="cs-ask"><input maxlength="140" placeholder="質問を書く（主催が選ぶと画面に出ます）" aria-label="質問"><button>送る</button></form><ul class="cs-mine"></ul></div>' +
      '<form class="cs-open" hidden><p class="cs-h">催しを始める</p><label>題名<input class="cs-title" maxlength="60" required></label><label>YouTube Live の URL（なくてもよい）<input class="cs-video" inputmode="url" placeholder="https://www.youtube.com/live/…"></label><label>画面に出す文字<textarea class="cs-text" maxlength="300" rows="3"></textarea></label><button class="cs-go">始める</button><small>催しを始められるのは、いまは運営だけです。主催だけが画面を変えたり、終えたりできます。</small></form>' +
      '<div class="cs-host" hidden><p class="cs-h">主催の操作</p><label>画面に出す文字<textarea class="cs-hscreen" maxlength="300" rows="3"></textarea></label><button type="button" class="cs-upd">画面を変える</button><label>YouTube Live の URL<input class="cs-hvideo" inputmode="url"></label><button type="button" class="cs-vid">配信を変える</button><p class="cs-h">届いた質問</p><ul class="cs-qs"></ul><button type="button" class="cs-end">催しを終える</button></div>' +
      '<p class="cs-msg" role="status"></p></div>';
    (document.getElementById('spCityHud') || document.body).appendChild(box);
    $('.cs-close').onclick = hide; box.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    $('.cs-clap').onclick = function () { act({ what: 'clap' }); if (window.SPCitySound) window.SPCitySound.play('page'); };
    $('.cs-ask').onsubmit = function (e) { e.preventDefault(); var i = $('.cs-ask input'); act({ what: 'ask', text: i.value }, '質問を送りました。').then(function (ok) { if (ok) i.value = ''; }); };
    $('.cs-open').onsubmit = function (e) { e.preventDefault(); act({ what: 'open', title: $('.cs-title').value, video: $('.cs-video').value, screen: $('.cs-text').value }, '催しを始めました。City の大階段にスクリーンが降ります。').then(function (ok) { if (ok && window.SPCityLog) window.SPCityLog.mine('大階段で「' + $('.cs-title').value.slice(0, 40) + '」を始めました'); }); };
    $('.cs-upd').onclick = function () { act({ what: 'screen', screen: $('.cs-hscreen').value }, '画面を変えました。'); };
    $('.cs-vid').onclick = function () { act({ what: 'video', video: $('.cs-hvideo').value }, '配信を変えました。'); };
    $('.cs-end').onclick = function () { if (confirm('催しを終えます。よろしいですか？')) act({ what: 'end' }, '催しを終えました。'); };
  }
  function show() { if (!box) make(); open = true; box.hidden = false; drawPill(); [].forEach.call(document.querySelectorAll('iframe'), function (f) { try { if (f.contentDocument && f.contentDocument.pointerLockElement) f.contentDocument.exitPointerLock(); } catch (x) { } }); $('.cs-close').focus(); draw(); pull(); }
  function hide() { if (!box) return; open = false; box.hidden = true; var s = $('.cs-screen'); s.textContent = ''; s.dataset.v = 'x'; drawPill(); pull(); try { if (frame) frame.contentWindow.focus(); } catch (e) { } }
  window.SPCityStage = {
    attach: function (f, o) { frame = f; lastLive = null; off = !(o && o.stage); pull(); }, detach: function () { frame = null; clearTimeout(timer); if (box) hide(); if (pill) pill.hidden = true; },
    open: show, close: hide, state: function () { return st; }, isOpen: function () { return open; }
  };
})();
