/* オープンチャット（2026-12-31 創業者「自由に書けるようにして(OpenChatだから)」）。地球儀の画面と、City のログの両方から開く。
   だれが読めるか・消せるか・何を断るかは、サーバー（tools/phase02/city-chat.cjs）が決める */
window.SPCityChat = (function () {
  'use strict';
  var w = null, list, box, send, msg, data = null, timer = 0, busy = false, from = null, seenKey = 'sp_city_chat_seen';
  var URL_ = '/api/phase02/city/chat', WHY = { empty: 'メッセージを書いてください。', too_long: '200文字までで書いてください。', no_contact: 'リンク・メール・電話番号・ID は送れません。', no_rude: '人を傷つける言葉が入っているため、送れません。', too_fast: '少し待ってから、もう一度送ってください。', stopped: 'いまは書き込めません。', not_found: 'このメッセージは、もうありません。' };
  function n(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; if (t === 'button') e.type = 'button'; return e; }
  async function call(body) {
    var r = await fetch(URL_ + (!body && data ? '?v=' + encodeURIComponent(data.rev) : ''), body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin', cache: 'no-store' }), j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw Error(j.error || 'x'); if (!j.same) data = j; return !j.same;
  }
  function say(t) { var low = list.scrollHeight - list.scrollTop - list.clientHeight < 60; msg.textContent = t || ''; msg.hidden = !t; if (low) list.scrollTop = list.scrollHeight; }
  function when(t) { var d = new Date(t + 9 * 36e5), k = d.toISOString().slice(0, 10), now = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), h = d.toISOString().slice(11, 16); return k === now ? h : (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + h; }
  function seen() { try { return +localStorage.getItem(seenKey) || 0; } catch (e) { return 0; } }
  function mark() { var l = data && data.list; if (l && l.length) try { localStorage.setItem(seenKey, String(l[l.length - 1].at)); } catch (e) { } }
  async function act(b, ok, ask) { if (busy || ask && !confirm(ask)) return; busy = true; say(''); try { await call(b); draw(); say(ok); } catch (e) { say(WHY[e.message] || 'うまくいきませんでした。もう一度お試しください。'); } busy = false; }
  function draw(jump) {
    if (!w || !data) return; var low = jump || list.scrollHeight - list.scrollTop - list.clientHeight < 60; list.textContent = '';
    if (!data.list.length) list.appendChild(n('li', 'oc-none', 'まだメッセージはありません。最初のひとことを書いてみませんか。'));
    data.list.forEach(function (m) {
      var li = n('li', m.mine ? 'is-mine' : ''), top = n('div', 'oc-top'), b; li.appendChild(top); top.appendChild(n('b', '', m.mine ? 'あなた' : m.name || 'SchoolPark の住民')); top.appendChild(n('small', '', when(m.at)));
      if (m.hidden) top.appendChild(n('em', '', m.mine || data.owner ? '報告があり、確認中（ほかの人には見えません）' : ''));
      if (data.owner && m.reports && !m.hidden) top.appendChild(n('em', '', '報告 ' + m.reports));
      li.appendChild(n('p', '', m.text));
      var add = function (t, f) { b = n('button', '', t); b.onclick = f; top.appendChild(b); };
      if (!m.mine && !data.owner) { if (m.told) top.appendChild(n('em', '', '報告しました')); else add('報告', function () { act({ report: m.id }, '報告しました。運営が確かめます。', 'このメッセージを報告しますか？'); }); }
      if (m.mine || data.owner) add('消す', function () { act({ remove: m.id }, '消しました。', 'このメッセージを消しますか？ 元には戻せません。'); });
      if (data.owner && !m.mine) { if (m.hidden || m.reports) add('問題なし', function () { act({ restore: m.id }, 'みんなに見えるようにしました。'); }); add(m.stopped ? '書けるようにする' : 'この人を止める', function () { act(m.stopped ? { unstop: m.id } : { stop: m.id }, m.stopped ? '書けるようにしました。' : 'この人は書き込めなくなりました。', m.stopped ? '' : 'この人の書き込みを止めますか？'); }); }
      list.appendChild(li);
    });
    box.disabled = send.disabled = data.stopped; box.placeholder = data.stopped ? 'いまは書き込めません' : 'メッセージを書く（200文字まで）'; if (low) list.scrollTop = list.scrollHeight; mark();
  }
  async function pull(jump) { try { if (await call() || jump) draw(jump); if (msg.dataset.off) { delete msg.dataset.off; say(''); } } catch (e) { if (!data) { say('読み込めませんでした。少し待つと、もう一度読みます。'); msg.dataset.off = '1'; } } }
  function make() {
    w = n('div', 'oc-win'); w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', 'オープンチャット'); w.hidden = true;
    var c = n('div', 'oc-card'), h = n('header'), x = n('button', 'oc-x', '×'), f = n('form'); x.setAttribute('aria-label', '閉じる'); x.onclick = close;
    h.appendChild(n('b', '', 'オープンチャット')); h.appendChild(n('small', '', '公式パスを持っている人みんなが読めます。名前・学校・住所・連絡先は書かないでください。')); h.appendChild(x);
    list = n('ol'); list.setAttribute('aria-live', 'polite'); msg = n('p', 'oc-msg'); msg.setAttribute('role', 'status'); msg.hidden = true;
    box = n('input'); box.maxLength = 200; box.setAttribute('aria-label', 'メッセージ'); box.autocomplete = 'off'; box.enterKeyHint = 'send'; send = n('button', '', '送る'); send.type = 'submit'; f.appendChild(box); f.appendChild(send);
    f.addEventListener('submit', async function (e) { e.preventDefault(); if (busy) return; if (!box.value.trim()) return say(WHY.empty); busy = true; send.disabled = true; say(''); try { await call({ text: box.value }); box.value = ''; draw(true); } catch (x2) { say(WHY[x2.message] || '送れませんでした。もう一度お試しください。'); } busy = false; send.disabled = !!(data && data.stopped); });
    c.appendChild(h); c.appendChild(list); c.appendChild(msg); c.appendChild(f); w.appendChild(c); document.body.appendChild(w);
    w.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') close(); }); w.addEventListener('click', function (e) { if (e.target === w) close(); });   // 書いている間に、City が歩かないように
  }
  function close() { if (!w || w.hidden) return; w.hidden = true; clearInterval(timer); document.body.classList.remove('oc-open'); if (from && from.isConnected) from.focus(); }
  return {
    open: function (b) { from = b || document.activeElement; if (!w) make(); w.hidden = false; document.body.classList.add('oc-open'); say(''); draw(true); pull(true); clearInterval(timer); timer = setInterval(function () { if (!document.hidden) pull(); }, 6000); w.querySelector('.oc-x').focus(); },
    close: close,
    /* まだ読んでいない数（地球儀の画面のしるし） */
    fresh: async function () { try { await call(); var s = seen(); return data.list.filter(function (m) { return !m.mine && !m.hidden && m.at > s; }).length; } catch (e) { return 0; } }
  };
})();
