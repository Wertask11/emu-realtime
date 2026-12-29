/* 規約の本文を、City の規約画面の中に出す（2026-12-25 創業者「規約画面のみ表示すれば良い。わざわざ Emu のページを開く必要はない」）。
   文章は今の公開版（terms.html・privacy.html・tokushoho.html）の 1 か所だけ。ここには写さない。
   読み込んだ文書からは、文章の形だけを取り出す（スクリプト・飾りの指定・埋め込みは入れない）。 */
window.SPLegal = (function () {
  'use strict';
  var DOCS = [['terms', '利用規約'], ['privacy', 'プライバシーポリシー'], ['tokushoho', '特定商取引法に基づく表記']];
  var KEEP = { H1: 1, H2: 1, H3: 1, H4: 1, P: 1, UL: 1, OL: 1, LI: 1, TABLE: 1, CAPTION: 1, THEAD: 1, TBODY: 1, TR: 1, TH: 1, TD: 1, STRONG: 1, B: 1, EM: 1, SPAN: 1, BR: 1, HR: 1, DIV: 1, SECTION: 1, A: 1, SMALL: 1, DL: 1, DT: 1, DD: 1 };
  var KEY = 'emu.analytics.consent.v1', kept = {};   // 今の Emu の「匿名の計測」の設定と同じ記録
  var base = function () { return /^\/(entry\/|city$)/.test(location.pathname) && !/city\.html/.test(location.pathname) ? '/entry/legal/' : 'legal/'; };
  function copy(from, to, name) {
    from.childNodes.forEach(function (n) {
      if (n.nodeType === 3) { to.appendChild(document.createTextNode(n.nodeValue)); return; } if (n.nodeType !== 1) return;
      if (n.matches('button[data-analytics-consent]')) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.dataset.legalConsent = n.dataset.analyticsConsent; b.textContent = n.textContent; to.appendChild(b); return; }
      if (!KEEP[n.tagName]) { if (!/^(SCRIPT|STYLE|LINK|IFRAME|BUTTON|FORM|IMG|SVG|TEMPLATE|NOSCRIPT)$/i.test(n.tagName)) copy(n, to, name); return; }
      var tag = n.tagName.toLowerCase(), e;
      if (tag === 'a') {
        var h = n.getAttribute('href') || '', d = /^\/?(terms|privacy|tokushoho)\.html$/.exec(h);
        if (d) { e = document.createElement('button'); e.type = 'button'; e.className = 'lg-link'; e.dataset.legal = d[1]; } else if (/^mailto:[^"<>\s]+$/.test(h)) { e = document.createElement('a'); e.href = h; } else e = document.createElement('span');
      } else e = document.createElement(tag === 'h1' ? 'h2' : tag === 'h2' ? 'h3' : tag === 'h3' ? 'h4' : tag);
      if (/^T[HD]$/.test(n.tagName)) ['colspan', 'rowspan'].forEach(function (k) { var v = n.getAttribute(k); if (/^\d{1,2}$/.test(v || '')) e.setAttribute(k, v); });
      if (n.id === 'analyticsConsentStatus') { e.dataset.legalState = ''; }
      copy(n, e, name);
      if (tag === 'table') { var w = document.createElement('div'); w.className = 'lg-table'; w.appendChild(e); e = w; }
      to.appendChild(e);
    });
  }
  function state(box) { var p = box.querySelector('[data-legal-state]'); if (!p) return; var v = ''; try { v = localStorage.getItem(KEY) || ''; } catch (e) { } p.textContent = v === 'no' || v === 'denied' ? 'いまの設定: 計測を停止しています。' : 'いまの設定: 匿名の計測を行います。SchoolParkCity の画面では計測していません。'; }
  async function read(name) {
    if (kept[name]) return kept[name]; if (!DOCS.some(function (d) { return d[0] === name; })) throw Error('NO_DOC');
    var r = await fetch(base() + name + '.html', { cache: 'no-cache' }); if (!r.ok) throw Error('LEGAL_' + r.status);
    var doc = new DOMParser().parseFromString(await r.text(), 'text/html'), box = document.createElement('div'); copy(doc.body, box, name);
    if (!box.querySelector('h2') || box.textContent.length < 500) throw Error('LEGAL_EMPTY'); return (kept[name] = box);
  }
  /* box の中に本文を出す。失敗したら、理由ともう一度のボタン */
  async function show(box, name) {
    box.innerHTML = '<p role="status">読み込んでいます…</p>';
    try { var d = (await read(name)).cloneNode(true); d.className = 'lg-doc'; d.lang = 'ja'; box.replaceChildren(d); state(box); box.scrollTop = 0; }
    catch (e) { box.innerHTML = '<p role="alert">規約を読み込めませんでした。通信を確かめて、もう一度お試しください。</p><button type="button" class="btn sm" data-legal="' + name + '">もう一度読み込む</button>'; }
  }
  document.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('[data-legal-consent]'); if (!c) return;
    try { localStorage.setItem(KEY, CONSENT[c.dataset.legalConsent]); } catch (x) { } state(c.closest('.lg-doc'));
  });
  var CONSENT = { yes: 'yes', no: 'no' };
  return { DOCS: DOCS, show: show };
})();
