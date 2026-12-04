/* はじめての冒険 ⑥〜⑰（12/1 オーナー。docs/plans/09-onboarding-and-missions.md）。
   本物の画面を開いて、押すところを光らせ（枠の中の画面も）、押されたら次へ。
   投稿・役に立った・応援はサーバーの数で確かめる。見つからない・保存できないときは同じ体験をやり直す。未完了のまま次へ進めない。 */
(function () {
  'use strict';
  var OB = window.EmuOnboarding;
  if (!OB) return;
  var T = OB.tools, w = window, d = document;

  /* ── 枠（iframe）の中も含めて探す ── */
  function docs() {
    var out = [d];
    (function walk(doc) {
      Array.prototype.forEach.call(doc.querySelectorAll('iframe'), function (f) {
        try { var cd = f.contentDocument; if (cd && cd.body && isShown(f)) { out.push(cd); walk(cd); } } catch (e) {}
      });
    })(d);
    return out;
  }
  function isShown(el) {
    if (!el || !el.isConnected || el.closest('#obCoach,.ob-gift,.ob-preview')) return false;
    var win = el.ownerDocument.defaultView, node = el;
    if (!win) return false;   // 読み込み直されて、もう使われていない枠の中
    while (node && node.nodeType === 1) {
      var css = win.getComputedStyle(node);
      if (node.hidden || css.display === 'none' || css.visibility === 'hidden') return false;
      node = node.parentElement;
    }
    var r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }
  function find(q) {
    if (!q) return null;
    if (typeof q === 'function') return q();
    var list = Array.isArray(q) ? q : [q], ds = docs();
    for (var i = 0; i < list.length; i++) {
      var it = typeof list[i] === 'string' ? { sel: list[i] } : list[i];
      for (var j = ds.length - 1; j >= 0; j--) {
        var els = ds[j].querySelectorAll(it.sel || 'button,a,[role=button],[role=tab]');
        for (var k = 0; k < els.length; k++) {
          var e = els[k];
          if (!isShown(e) || (it.enabled && (e.disabled || e.getAttribute('aria-disabled') === 'true'))) continue;
          if (it.text && !it.text.test(((e.textContent || '') + ' ' + (e.getAttribute('aria-label') || '')).trim())) continue;
          return e;
        }
      }
    }
    return null;
  }
  function rectProxy(target, avoid) {
    return { getBoundingClientRect: function () {
      if (!target.isConnected || !target.ownerDocument.defaultView) return { left: 0, top: 0, width: 0, height: 0 };
      var r = target.getBoundingClientRect(), x = r.left, y = r.top, width = r.width, height = r.height, win = target.ownerDocument.defaultView;
      while (win && win.frameElement) {
        var frame = win.frameElement, fr = frame.getBoundingClientRect();
        var sx = frame.offsetWidth ? fr.width / frame.offsetWidth : 1, sy = frame.offsetHeight ? fr.height / frame.offsetHeight : 1;
        x = fr.left + (x + frame.clientLeft) * sx; y = fr.top + (y + frame.clientTop) * sy; width *= sx; height *= sy; win = win.parent;
      }
      var left = Math.max(0, x), top = Math.max(0, y), right = Math.min(innerWidth, x + width), bottom = Math.min(innerHeight, y + height);
      (avoid || []).filter(Boolean).forEach(function (el) {
        var extra = rectProxy(el).getBoundingClientRect(); if (!extra.width || !extra.height) return;
        left = Math.min(left, extra.left); top = Math.min(top, extra.top); right = Math.max(right, extra.left + extra.width); bottom = Math.max(bottom, extra.top + extra.height);
      });
      return { left: left, top: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
    } };
  }
  // One scoped listener set per instruction, including newly mounted same-origin frames.
  // Retry never completes a chapter. All listeners and timers are removed before the next instruction.
  async function guide(o) {
    var runSignal = T.signal;
    var abort = new AbortController(), hooked = new Set(), clean = [], target = null, clicked = false, received = false, released = false, finished = false, watchError = null, busyShown = '', busyOrig = null, messageMounted = false;
    var resolveDone, done = new Promise(function (resolve) { resolveDone = resolve; }), inlineNote = null;
    // A conversation needs its whole log, not just its input, to remain readable.
    // Put its guidance in the document flow instead of floating above replies.
    function mountInline() {
      var host = o.inlineHost && o.inlineHost();
      if (!host || !isShown(host)) return;
      if (!inlineNote) {
        inlineNote = host.ownerDocument.createElement('details');
        inlineNote.setAttribute('data-ob-inline-guide', '');
        inlineNote.style.cssText = 'position:static;margin:0 0 10px;padding:8px 10px;border:1px solid #c9dcf2;border-radius:8px;background:#fff;color:#3a2a20;font-size:13px;line-height:1.7;overflow-wrap:anywhere';
        var summary = host.ownerDocument.createElement('summary');
        summary.textContent = o.inlineSummary; summary.style.cursor = 'pointer'; inlineNote.appendChild(summary);
        var text = host.ownerDocument.createElement('p'); text.innerHTML = o.text; inlineNote.appendChild(text);
        (o.actions || []).forEach(function (a) {
          var btn = host.ownerDocument.createElement('button'); btn.type = 'button'; btn.textContent = a.label;
          btn.onclick = function () { if (a.done) resolveDone(true); else if (a.onClick) a.onClick(btn); };
          inlineNote.appendChild(btn);
        });
      }
      if (inlineNote.parentElement !== host) host.insertBefore(inlineNote, host.firstChild);
    }
    /* 12/1 夜 オーナー「ちゃんと選ばせて。他の機能とか選べないようにして」：block のときは、光らせたところ・冷蔵庫くん・
       そこから開いた窓（読む画面など）のほかは押せないようにする（押しても何も起きない） */
    function allowed(node) {
      if (!node || !node.closest) return true;
      if (node.closest('#obCoach, #obSkip, .ob-gift, [data-ob-inline-guide]')) return true;
      if (o.readOnly && node.closest('button,a,input,textarea,select,[role="button"]')) return false;
      /* noClose：投稿の画面など、閉じると続けられない窓は、閉じるボタンも押せない（12/2 ChatGPT の確認「投稿フォームを閉じるとガイドが残って進めない」） */
      if (o.noClose) {
        var cb = node.closest('button, a, [role="button"]');
        var cl = cb ? (cb.textContent || '') + ' ' + (cb.getAttribute('aria-label') || '') : '';
        if (cb && (cb.hasAttribute('data-close') || cb.hasAttribute('data-talk-close') || /閉じる|^\s*[×✕]\s*$/.test(cl))) return false;
      }
      /* 光らせたところ・その場面で使ってよいところ（allow）は、窓の中でも押せる（12/1 夜「押しても先に進まない」：記録の窓の一覧が止まっていた） */
      var ok = [].concat(o.allow ? o.allow() : [], [find(o.find)]).filter(Boolean);
      if (ok.some(function (el) { return el === node || (el.contains && el.contains(node)); })) return true;
      var dlg = node.closest('[aria-modal="true"], dialog[open], [role="dialog"]');
      if (dlg) {
        /* 開いた窓の中は、読む・閉じる・その場面で使うボタンだけ（窓の中のほかの機能へは行かせない） */
        var btn = node.closest('button, a, [role="button"], input, select, textarea, summary');
        if (!btn) return true;
        var label = (btn.textContent || '') + ' ' + (btn.getAttribute('aria-label') || '');
        return btn.hasAttribute('data-close') || /閉じる|^\s*[×✕]\s*$/.test(label) || (o.dialogAllow ? o.dialogAllow.test(label) : false);
      }
      var list = [].concat(o.allow ? o.allow() : [], [find(o.find)]).filter(Boolean);
      return list.some(function (el) { return el === node || (el.contains && el.contains(node)); });
    }
    function blocker(event) {
      if (selfClick) return;   // 冷蔵庫くんが自分で押す（開き直す）ときは止めない
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      /* keepBlock：押したあと（結果を待つあいだ）も、光と暗さは消すが、ほかの場所（左のメニューなど）は押せないまま（12/1 夜「この時ヒダリのやつ押せるからやめて」） */
      if (!o.block || finished || (!o.keepBlock && (released || (o.block === 'untilClick' && clicked)))) return;
      if (allowed(event.target)) return;
      event.preventDefault(); event.stopImmediatePropagation();
    }
    function observe(doc) {
      if (finished || !doc || hooked.has(doc) || !doc.defaultView) return; hooked.add(doc);
      /* 12/1 夜（本番で通して原因が分かった「進行不能」）：枠が読み込み直されると doc.defaultView が null になり、後片付けで落ちて場面ごと止まっていた。
         つけたときの window を覚えておき、後片付けは落ちないように */
      var frameWindow = doc.defaultView;
      // A newly opened frame can become clickable before the next 500ms tick.
      // Attach on load as well so its first real click is not lost.
      var loaded = function (event) { if (event.target && event.target.tagName === 'IFRAME') docs().forEach(function (x) { try { observe(x); } catch (e) {} }); };
      doc.addEventListener('load', loaded, true);
      clean.push(function () { try { doc.removeEventListener('load', loaded, true); } catch (e) {} });
      ['pointerdown', 'mousedown', 'click', 'touchstart'].forEach(function (k) { doc.addEventListener(k, blocker, { capture: true, passive: false }); clean.push(function () { try { doc.removeEventListener(k, blocker, true); } catch (e) {} }); });
      if (o.block) { doc.addEventListener('keydown', blocker, true); clean.push(function () { try { doc.removeEventListener('keydown', blocker, true); } catch (_) {} }); }
      var click = function (event) { var reaction = event.target.closest && event.target.closest('[data-react="good"][data-id]'); if (reaction && o.step.indexOf('⑦') === 0) T.evidence = { postId: reaction.dataset.id }; var current = find(o.find); if (current && current.contains(event.target)) { clicked = true; if (!o.signal && !o.message) resolveDone(true); } };
      var message = function (event) {
        if (!o.message || event.origin !== location.origin || event.source !== frameWindow.parent || doc === d) return;
        if (o.message(event.data || {})) { received = true; resolveDone(true); }
      };
      doc.addEventListener('click', click, true); frameWindow.addEventListener('message', message);
      clean.push(function () { try { doc.removeEventListener('click', click, true); } catch (e) {} try { frameWindow.removeEventListener('message', message); } catch (e) {} });
    }
    try {
      if (o.inlineHost) T.quiet();
      docs().forEach(function (doc) { try { observe(doc); } catch (e) {} });
      /* 開く（12/1 夜「画面離れたりしてもちゃんと誘導して」「押したら失敗するの辞めて」）：
         開くのに失敗しても止めない。光らせる場所が見つからない（ほかの画面へ行った）ときは、少し待ってから自分で開き直す */
      var reopen = async function () { if (!o.open) return; labDiscard(); try { var opening = o.open(); await (T.cancellable ? T.cancellable(opening, runSignal) : opening); } catch (e) { if (runSignal && runSignal.aborted) throw e; } await T.sleep(o.openWait || 400); };
      await reopen();
      var missingSince = 0, lastReopen = Date.now(), lostSince = 0;
      /* 12/1 夜 オーナー「何故か進行不能になる」：見張りの中で1回でもエラーになると、見張りが止まって先へ進めなくなっていた。
         エラーはその回だけ飛ばして、見張りは続ける */
      var watchFailures = 0;
      var watching = T.waitFor(async function () {
        try { var ready = await tick(); watchFailures = 0; return ready; }
        catch (e) {
          // A transient frame replacement may recover. A persistent exception
          // must reach the retry UI, never leave an immortal silent watcher.
          if (++watchFailures < 3) return false;
          watchError = new Error('GUIDE_WATCH_FAILED'); resolveDone(false); return true;
        }
      }, 0, abort.signal).catch(function (error) { watchError = error; resolveDone(false); });
      async function tick() {
        if (T.cancelled && T.cancelled() || T.sessionChanged() || T.maintenanceActive()) { resolveDone(false); return true; }
        docs().forEach(function (doc) { try { observe(doc); } catch (e) {} });
        var next = find(o.find);
        if (!next && !clicked && o.open && o.autoReopen !== false) {
          if (!missingSince) missingSince = Date.now();
          if (Date.now() - missingSince > 4000 && Date.now() - lastReopen > 9000) {
            lastReopen = Date.now(); missingSince = 0;
            var tx = d.querySelector('#obCoach .text'); if (tx && !tx.querySelector('.ob-back')) tx.insertAdjacentHTML('afterbegin', '<span class="ob-back">画面が変わったみたい。もどるね！<br></span>');
            reopen().catch(function () { resolveDone(false); });
          }
        } else missingSince = 0;
        /* 12/2：光らせていた場所が消えたまま戻らない（窓を閉じた・ほかの画面へ行った）のに、開き直す方法がないときは、
           ほかを塞いだまま止めない。少し待ってから、その場面をもう一度（run が「もう一度いっしょにやろう」で続ける） */
        if (!next && target && !clicked && !o.open && o.find) {
          if (!lostSince) lostSince = Date.now();
          if (Date.now() - lostSince > 8000) { resolveDone(false); return true; }
        } else lostSince = 0;
        if (next && next !== target) { target = next; target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
        /* 押したあと、結果（保存・送信）を待つあいだは光と暗さを消す（理由を選ぶ窓などがグレーに沈まないように） */
        if (clicked && (o.signal || o.message) && (!o.block || o.block === 'untilClick')) { if (!released) { released = true; T.release(); } }
        else if (target && !o.inlineHost) T.point(function () { var current = find(o.find); return current ? rectProxy(current, o.avoid ? o.avoid() : []) : null; });
        if (o.inlineHost) mountInline();
        /* 押したあと、結果を待つあいだは「〜しているよ。待ってね」に変える（前は「押そう」のままだった） */
        /* busy は true（busyText を出す）か、出したい文。状態が変わったら言葉を変え、もとに戻ったら元の言葉にもどす */
        if (o.busy && messageMounted) {
          var bv = o.busy({ clicked: clicked }), want = bv ? (typeof bv === 'string' ? bv : (o.busyText || '待っててね…')) : '';
          var bx = d.querySelector('#obCoach .text'), ba = d.querySelector('#obCoach .ob-actions');
          if (want !== busyShown) {
            if (want) { if (busyOrig === null && bx) busyOrig = bx.innerHTML; if (bx) bx.innerHTML = want; if (ba) ba.hidden = !o.busyActions; if (released) T.release(); }
            else { if (bx && busyOrig !== null) bx.innerHTML = busyOrig; if (ba) ba.hidden = false; busyOrig = null; }
            busyShown = want;
          }
        }
        if (o.signal && await o.signal({ clicked: clicked, received: received })) { resolveDone(true); return true; }
        return false;
      }
      /* 12/1 夜 オーナー「ちゃんと画面転移してから進んで（掛け合わせのときもそう）」：光らせる場所が出て、動きが止まってから話す */
      if (o.find) {
        var last = '', same = 0, t0 = Date.now();
        while (same < 2 && Date.now() - t0 < (last ? 2000 : 3000)) {
          var el0 = null; try { el0 = find(o.find); } catch (e) {}
          var r0 = el0 ? el0.getBoundingClientRect() : null, key = r0 ? [r0.left, r0.top, r0.width, r0.height].map(Math.round).join(',') : '';
          same = key && key === last ? same + 1 : 0; last = key;
          await T.sleep(150);
        }
      }
      var acts = (o.open ? [{ label: 'この画面にもどる', onClick: function () { reopen().catch(function () { resolveDone(false); }); return false; } }] : []).concat((o.actions || []).map(function (a) {
        return a.done ? Object.assign({}, a, { onClick: function () { resolveDone(true); return false; } }) : a;
      }));
      var initialBusy = o.busy && o.busy({ clicked: clicked });
      busyShown = initialBusy ? (typeof initialBusy === 'string' ? initialBusy : (o.busyText || '待っててね…')) : '';
      busyOrig = busyShown ? o.text : null;
      if (o.inlineHost) mountInline();
      var saying = o.inlineHost ? done : T.say({ step: o.step, text: busyShown || o.text, mode: 'guide', actions: acts, wait: done });
      messageMounted = true;
      var initialActions = d.querySelector('#obCoach .ob-actions'); if (initialActions && busyShown) initialActions.hidden = !o.busyActions;
      var result = await (T.cancellable ? T.cancellable(saying, runSignal) : saying);
      if (result !== true) throw watchError || new Error('CHAPTER_RETRY');
    } finally {
      if (inlineNote) inlineNote.remove();
      finished = true; abort.abort(); clean.forEach(function (off) { try { off(); } catch (e) {} }); T.point(null);
      /* 「〜しているよ」で隠したボタンの場所を、つぎの吹き出しのためにもどす */
      if (busyShown) { var bf = d.querySelector('#obCoach .ob-actions'); if (bf) bf.hidden = false; }
    }
  }
  function call(name) { if (T.cancelled && T.cancelled()) throw new Error('ADVENTURE_SKIPPED'); var f = w[name]; if (typeof f === 'function') { var a = [].slice.call(arguments, 1); return f.apply(w, a); } }
  async function nice(text) { await T.say({ step: '', text: text, actions: [{ label: 'つぎへ ›', primary: true }] }); }
  /* いまのアプリ内EMUER（応援・ショップに使える。/api/emu/gifts/me） */
  async function balanceLine() {
    try {
      var h = await w.emuAuthHeaders(false);
      var r = await fetch('https://emu-realtime.onrender.com/api/emu/gifts/me', { headers: h });
      var v = await r.json();
      /* 12/1 夜：左下の EMUER（ウォレットに入っている分）とちがう数字に見えたので、どこの数字かを言う */
      return r.ok && v && v.ok ? '<br><small>アプリの中で使える EMUER：<b>' + Number(v.balance || 0).toLocaleString() + ' EMUER</b><br>（応援や公式ショップにそのまま使えるよ。左下の EMUER は、ウォレットに入っている分）</small>' : '';
    } catch (e) { return ''; }
  }
  async function giftBox(amount, line) {
    var bal = await balanceLine();
    return new Promise(function (resolve) {
      T.sfx.gift();
      var g = d.createElement('div'); g.className = 'ob-gift'; g.setAttribute('role', 'dialog');
      g.innerHTML = '<div class="box"><div style="font-size:42px">🎁</div><div style="font-weight:700;margin:6px 0">冷蔵庫くんからプレゼント</div><div class="big">+' + amount + ' EMUER</div><p style="margin:8px 0 14px;color:#6b5a48">' + line + bal + '</p><div class="ob-actions" style="justify-content:center"><button class="primary" type="button">ありがとう！</button></div></div>';
      d.body.appendChild(g); g.querySelector('button').onclick = function () { g.remove(); resolve(); };
    });
  }
  function isPhone() { return matchMedia('(max-width: 760px)').matches; }

  OB.dom = { lockCityNavigation: lockCityNavigation, closeGuideLibrary: closeGuideLibrary, docs: docs, find: find, guide: guide };
  /* ナレッジラボの「保存していない研究内容があります」を出さない（冒険の中の研究は、次の場面へ進むときに閉じる） */
  function labDiscard() { docs().forEach(function (doc) { try { var u = doc.defaultView && doc.defaultView.EmuLabUnsaved; if (u && typeof u.discard === 'function') u.discard(); } catch (e) {} }); }
  function noMixLeft() { var q = find('#mixQuota'); return !!(q && /もう混ぜられません|準備中/.test(q.textContent)); }
  function filled(sel) { var e = find(sel); return !!(e && String(e.value || '').trim()); }
  /* 入れてもらう欄：光らせて、中身が入っているときだけ「これでOK」で進める（空なら進めない） */
  async function check(step, text, sel) {
    var t = await T.waitFor(function () { return find(sel); }, 6000);
    if (!t) return;
    try { t.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch (e) {}
    T.point(function () { var c = find(sel); return c ? rectProxy(c) : null; });
    try { t.focus({ preventScroll: true }); } catch (e) {}
    await T.say({ step: step, text: text, mode: 'guide', extra: function (x) { var m = d.createElement('div'); m.className = 'ob-msg'; x.appendChild(m); },
      actions: [{ label: 'これでOK', primary: true, onClick: function (btn) {
        if (filled(sel)) return true;
        var m = btn.closest('.ob-bubble').querySelector('.ob-msg');
        if (!find(sel)) { if (m) m.textContent = '画面を開き直すね。入れてから押してね。'; openCompose().then(function () { var c2 = find(sel); if (c2) { T.point(function () { var c3 = find(sel); return c3 ? rectProxy(c3) : null; }); try { c2.focus(); } catch (e) {} } }); return false; }
        if (m) m.textContent = 'まだ空っぽだよ。入れてから押してね。';
        try { find(sel).focus(); } catch (e) {}
        return false;
      } }] });
    T.point(null);
  }
  /* 指して説明する（つぎへ を押すまで）。見つからなければ、話すだけ */
  async function show(step, text, q, label) {
    var t = await T.waitFor(function () { return find(q); }, 6000);
    if (t) { try { t.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch (e) {} T.point(function () { var current = find(q); return current ? rectProxy(current) : null; }); }
    await T.say({ step: step, text: text, mode: t ? 'guide' : 'talk', actions: [{ label: label || 'つぎへ ›', primary: true }] });
    T.point(null);
  }
  var CH = OB.chapters;

  /* ⑥ 投稿：あいさつでもよいので本当に届ける。話して書く機能は任意。
     先に「知識を読む」を出して、読み込み終わるのを待つ（前は真っ白のまま話しはじめていた） */
  async function openFeed() {
    await call('showEmuFeed');
    var ready = await T.waitFor(function () { var f = d.getElementById('emuKnowledgeFrame'); return !f || f.dataset.ready === 'true'; }, 10000);
    if (!ready) throw new Error('FEED_NOT_READY');
  }
  async function feedReady() {
    T.point(null);
    var error;
    await T.say({ step: '知識を読む', text: 'みんなの知識を開いているよ…', mode: 'talk', actions: [], wait: openFeed().catch(function (e) { error = e; }) });
    if (error) throw error;
  }
  /* 投稿の画面を開く（もう開いていれば何もしない）。⑥のとちゅうで閉じられたときに開き直す */
  var selfClick = false;
  async function openCompose() {
    if (find('#title')) return;
    /* feedReady は吹き出しを出すので使わない（いまの案内の吹き出しが消えてしまう）。だまって開いて、読み込みを待つ */
    if (!find('[data-compose]')) { await call('showEmuFeed'); await T.waitFor(function () { var f = d.getElementById('emuKnowledgeFrame'); return (!f || f.dataset.ready === 'true') && find('[data-compose]'); }, 10000); }
    var b = find('[data-compose]'); if (b) { selfClick = true; try { b.click(); } finally { selfClick = false; } }
    await T.waitFor(function () { return find('#title'); }, 8000);
  }
  CH.push({ step: 's06', run: async function () {
    await feedReady();

    await T.say({ step: '⑥ 知識を届ける', text: 'ここが<b>知識を読む</b>。<br>みんなの「やってみた」が並んでいるよ。' });
    await T.say({ step: '⑥ 知識を届ける', text: 'きみも、ひとつ届けてみよう。<br>大きな話じゃなくていいよ。あいさつでも、最近やってみたことでも。' });
    await guide({ step: '⑥ 知識を届ける', text: '<b>「＋ 知識を届ける」</b>を押してみて。', open: openFeed, openWait: 200, find: ['[data-compose]'], block: true });
    /* 12/1 夜 オーナー「それぞれフォーカスして。テーマ→タイトル→本文→タグ」「フォーカスさせてるのは投稿させるためやから、次へ行けるようにしないで」
       「近いものを選ばせて」「今回は特別に、僕がお手伝いするよ！で話して書くを選ばせて、投稿まですぐできるように。整えてもらうの紹介もして」
       ① テーマを実際に選ぶ → ② 話して書く（まとまるとタイトル・本文・タグが入る）→ ③〜⑤ 入った中身を1つずつ確かめる（空なら進めない）
       → 整えてもらうの紹介 → 知識を届ける */
    await T.waitFor(function () { return find('#title'); }, 10000);
    var fold = find('#composeThemeFold'); if (fold && !fold.open) fold.open = true;
    var themeBefore = (find('#composeThemeFold [data-theme-now]') || {}).textContent || '';
    await guide({ step: '⑥ テーマ', open: openCompose, noClose: true, text: 'まずは<b>テーマ</b>。どんなお話か、<b>近いものを選んでね</b>。', find: ['#composeThemes', '#composeThemeFold'], block: true,
      signal: function (st) { return st.clicked && !!find('#composeThemes button.active, #composeThemes [aria-pressed="true"], #composeThemes [aria-checked="true"]') || ((find('#composeThemeFold [data-theme-now]') || {}).textContent || '') !== themeBefore; } });
    await guide({ step: '⑥ 話して書く', open: openCompose, noClose: true, text: '今回は特別に、<b>ぼくがお手伝いするよ！</b><br><b>「冷蔵庫くんと話して書く」</b>を押してね。', find: [{ text: /冷蔵庫くんと話して書く/ }], block: true });
    /* 会話は本人が「投稿用にまとめて」を選ぶまで続ける。
       最初の返事だけで会話を切り上げさせない。既存の会話・下書き生成は変更しない。 */
    var talkPanel = function () { return find('[data-talk-panel]'); };
    var drafted = function () {
      var p = find('[data-talk-preview]');
      return !!p && ['[data-talk-preview-title]', '[data-talk-preview-body]'].every(function (sel) {
        var item = p.querySelector(sel); return item && item.textContent.trim();
      });
    };
    await guide({ step: '⑥ 話してみよう', open: openCompose, noClose: true, inlineHost: talkPanel, inlineSummary: '返事を読みながら話そう。話せたら「投稿用にまとめて」。', text: '下の欄に、<b>あったこと・やってみたこと</b>を書いて<b>「送る」</b>を押してね。<br>ぼくの質問に答えながら、何度でも話を続けられるよ。<br>話したいところまで話せたら、会話の下の<b>「投稿用にまとめて」</b>で投稿の案にできるよ。', find: ['[data-talk-input]', { text: /冷蔵庫くんと話して書く/ }], block: true,
      allow: function () { return [talkPanel()]; }, avoid: function () { return [find('[data-talk-send]'), find('[data-talk-draft]')]; }, actions: [{ label: '自分で書く', done: true }], signal: drafted });
    if (find('[data-talk-preview]') && !(filled('#title') && filled('#body'))) await guide({ step: '⑥ 案を使う', open: openCompose, noClose: true, text: 'できた案だよ。よければ<b>「この案を使う」</b>を押そう。<br>タイトルと本文に入るよ。', find: ['[data-talk-use]'], block: true,
      allow: function () { return [talkPanel()]; }, actions: [{ label: '自分で書く', done: true }], signal: function () { return filled('#title') && filled('#body'); } });
    await check('⑥ タイトル', 'ここが<b>タイトル</b>。何を届けるのかを、ひとことで。<br>直したいところがあれば、直してね。', '#title');
    await check('⑥ 本文', 'ここが<b>本文</b>。あったこと、やってみたこと、わかったこと。<br>読みやすいか、見てみてね。', '#body');
    await check('⑥ タグ', 'ここは<b>タグ</b>。探している人が見つけやすくなる言葉だよ。<br>なければ、ひとつ入れてみよう（例：あいさつ）。', '#tags');
    await show('⑥ 整えてもらう', 'ちなみに、自分で書いたときは<b>「🧊 冷蔵庫くんに整えてもらう」</b>で、誤字や読みにくいところを、ぼくが直してあげる（1日3回まで）。', ['[data-proofread]'], 'わかった');
    await guide({ step: '⑥ 届ける', open: openCompose, noClose: true, text: 'じゅんびできた！<b>「知識を届ける」</b>を押そう。<br>きみの言葉が、だれかに届くよ。',
      find: ['#publish'], block: 'untilClick', message: function (m) { if (m.type === 'emu-knowledge-post-added' && !m.edited && m.post && m.post.id) { T.evidence = { postId: m.post.id }; return true; } return false; } });
    /* 12/1 夜 オーナー「投稿演出の後に冷蔵庫くん出して」：投稿できた演出（桜・雪）が終わるのを待つ */
    T.quiet();
    await T.sleep(400);
    /* 12/1 夜（本番で通して確認）：演出の窓は「フィードを見る」を押すまで開いたままなので、前は冷蔵庫くんが20秒消えていた。
       演出を少し見せてから、「フィードを見る」を光らせて押してもらう（「続けて投稿」などほかは押せない） */
    var sakura = function () { var m = d.getElementById('sakuraModal'); return m && m.classList.contains('active') ? m : null; };
    if (sakura()) {
      await T.sleep(1800);
      if (sakura()) await guide({ step: '⑥ とどいた', text: 'とどいたよ！🎉<br><b>「フィードを見る」</b>を押して、きみの投稿を見てみよう。', find: ['#skBtnFeed'], block: true, signal: function () { return !sakura(); } });
    }
    await nice('きみの言葉が、だれかの「やってみよう」になるかもしれないね。');
  } });

  /* ⑦ 役に立った */
  CH.push({ step: 's07', run: async function () {
    await guide({ step: '⑦ 役に立った', text: 'つぎは、だれかの投稿に<b>🫶「役に立った」</b>をおくってみよう。<br>読んで「いいな」と思ったら押す。書いた人にちゃんと届くよ。', open: function () { call('showEmuFeed'); },
      find: [{ sel: '[data-react="good"]', enabled: true }], block: 'untilClick', message: function (m) { return m.type === 'emu-knowledge-reaction-result' && m.ok === true; },
      /* 12/1 夜（本番で通して確認）：押したあと理由を選ぶ窓が開くのに、「押してみよう」のままだった */
      busy: function () { return !!find('#emuGoodSheet.open'); }, busyText: '<b>どんなふうに役に立ったか</b>、理由を1つ以上えらんで<b>「Goodを届ける」</b>を押してね。<br><small>ひとことは書かなくてもOK。</small>' });
    await nice('おくれた！🫶 「役に立った」は、書いた人の大きな元気になるんだ。');
  } });

  /* ⑧ 応援（EMUER が無い → 冷蔵庫くんから 100 → 応援してみる） */
  CH.push({ step: 's08', run: async function () {
    await guide({ step: '⑧ 応援', text: 'もう1つ、投稿に<b>💐「応援」</b>もできるよ。<br>まず開いて、贈る数や必要な EMUER を見てみよう。まだ足りなくても大丈夫。', open: openFeed, find: ['[data-cheer]'], block: 'untilClick' });
    await T.say({ step: '⑧ 特別なプレゼント', text: '応援に使えるように、ぼくから<b>100 EMUER（アプリ内）</b>を渡すね。このパスポートで一度だけのプレゼントだよ。' });
    var gift;
    try { gift = await T.api('/gift', { kind: 'gift100' }); }
    catch (error) {
      if (!error.body || error.body.error !== 'GUEST_GIFT_LIMIT') throw error;
      await T.say({ step: '⑧ プレゼントの回数', text: 'この回線からのゲスト用プレゼントは、今日は3回分になったよ。<br>このパスポートにログイン方法をつないで続けるか、明日またここから再開できるよ。', actions: [{ label: 'このパスポートをつなぐ', primary: true }] });
      if (!await T.connect('きみのパスポートは、まだ<b>この端末の中だけ</b>にあるんだ。<br>ここで<b>つなげとこう！</b>')) throw error;
      gift = await T.api('/gift', { kind: 'gift100' });
    }
    if (!gift.ok) throw new Error('GIFT_NOT_CONFIRMED');
    if (gift.created) await giftBox(100, '受け取りを確認できたよ！<br>この EMUER で、気になった投稿を応援してみよう。');
    else await T.say({ step: '⑧ 応援', text: '100 EMUER は、このパスポートで受け取り済みだよ。<br>つぎは、実際に応援を届けてみよう。' });
    if (typeof w.emuerV2RefreshBalance === 'function') await w.emuerV2RefreshBalance();
    var oldPicker = find('[data-cheer-cancel]'); if (oldPicker) oldPicker.click();
    var pickerSeen = false;
    await guide({ step: '⑧ 応援してみよう', text: '<b>💐</b>を押して応援画面を開き、<b>1 EMUER 以上</b>を選んで送ってね。', find: [{ sel: '[data-cheer-amount]', enabled: true }, '[data-cheer]'], block: 'untilClick',
      /* 12/1 夜（本番で通して確認）：金額を押すとすぐ届くが、確かめるまで最大8秒、何も変わらなかった */
      busy: function () {
        if (find('[data-cheer-amount]')) { pickerSeen = Date.now(); return 'いくら応援する？<br><b>「1 EMUER」</b>を押してね。押すと、すぐに届くよ。'; }
        /* 「やめる」で閉じたときに「届けているよ」のままにならないよう、12秒たったら元の言葉にもどす */
        return pickerSeen && Date.now() - pickerSeen < 12000 ? '<b>応援を届けているよ…💐</b>' : '';
      },
      signal: (function () { var last = 0; return async function () {
        // Only this small action lookup, and at most once every 8 seconds; never poll the mission scans.
        if (Date.now() - last < 8000) return false; last = Date.now();
        return (await T.api('/progress?step=s08')).completed;
      }; })() });
    await nice('とどいた！💐 応援は、知識を書いた人への「ありがとう」のしるしだよ。');
  } });

  /* ⑨ ナレッジラボ：分野 → 知識を探す → 研究に使う → くらべる */
  CH.push({ step: 's09', run: async function () {
    /* 12/1 夜 オーナー「ちゃんと選ばせて」「ちゃんと説明したり誘導して」「被ってて先に行けない」 */
    await T.say({ step: '⑨ ナレッジラボ', text: 'つぎは<b>Knowledge Lab（ナレッジラボ）</b>。<br>ちがう人の経験を2〜3こ重ねて、共通点やちがいから、自分だけの答えを見つける研究所だよ。' });
    await T.say({ step: '⑨ ナレッジラボ', text: '研究は3つの手順だよ。<br>① 分野を選ぶ → ② 元になる知識を2つ選ぶ → ③ くらべる。<br>いっしょにやってみよう！' });
    var labDoc = function () { var f = find('#researchFields'); return f && f.ownerDocument; };
    var count = function () { var doc = labDoc(); return doc ? doc.querySelectorAll('#researchFields input:checked').length : 0; };
    for (;;) {
      await guide({ step: '⑨ ① 分野を選ぶ', text: '気になる分野を<b>2つか3つ</b>選んでね。<br>（いま <b class="ob-live">0</b> こ）', open: function () { return call('openEmuKnowledgeLab', 'research'); }, openWait: 1500,
        find: ['#researchFields'], block: true,
        signal: function () { var n = count(); var live = d.querySelector('#obCoach .ob-live'); if (live) live.textContent = n; return n >= 2 && n <= 3; } });
      await guide({ step: '⑨ ① 分野を選ぶ', text: 'いいね！<b>「関連する知識を探す」</b>を押すと、その分野の知識が出てくるよ。', find: [{ sel: '#researchFind button[type=submit]' }], block: true,
        allow: function () { return [find('#researchFields')]; },
        signal: function () { return !!find('#researchCandidates .card'); } });
      if (find('#researchCandidates [data-source]')) break;
      await T.say({ step: '⑨ ① 分野を選ぶ', text: 'その分野は、まだ知識が少ないみたい。<br>ほかの分野も選んで、もう一度探してみよう。' });
      var doc = labDoc(); if (doc) Array.prototype.forEach.call(doc.querySelectorAll('#researchFields input:checked'), function (i) { i.click(); });
    }
    var picked = function () { return docs().reduce(function (n, doc) { return n + doc.querySelectorAll('#selectedSources [data-remove-source]').length; }, 0); };
    await guide({ step: '⑨ ② 知識を選ぶ', text: '出てきたのが、みんなの知識。<b>「読む」</b>で中身を読めるよ。<br>気になったものの<b>「研究に使う」</b>を<b>2つ</b>押そう。（いま <b class="ob-live">0</b> こ）',
      find: ['#researchCandidates'], block: true, dialogAllow: /研究に使う|研究に選択済み/,
      allow: function () { return [find('#selectedSources')]; },
      signal: function () { var n = picked(); var live = d.querySelector('#obCoach .ob-live'); if (live) live.textContent = n; return n >= 2; } });
    await guide({ step: '⑨ ③ くらべる', text: '2つ選べた！<b>「選んだ知識を比較する」</b>を押そう。<br>2つの経験の、共通点とちがいが並ぶよ。', find: ['#compareSources'], block: true,
      busy: function (st) { return st.clicked; }, busyText: '<b>くらべているよ…🔍</b><br>結果が出るまで、少し待ってね。',
      signal: function () { var c = find('#comparison'); return c && !c.hidden && c.textContent.trim(); } });
    await show('⑨ 研究の結果', 'これが研究の結果！<br>共通点とちがいを見て、「自分ならどうする？」を考えるのが研究なんだ。下の問いも、ヒントにしてね。', ['#comparison'], 'わかった');
    // Keep only this tab's selected public source objects; never put their text in browser storage.
    var researchDoc = labDoc(), researchCore = researchDoc && researchDoc.defaultView.EmuLabCore;
    T.researchSelection = researchCore && researchCore.researchSelection ? researchCore.researchSelection() : null;
    await nice('いい研究！🔬 ちがう経験をくらべると、ひとりでは気づけないことが見えるんだ。');
  } });

  /* ⑩ ナレッジラボ：かけ合わせる */
  CH.push({ step: 's10', run: async function () {
    labDiscard();
    await T.say({ step: '⑩ 掛け合わせる', text: 'つぎは<b>「掛け合わせ」</b>。<br>メインの知識1つに、ほかの知識を混ぜると、新しい発見（まだ試していないアイデア）が生まれるよ。' });
    await T.say({ step: '⑩ 掛け合わせる', text: '手順は3つ。<br>① 「掛け合わせる」をオンにする → ② 知識を枠に入れる（メイン1つ＋掛け合わせ1つ）→ ③ 「混ぜる ⚗️」を押す。' });
    await guide({ step: '⑩ ① オンにする', text: '右上の<b>「掛け合わせる」</b>のスイッチを押して、オンにしよう。', open: async function () {
        call('openEmuKnowledgeLab', 'mix');
        if (T.researchSelection) await T.waitFor(function () { var toggle = find('[data-tour="mix-toggle"]'), mix = toggle && toggle.ownerDocument.defaultView.EmuLabMix; if (!mix) return false; if (T.researchSelection && mix.useResearch) mix.useResearch(T.researchSelection); return true; }, 8000);
      }, block: true,
      find: ['[data-tour="mix-toggle"]'], signal: function () { return docs().some(function (doc) { var input = doc.querySelector('#mixMode'); return input && input.checked; }); } });
    await guide({ step: '⑩ ② 枠に入れる', text: (T.researchSelection ? 'さっきくらべた知識を用意したよ。題名と中身を読んで、' : '分野を押して開き、知識の') + '<b>「＋ 枠に入れる」</b>を押そう。<br><b>メイン1つ＋掛け合わせ1つ</b>が入れば準備OK。下の空いている枠を押して選んでもいいよ。',
      find: function () { return find(['#mixPick [data-pick]:not(.is-placed)', '#mixItems [data-take]:not(.on)', '#mixFields [data-field]', '#mixSlots [data-slot].is-empty', '[data-tour="mix-toggle"]']); },
      /* 12/1 夜（本番で通して確認）：1つ入れたところで光が消え、つぎに何をするか言わなかった。2つ入るまで光らせ、ほかは押せない */
      block: true,
      allow: function () {
        var out = [];
        docs().forEach(function (doc) {
          out = out.concat([].slice.call(doc.querySelectorAll('#mixFields, #mixItems, #mixPick, #mixSlots')));
          [].slice.call(doc.querySelectorAll('button, a')).forEach(function (b) { if (/もどる/.test(b.textContent || '')) out.push(b); });
        });
        return out;
      },
      busy: function () {
        var all = docs().reduce(function (n, doc) { return n + doc.querySelectorAll('#mixSlots [data-slot]').length; }, 0);
        var empty = docs().reduce(function (n, doc) { return n + doc.querySelectorAll('#mixSlots [data-slot].is-empty').length; }, 0);
        return all && all - empty === 1 ? 'メインに入ったね！<br>つぎは、もう1つの知識の<b>「＋ 枠に入れる」</b>を押そう。掛け合わせの枠に入るよ。' : '';
      },
      signal: function () { return !!find({ sel: '#mixGo', enabled: true }) || noMixLeft(); } });
    if (noMixLeft()) {
      /* 12/1 夜「利用制限もあるからちゃんとして」：今日の分（1日3回）を使い切っているときは、混ぜずに先へ（サーバーが回数を確かめる） */
      await T.say({ step: '⑩ 掛け合わせる', text: '今日は、もう3回混ぜたみたい（掛け合わせは1日3回まで）。<br>明日になったら、また混ぜられるよ。今日は、つぎへ進もう！' });
      return;
    }
    var labBodies = function () { return docs().filter(function (doc) { return doc !== d && doc.querySelector('#mixGo, #mixStage'); }).map(function (doc) { return doc.body; }); };
    await guide({ step: '⑩ ③ 混ぜる', text: '準備できた！<b>「混ぜる ⚗️」</b>を押そう。<br>結果ができるまで、少し待ってね。', find: [{ sel: '#mixGo', enabled: true }], block: 'untilClick', keepBlock: true, allow: labBodies,
      busy: function () { return !!find('#mixStage.lab:not(.done)'); }, busyText: '<b>ぐるぐる混ぜているよ…⚗️</b><br>新しい発見ができるまで、少し待ってね。',
      /* 12/1 夜：発見が出なかった（爆発）・うまく混ざらなかったときも、ここで止めない（前は発見が出たときしか進まなかった） */
      signal: function () { return !!find('#mixStage.done'); } });
    if (find('#mixStage .lx-boom')) await nice('ボン！💥 今回は、新しい発見が出なかったみたい。<br>それも実験のうち！ 知識を入れ替えると、また試せるよ。');
    else if (find('#mixStage.done .mix-result.error')) await nice('うまく混ざらなかったみたい（混み合っているのかも）。<br>掛け合わせは、あとでまた試せるよ。つぎへ進もう！');
    /* 12/1 夜（本番で通して確認）：まん中の吹き出しが発見の文にかぶっていた。発見を光らせて、吹き出しは横に */
    else {
      var feedback = find('#mixActMsg');
      await guide({ step: '⑩ 発見を公開する', text: '混ざった！⚗️ これが<b>新しい発見</b>。<br>まだ確かめていない仮説として、内容と参照元を読んでね。<br>届けてよい内容なら、<b>「公開する」</b>を押して、みんなの新しい発見に載せよう。',
        find: ['#mixActions [data-act="public"]'], block: true,
        busy: function () { feedback = find('#mixActMsg') || feedback; var b = find('#mixActions [data-act="public"]'); return b && b.disabled ? '公開しています…<br>保存できるまで待ってね。' : feedback && feedback.classList.contains('error') ? '公開できなかったよ。<br>' + T.esc(feedback.textContent || '') + '<br>内容を残したまま、もう一度「公開する」で試せるよ。' : ''; },
        signal: function (st) { feedback = find('#mixActMsg') || feedback; return st.clicked && feedback && !feedback.classList.contains('error') && /^公開しました/.test(feedback.textContent || ''); } });
      await nice('公開できたよ！「みんなの新しい発見」で、あとから読み返せるよ。');
    }
  } });

  /* ⑪ ナレッジテキスト（12/1 夜 オーナー「ナレッジテキストのボタンからちゃんと選ばせて」「ほかは押せないように」「ちゃんと誘導・フォーカス」「役に立った押せない」） */
  CH.push({ step: 's11', run: async function () {
    labDiscard();
    var navigation = function () { return ['.mode-btns', '.kt-swipe', '#list', '#subList', '#bfxSubShelf', '#detailList'].map(function (sel) { return find(sel); }).filter(Boolean); };
    await T.say({ step: '⑪ ナレッジテキスト', text: '「知識を探す」には、もう1つ<b>Knowledge Text</b>があるよ。<br>学校では教わらない「生きる知識」を、運営がまとめた教科書なんだ。' });
    await guide({ step: '⑪ ナレッジテキスト', text: '<b>「Knowledge Textを開く →」</b>を押そう。', open: function () { return call('showEmuRequests'); }, openWait: 900,
      find: ['.emu-text-entry'], block: true });
    var shelfMode = function () { var shelf = find('.kt-swipe, .mode-btns'); return shelf && shelf.ownerDocument.defaultView.currentMode; };
    var initialShelf = shelfMode();
    await guide({ step: '⑪ 本棚を選ぶ', text: '本棚は4つ。お金・ネット・くらし・ブルーファイル。<br>上のボタン（スマホは4つの点）から、<b>気になる本棚を1つ選んでね</b>。', find: ['.mode-btns', '.kt-swipe'], allow: navigation, block: true,
      signal: function (st) { return st.clicked || (initialShelf && shelfMode() !== initialShelf) || !!find('#detailList .card, #detailList .bfx-book, #bfxSubShelf .bfx-book, #r1Helpful'); } });
    while (!find('#r1Helpful')) {
      if (find('#subList li, #bfxSubShelf .bfx-book')) {
        await guide({ step: '⑪ お話を選ぶ', text: '読みたいお話を<b>1つ選んでね</b>。', find: ['#subList', '#bfxSubShelf'], allow: navigation, block: true,
          signal: function (st) { return st.clicked || !!find('#r1Helpful') || !find('#subList li, #bfxSubShelf .bfx-book'); } });
      } else if (find('#detailList .card, #detailList .bfx-book, #detailList button, #detailList li')) {
        await guide({ step: '⑪ お話を開く', text: 'お話が見つかったよ。<b>題名を1つ押して、本文を開こう</b>。', find: ['#detailList'], allow: navigation, block: 'untilClick',
          signal: function () { return !!find('#r1Helpful') || !find('#detailList .card, #detailList .bfx-book, #detailList button, #detailList li'); } });
      } else if (find('#list .bfx-book, #list .card')) {
        await guide({ step: '⑪ 本を選ぶ', text: '読みたい本を<b>1冊選んでね</b>。本を押すと、開いて読めるよ。', find: ['#list'], allow: navigation, block: true,
          signal: function (st) { return st.clicked || !!find('#r1Helpful') || !find('#list .bfx-book, #list .card'); } });
      } else if (find('#detailList')) {
        // A published category can have no articles. Keep a real route back;
        // do not point at the now-hidden #list or invent completion.
        await guide({ step: '⑪ ほかの本を探す', text: 'この分類のお話は、まだ準備中みたい。<br><b>本棚を選び直す</b>か、<b>「← 戻る」</b>からほかの本を選んでね。',
          find: ['.mode-btns', '.kt-swipe', '#detail .back-btn'], allow: function () { return navigation().concat([find('#detail .back-btn')]); }, block: true,
          signal: function () { return !!find('#list .card, #list .bfx-book, #subList li, #bfxSubShelf .bfx-book, #r1Helpful'); } });
      } else {
        throw new Error('TEXT_NOT_READY');
      }
    }
    var helpedOk = function () { var b = find('#r1Helpful'), m = find('#r1HelpfulMsg'); return !!((b && /押しました/.test(b.textContent)) || (m && /届けました|もう押してあります/.test(m.textContent))); };
    var helpedNg = function () { var m = find('#r1HelpfulMsg'); return !!(m && /押せませんでした|ログインすると/.test(m.textContent)); };
    await guide({ step: '⑪ 読んで、役に立った', text: 'ゆっくり読んでみよう（下へ進めるよ）。<br>読み終わったら、いちばん下の<b>🫶「役に立った」</b>を押してね。', find: [{ sel: '#r1Helpful', enabled: true }, { sel: '#r1Helpful' }], block: true,
      signal: function () { return helpedOk() || helpedNg(); } });
    if (!helpedOk()) {
      /* 押しても届かなかったとき：冷蔵庫くんが同じ窓口（/api/room1/contents/:id/helpful）へ、きみの名前で届ける */
      var btn = find('#r1Helpful'), id = btn && btn.getAttribute('data-id');
      if (!id) throw new Error('TEXT_NOT_READY');
      await T.say({ step: '⑪ 役に立った', text: 'あれ、うまく届かなかったみたい。<br>ぼくが代わりに届けるね。', actions: [{ label: '届けてもらう', primary: true, onClick: async function (b) {
        b.disabled = true;
        try {
          var h = await w.emuAuthHeaders(true);
          var r = await fetch('https://emu-realtime.onrender.com/api/room1/contents/' + encodeURIComponent(id) + '/helpful', { method: 'POST', headers: h });
          var response = await r.json();
          if (!r.ok || !response || response.ok !== true) throw new Error('HELPFUL_NOT_CONFIRMED');
          return true;
        } catch (e) { b.disabled = false; b.textContent = 'もう一度ためす'; return false; }
      } }] });
    }
    await nice('ありがとう！📘 読んで役に立ったら、こうして伝えてね。書いた人の元気になるよ。');
  } });

  /* ⑫ 知識を試す（12/1 夜 オーナー「ちゃんとフォーカスとほか押せないように」「進まん」）：
     知識を試す → ギルドホール → LEARN の扉 → #001 → やってみる（旧入口の中継ボタンにも対応） */
  CH.push({ step: 's12', run: async function () {
    await T.say({ step: '⑫ 知識を試す', text: '知識は、読むだけじゃなくて<b>試してこそ</b>！<br>「知識を試す」には、同じ興味の仲間が集まる<b>ギルド</b>と、やってみる<b>クエスト</b>があるよ。' });
    await call('showEmuPractice');
    await T.waitFor(function () { return find('button.gh-door,.gh-slide,[data-tour="practice-guild"],.sp-qh-hall'); }, 6000);
    if (!find('button.gh-door,.gh-slide')) await guide({ step: '⑫ ギルドホールへ', text: '<b>ギルドホール</b>に行こう。光っているボタンを押してね。', open: function () { return call('showEmuPractice'); }, openWait: 900,
      find: [{ sel: '[data-tour="practice-guild"]' }, { sel: '.sp-qh-hall' }], block: true });
    await guide({ step: '⑫ LEARN の扉', text: 'ギルドは5つ。扉を押すと、そのギルドに入れるよ。<br>まずは学ぶギルド、<b>LEARN の扉</b>を押そう。', find: [{ sel: 'button.gh-door', text: /LEARN/ }, { sel: '.gh-slide', text: /LEARN/ }], block: true });
    /* 12/1 夜 オーナー「読み込めてないとこうなる」：クエストの一覧がまだ読み込めていない（「いま受けられるクエストはありません」）ときも止めない。
       「#001 を開く」で、読み込めたクエストから #001 を直接開く（読み込めていなければクエストの画面を開き直す） */
    var q001 = function () { var app = call('spDaoAppSafe'), qs = (app && app.state && app.state.quests) || []; return qs.filter(function (q) { return q.series === 'general' && Number(q.questNumber) === 1 && !q.parentQuestId; })[0] || null; };
    await guide({ step: '⑫ #001', text: '光っている<b>#001「Emu の知識を、やってみる」</b>を押して開こう。<br>読んだ知識を試して、その経験を知恵として残すクエストだよ。', find: [{ sel: '[data-tour="quest-list"]', text: /#001\s*Emu.*知識/ }, { text: /^#001\s*Emu.*知識/ }], block: true, autoReopen: false,
      busyActions: true, busy: function () { return !find([{ sel: '[data-tour="quest-list"]', text: /#001\s*Emu.*知識/ }, { text: /^#001\s*Emu.*知識/ }]) && 'LEARN の #001 を読み込んでいるよ。<br>一覧が出たら、光っている<b>「#001 Emuの知識を、やってみる」</b>を押そう。<br>まだ出ないときは「一覧を読み直す」を押してね。'; },
      signal: function (st) { return st.clicked || !!find('.sp-try-btn'); },
      actions: [{ label: '一覧を読み直す', onClick: function () { var app = call('spDaoAppSafe'); if (app) call('spDaoLoadQuests', app); return false; } }, { label: '#001 を開く', onClick: function () { var app = call('spDaoAppSafe'), q = q001(); try { if (q && app && typeof app.openExp === 'function') app.openExp(q.id)(); else call('openEmuPractice', 'experiments'); } catch (e) {} return false; } }] });
    /* 12/1 夜 オーナー「説明・誘導・導線・フォーカス不足」「先に進めん」：
       #001 の画面には「やってみる」ボタンが無い。下の「やってみた記録を書く」から、記録の画面（試した知識・やったこと・分かったこと）を1つずつ */
    await show('⑫ #001', 'これが <b>#001「Emu の知識を、やってみる」</b>。<br>知識を一度じっさいに試して、やったこと・分かったことを記録するクエストだよ。<br>記録すると、きみの<b>知恵</b>になるんだ。', [{ text: /#001/ }], 'わかった');
    await guide({ step: '⑫ やってみた記録', text: '下のほうの<b>「やってみた記録を書く」</b>を押そう。<br>記録を出すと、このクエストを受けたことにもなるよ。', find: ['.sp-try-btn'], block: true });
    var sheet = function () { return d.getElementById('spTrySheet'); };
    await T.waitFor(function () { return find('#stDid'); }, 8000);
    var pickLabel = find('#stPostLabel'); if (pickLabel) pickLabel.textContent = '試してみたい・やってみたい知識（必須）';
    await guide({ step: '⑫ 試してみたい知識', text: 'まず<b>試してみたい・やってみたい知識</b>を選ぼう。<br>さっき読んだ知識や、気になった知識を、題名で探して選んでね。', find: ['#stResults button', '#stSearch'], block: true, allow: function () { return [sheet()]; },
      signal: function () { return !!find('#stPicked'); } });
    await T.say({ step: '⑫ やってみよう', text: '選んだ知識から、<b>いま実際に試せることを1つ</b>やってみよう。<br>まだ試していないことは、体験として書かなくて大丈夫。試せたら、この画面で結果を残そう。', actions: [{ label: 'やってみた。記録する', primary: true }] });
    await check('⑫ やったこと', '<b>① やったこと</b>。じっさいに何をやったか、ひとことでもいいよ。<br>例：「朝5分だけ、やってみた」', '#stDid');
    await show('⑫ つまずいたこと', '<b>② つまずいたこと</b>。なければ空のままで大丈夫。', ['#stStuck'], 'つぎへ ›');
    await check('⑫ 分かったこと', '<b>③ 分かったこと</b>。やる前とやったあとで、変わったことを書こう。', '#stFound');
    await guide({ step: '⑫ 記録する', text: 'できた！<b>「記録する」</b>を押そう。', find: ['#stSubmit'], block: 'untilClick', allow: function () { return [sheet()]; },
      signal: (function () { var last = 0; return async function (st) {
        // Past reports can satisfy server progress before this submission.
        // Do not leave an unsaved form behind and cover it with chapter ⑬.
        if (!st.clicked || find('#stSubmit')) return false;
        var app = call('spDaoAppSafe'), quests = app && app.state && app.state.quests || [];
        var candidates = quests.filter(function (q) { return q.series === 'general' && Number(q.questNumber) === 1 && !q.parentQuestId; });
        var quest = candidates.find(function (q) { return q.id === app.state.expId; }) || candidates.sort(function (a, b) { return Number(String(a.status).toUpperCase() === 'CLOSED') - Number(String(b.status).toUpperCase() === 'CLOSED'); })[0];
        if (!quest || Date.now() - last < 8000) return false; last = Date.now(); T.evidence = { questId: quest.id };
        return (await T.api('/progress?step=s12&questId=' + encodeURIComponent(quest.id))).completed;
      }; })() });
    /* 12/1 夜「被ってる」「先に進めない」：記録のあとの「知恵が、ひとつ残りました」の窓に冷蔵庫くんが重なっていた。その窓の「知恵ライブラリで見る」を押してもらう */
    if (await T.waitFor(function () { var c = d.getElementById('spWisdomCelebrate'); return c && !c.hidden; }, 4000)) {
      await guide({ step: '⑫ 知恵が残った', text: '試した記録を残せたね！ きみの<b>知恵</b>がひとつ残ったよ。<br><b>「知恵ライブラリで見る」</b>を押してみよう。', find: ['#spWisdomCelebrate .spwc-primary'], block: true });
    } else {
      await nice('試した記録を残せたね！ つぎは知恵ライブラリで見てみよう。');
    }
  } });

  /* ⑬ 知恵ライブラリ */
  CH.push({ step: 's13', run: async function () {
    await guide({ step: '⑬ 知恵ライブラリ', text: 'ここが<b>知恵ライブラリ</b>。きみがやってみて「わかったこと」が、知恵として本棚に並ぶ場所だよ。<br><b>「自分の知恵だけ」</b>を押して、自分が出したものを見てみよう。', open: function () { call('showEmuWisdom'); }, openWait: 1500,
      find: [{ text: /^自分の知恵だけ$/ }], block: true, signal: function () { var b = find({ text: /^自分の知恵だけ$/ }); return b && b.getAttribute('aria-pressed') === 'true'; } });
    var ownCard = ['[data-tour="wisdom-card-container"]', '[data-tour~="wisdom-card"]'];
    await guide({ step: '⑬ 知恵を読み込む', text: 'きみの知恵カードを開くよ。', find: ownCard, block: true, autoReopen: false,
      busyActions: true, busy: function () { return !find(ownCard) && 'きみの知恵カードを読み込んでいるよ。<br>さっき残した記録が本棚に並ぶまで待ってね。<br>まだ出ないときは、読み直せるよ。'; },
      actions: [{ label: '知恵を読み直す', onClick: function () { var app = call('spDaoAppSafe'); if (app) call('spDaoLoadWisdom', app, true); return false; } }],
      signal: function () { return !!find(ownCard); } });
    await show('⑬ きみの知恵カード', 'これが、実際に残った<b>きみの知恵カード</b>だよ。<br>「元の知識」から「通した経験」をへて、きみの言葉で<b>「残った一文」</b>になっているね。<br>「詳細を見る」では、つながる記録も読み返せるよ。', ownCard, '読めたよ');
    await T.say({ step: '⑬ 引用とつながり', text: 'だれかの知恵が役に立ったら、<b>その人のカードの「引用する」</b>で、自分の学びにつなげられるよ。引用は元の人のカードにも記録される。<br>きみ自身のカードを自分で引用することはできないよ。今は仕組みを知るだけで大丈夫。' });
    await nice('ここに、きみの知恵がたまっていく。📚 たくさん育てようね。');
  } });

  function lockCityNavigation() {
    var saved = [];
    d.querySelectorAll('[data-unified-view]').forEach(function (node) { saved.push([node, node.getAttribute('aria-disabled')]); node.setAttribute('aria-disabled', 'true'); });
    d.body.classList.add('ob-city-navigation-locked');
    function stop(event) {
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      if (!event.target.closest || !event.target.closest('[data-unified-view], #emuSideNav .esn-list, #emuBottomNav')) return;
      event.preventDefault(); event.stopImmediatePropagation();
    }
    var events = ['pointerdown', 'click', 'keydown']; events.forEach(function (name) { d.addEventListener(name, stop, true); });
    return function () { events.forEach(function (name) { d.removeEventListener(name, stop, true); }); saved.forEach(function (item) { if (item[1] === null) item[0].removeAttribute('aria-disabled'); else item[0].setAttribute('aria-disabled', item[1]); }); d.body.classList.remove('ob-city-navigation-locked'); };
  }
  function closeGuideLibrary() {
    // The real "my library" panel is in the knowledge frame. Never close a composer/draft.
    docs().forEach(function (doc) {
      var panel = doc.querySelector('#panel.open');
      var library = panel && panel.querySelector('[data-tour="emu-lib-list"]');
      var close = panel && panel.querySelector('[data-panel-close]');
      if (library && close) close.click();
    });
  }
  /* ⑭ SchoolPark City（12/1 夜 オーナー「説明不足・導線不足・誘導不足・フォーカス不足」） */
  function keys(list) { return '<span class="ob-keys">' + list.map(function (k) { return '<kbd>' + k + '</kbd>'; }).join('') + '</span>'; }
  CH.push({ step: 's14', run: async function () {
    var origin = null, unlock = lockCityNavigation();
    try {
    await T.say({ step: '⑭ SchoolPark City', text: 'さいごの場所、<b>SchoolPark City</b>！<br>みんなが集まる3Dの街だよ。お店や屋台、広場があって、12月はイルミネーションも見られるんだ。' });
    await guide({ step: '⑭ 街へ入る', text: '<b>「3Dの街へ入る」</b>を押して、街に入ろう。', open: function () { call('showEmuCity'); }, openWait: 1600,
      find: [{ text: /3Dの街へ入る/ }], block: true });
    await guide({ step: '⑭ ① 歩く', text: isPhone()
      ? '<b>① 歩く</b>：<b>右下のスティック</b>を動かすと歩くよ。少し歩いてみよう！'
      : '<b>① 歩く</b>：' + keys(['W', 'A', 'S', 'D']) + 'か ' + keys(['↑', '←', '↓', '→']) + ' で歩くよ。<br>少し歩いてみよう！',
      find: isPhone() ? '.cs-stick' : null,
      signal: function () { var canvas = find('.cs-canvas[data-position]'); if (!canvas) return false; var pos; try { pos = JSON.parse(canvas.dataset.position); } catch (e) { return false; } if (!origin) { origin = pos; return false; } return Math.hypot(pos.x - origin.x, pos.z - origin.z) >= 1.5; } });
    await T.say({ step: '⑭ ② 見まわす', mode: 'guide', text: '<b>② 見まわす</b>：' + (isPhone() ? '画面を<b>指でなぞる</b>' : '画面を<b>ドラッグ</b>') + 'すると、まわりを見まわせるよ。<br>' + (isPhone() ? '' : '<b>床をクリック</b>すると、そこまで歩いてくれる。'),
      actions: [{ label: 'やってみた', primary: true }] });
    await T.say({ step: '⑭ ③ お店', mode: 'guide', text: '<b>③ お店・屋台</b>：近づくと、入るボタンが出るよ。<br>夜は縁日の屋台で遊べて、12月は広場に大きなツリーがあるんだ。',
      actions: [{ label: 'わかった', primary: true }] });
    await nice('じょうず！🏙️ つぎは、きみの部屋「マイCity」へ行ってみよう。');
    } finally { unlock(); }
  } });

  /* ⑮ マイCity（3D を出る → MY CITY → 部屋と持ち物の説明 → 置いてみる） */
  CH.push({ step: 's15', run: async function () {
    var closeBtn = '#city-explorer [data-shop="close"]';
    if (find(closeBtn)) await guide({ step: '⑮ 街を出る', text: '3Dの街から出るときは、左上の<b>「← City」</b>。押してみよう。', find: [closeBtn], block: true, signal: function (st) { return st.clicked || !find(closeBtn); } });
    await guide({ step: '⑮ MY CITY', text: 'City には<b>マイCity（きみの部屋）</b>があるよ。<br>光っている<b>「MY CITY」</b>を押そう。', open: function () { if (!find(closeBtn)) call('showEmuCity'); }, openWait: 1200,
      find: ['.city-nav [data-action="page"][data-value="my"]', '[data-shop="mycity"]', { text: /^\s*MY CITY\s*$/ }], block: true,
      signal: function (st) { return st.clicked || !!find('[data-room-instance]'); } });
    await T.waitFor(function () { return find('.sp-city-room .room-scene'); }, 8000);
    await show('⑮ 部屋', 'ここが<b>きみの部屋</b>。家具や置物を置いて、自分だけの部屋にできるよ。<br>置いた道具を選んで<b>ドラッグ</b>すると、好きな場所へ動かせる。', ['.sp-city-room .room-scene', '[data-room-instance]'], 'つぎへ ›');
    await show('⑮ 持ち物', 'こっちは<b>持ち物</b>。はじめから<b>机・椅子・冷蔵庫くんの置物</b>があるよ（無料）。<br>公式ショップで EMUER と交換すると、もっと増やせるんだ（今は買わなくて大丈夫）。', ['.sp-city-room aside.room-panel'], 'つぎへ ›');
    await show('⑮ 保存', '動かしたら<b>「配置を保存する」</b>で保存してね。<br>はじめは<b>自分だけ</b>に見える部屋だよ。', ['.sp-city-room .room-save'], 'わかった');
    await nice('自分だけの部屋を、少しずつ育てていこう。🏠');
  } });

  /* ⑯ 冷蔵庫くんに聞く（12/1 夜 オーナー「説明不足・導線不足・誘導不足・フォーカス不足」） */
  CH.push({ step: 's16', run: async function () {
    if (w.ReizoAsk && w.ReizoAsk.active()) w.ReizoAsk.leave(true);
    await T.say({ step: '⑯ 冷蔵庫くん', text: 'さいごに、ぼくのこと。<br><b>「知識を読む」の冷蔵庫くん</b>から、いつでも呼べるよ。<br><b>聞く・頼む・この画面のガイド</b>を、ひとつずつ触ってみよう。' });
    await guide({ step: '⑯ 呼んでみよう', text: '<b>「知識を読む」</b>に戻ったよ。<br>冷蔵庫くんのボタンを押して、ぼくを呼んでね。', open: function () { return call('showEmuFeed'); }, openWait: 600,
      find: ['#sideReizo', '#emuHeaderReizo'], block: true, signal: function () { return !!find('#spReizoInput'); } });
    var messages = d.querySelector('#spReizoMessages'), beforeUser = messages ? messages.querySelectorAll('.sp-reizo-msg-user').length : 0;
    var panel = function () { return d.getElementById('spReizoPanel'); };
    await T.waitFor(function () { return find('#spReizoInput'); }, 4000);
    await show('⑯ 動かす・大きさを変える', 'これが、ぼくと話す窓だよ。<br><b>上の帯をつかんでドラッグ</b>すると、好きな場所へ動かせるよ。<br><b>右下の角</b>を内側・外側へ動かすと、大きさも変えられる。スマホでは指で、パソコンではマウスで試せるよ。', ['#spReizoPanel .sp-reizo-header'], 'わかった');
    await show('⑯ 質問ボタン', 'よくある質問は、<b>ボタンを押すだけ</b>で聞けるよ。', ['#spReizoOpening', '#spReizoMessages'], 'つぎへ ›');
    await guide({ step: '⑯ 質問してみよう', text: 'じゃあ、聞いてみよう！<br>下の入力欄に質問を書いて<b>「↑」</b>で送るか、上の質問ボタンを押してね。<br>例：<b>「EMUERってなに？」</b>', find: ['#spReizoInput'], block: true, allow: function () { return [panel()]; },
      signal: function () {
        var box = d.querySelector('#spReizoMessages'); if (!box) return false;
        var users = box.querySelectorAll('.sp-reizo-msg-user'); if (users.length <= beforeUser) return false;
        var reply = users[users.length - 1].nextElementSibling;
        /* 12/1 夜「利用制限もあるからちゃんとして」：AI が混んでいる・上限のときの返事でも、聞けたことにする（止めない） */
        return reply && reply.classList.contains('sp-reizo-msg-bot') && !reply.classList.contains('sp-reizo-typing') && !!reply.textContent.trim();
      }
    });
    await show('⑯ 答え', '<b>「聞く」</b>は、使い方や気になることを相談できるよ。こんなふうに返事をするんだ。', ['#spReizoMessages .sp-reizo-msg-bot:last-child', '#spReizoMessages'], 'わかった');
    async function chooseMode(mode, text) {
      await guide({ step: '⑯ 切り替える', text: text + '<br>まず、窓の<b>左上のモード表示</b>を押そう。', find: ['#spReizoPanel .sp-reizo-mode'], block: true,
        signal: function () { return !!find('#spReizoPanel .sp-reizo-mode-menu:not([hidden])'); } });
      var launched = false, off = null;
      if (mode === 'guide' && w.ReizoTour && w.ReizoTour.subscribe) off = w.ReizoTour.subscribe(function () { if (w.ReizoTour.running()) launched = true; });
      try {
        await guide({ step: '⑯ ' + (mode === 'request' ? '頼む' : 'ガイド'), text: mode === 'request' ? 'メニューの<b>「頼む」</b>を押してみよう。' : '<b>「この画面のガイド」</b>を押してみよう。ガイドを閉じたら、冒険の続きに戻るよ。',
          find: [{ sel: '#spReizoPanel [data-mode="' + mode + '"]', enabled: true }], block: true,
          signal: function () { return mode === 'request' ? !!(w.ReizoAsk && w.ReizoAsk.active()) : launched || !!(w.ReizoTour && w.ReizoTour.running()); } });
      } finally { if (off) off(); }
    }
    await chooseMode('request', '<b>「頼む」</b>は、知識の下書きや、クエスト・ギルド・City・探究の計画づくりを手伝うよ。');
    await guide({ step: '⑯ 頼むを見てみよう', text: 'これが<b>「頼む」</b>。依頼の例を見てみよう。<br><b>Plus・Pro限定、1依頼5 EMUER</b>。見積もりを読み、本人が「承認して実行」を押してから動くよ。<br><b>今回は開いて見るだけ。新しい依頼や支払いはしないよ。</b>', find: ['#spReizoMessages .rq-row', '#spReizoMessages'], block: true, readOnly: true, signal: function () { return false; }, actions: [{ label: 'わかった', primary: true, done: true }] });
    await chooseMode('guide', '<b>「この画面のガイド」</b>は、開いている画面の見方を、押す場所を示しながら説明するよ。何ページか見てみよう。');
    T.quiet();
    await T.waitFor(function () { return T.sessionChanged() || !(w.ReizoTour && w.ReizoTour.running()); }, 0);
    if (T.sessionChanged()) throw new Error('CHAPTER_RETRY');
    if (w.ReizoAsk && w.ReizoAsk.active()) w.ReizoAsk.leave(true);
    closeGuideLibrary();
    await nice('聞く・頼む・ガイド、使い分けられたね！<br>いつでも「知識を読む」の冷蔵庫くんから呼んでね。');
    if (typeof w.spReizoClose === 'function') { try { w.spReizoClose(); } catch (e) {} }
  } });

  /* ⑰ ぜんぶ終わり → 300 EMUER ＋ ミッション帳 */
  OB.finale = async function () {
    T.point(null);
    if (typeof w.spReizoClose === 'function') { try { w.spReizoClose(); } catch (e) {} }
    /* ゲストのパスポートは、さいごに「失くさないように」つなぐ（12/1 夜 オーナー）。つながないと 300 は受け取れない */
    var L = w.EmuObLink;
    if (L && L.pending) { await Promise.race([L.pending, T.sleep(20000)]); }
    var me = null; try { me = await T.load(); } catch (e) {}
    if (!me) throw new Error('LINK_STATUS_UNAVAILABLE');
    if (!(await T.protectPassport())) { T.quiet(); return false; }
    me = await T.load();
    if (!me.linked) throw new Error('LINK_STATUS_UNCONFIRMED');
    /* 12/1 夜 オーナー「プレゼント貰えない・もらったかわからない」：受け取れたら残高といっしょに見せる。もう受け取っていたら、そう言う。
       受け取れなかったら、理由を言って、もう一度ためせるようにする（黙って止まらない） */
    var gift = me && me.onboarding && me.onboarding.gifts && me.onboarding.gifts.complete300 ? { ok: true, created: false } : null;
    for (;;) {
      if (gift && gift.ok) break;
      try { gift = await T.api('/gift', { kind: 'complete300' }); if (gift && gift.ok) break; }
      catch (e) {
        var why = e && e.body && e.body.error === 'LINK_REQUIRED' ? 'パスポートがまだつながっていないみたい。' : e && e.body && e.body.error === 'STEPS_NOT_DONE' ? 'まだ終わっていない場面があるみたい。' : '通信がうまくいかなかったみたい。';
        var relink = !!(e && e.body && e.body.error === 'LINK_REQUIRED');
        var acts = [{ label: 'もう一度ためす', primary: true }].concat(relink ? [{ label: 'つなぎ直す' }] : [], [{ label: 'あとで', cls: 'quiet' }]);
        var r = (acts[await T.say({ step: '⑰ プレゼント', text: 'あれ、プレゼントを渡せなかったよ。<br>' + why + '<br><small>次に開いたときにも、ここから受け取れるよ。</small>', actions: acts })] || {}).label;
        if (r === 'あとで') { T.quiet(); return false; }
        if (r === 'つなぎ直す') { if (!(await T.connect())) { T.quiet(); return false; } }
        else await T.freshToken();
      }
    }
    try { if (typeof w.emuerV2RefreshBalance === 'function') w.emuerV2RefreshBalance(); } catch (e) {}
    if (gift.created) await giftBox(300, 'ぜんぶ回ってくれてありがとう！<br>はじめての冒険、クリア！🎉');
    await T.say({ step: '⑰ ミッション帳', text: '<b>ミッション帳</b>には、「ログインした」「知識を届けた」など、いつもの行動の記録が並ぶよ。<br>できたものは自分で受け取れて、<b>「まとめて受け取る」</b>も使える。メニューの<b>「📜 ミッション」</b>から、いつでも開けるよ。', actions: [{ label: 'ミッション帳を見てみる', primary: true }, { label: '説明だけでOK' }] })
      .then(async function (i) { if (i === 0 && w.EmuMissions) { T.quiet(); var book = await w.EmuMissions.open(); if (book && book.closed) await book.closed; } });
    if (T.sessionChanged()) return false;
    await T.say({ step: '⑰ これからは自由に', text: 'はじめての冒険、おつかれさま！<br>これからは<b>自由に遊んでみてね</b>。読む、書く、試す、街を歩く…気になることからで大丈夫。<br>困ったときは、いつでもぼくを呼んでね！', actions: [{ label: '自由に遊んでみる', primary: true }] });
    for (;;) {
      try { var finished = await T.api('/finish', { version: 2, linkReviewVersion: 2 }); if (!finished.ok || !finished.onboarding || Number(finished.onboarding.farewellVersion || 0) < 2 || Number(finished.onboarding.linkReviewVersion || 0) < 2) throw new Error('FINISH_UNCONFIRMED'); break; }
      catch (_) { if (T.sessionChanged()) return false; await T.say({ step: '⑰ 続きは保存されています', text: '最後の確認を保存できなかったよ。<br>プレゼントは受取済みのままだから、もう一度確認してみよう。', actions: [{ label: '保存をもう一度確認する', primary: true }] }); }
    }
    T.quiet();
    if (T.announceDecember) T.announceDecember();
    return true;
  };
})();
