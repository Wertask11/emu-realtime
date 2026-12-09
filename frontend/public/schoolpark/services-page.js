/* SchoolPark の事業とサービス（/schoolpark/services.html）。
   Emu の小部屋（spRoomFrame）の中で開く。入口のボタンは、親（Emu）の今ある画面を開く。
   新しい記録は作らない。ログイン・会員・EMUER の判断は、開いた先の画面がこれまでどおり行う。 */
(function () {
  'use strict';
  const S = window.SpServices2027;
  if (!S) return;
  const P = (function () {
    try { return (window.parent && window.parent !== window && window.parent.document) ? window.parent : null; } catch (e) { return null; }
  })();

  function toast(text) {
    let el = document.getElementById('spsToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'spsToast'; el.className = 'toast'; el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = text; el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.hidden = true; }, 3200);
  }
  /* 小部屋を閉じてから、親の画面を開く */
  function leave(run) {
    if (!P) { toast('Emu の中で開くと、この画面へ移れます。'); return; }
    try { if (typeof P.closeSpRoom === 'function') P.closeSpRoom({ room: true }); } catch (e) {}
    setTimeout(function () {
      try { run(P); } catch (e) { P.alert && P.alert('画面を開けませんでした。もう一度お試しください。'); }
    }, 0);
  }

  const ENTRY = {
    knowledgeLab: { label: 'Knowledge Lab', run: function () { leave(function (p) { p.openEmuKnowledgeLab(); }); } },
    knowledgeText: { label: 'Knowledge Text', run: function () {
      if (!P || typeof P.openSpRoom !== 'function') return toast('Emu の中で開くと、この画面へ移れます。');
      P.openSpRoom('/admin/room1/index.html', 'Knowledge Text');
    } },
    questBoard: { label: 'クエストボード', run: function () { leave(function (p) { p.EmuNavigation.existing('experiments'); }); } },
    guildHall: { label: 'ギルドホール', run: function () { leave(function (p) { p.EmuNavigation.existing('logs'); }); } },
    city: { label: 'City', run: function () { leave(function (p) { p.showEmuCity(); }); } },
    calendar: { label: 'カレンダー', run: function () { leave(function (p) { p.spCalendarOpen(); }); } },
    passport: { label: 'Passport', run: function () { leave(function (p) { p.openSpPassport(); }); } },
    wallet: { label: 'EMUER', run: function () {
      leave(function (p) { const b = p.document.getElementById('myWalletButton'); if (b) b.click(); else p.showEmuValueProfile(); });
    } },
    reizoAsk: { label: '冷蔵庫くんに聞く', run: function () {
      leave(function (p) { if (p.ReizoMode && p.ReizoMode.open) p.ReizoMode.open('services'); else p.spReizoOpen(); });
    } },
    reizoRequest: { label: '冷蔵庫くんに頼む', run: function () { leave(function (p) { p.openReizoRequest('services'); }); } },
    district: { label: '中央地区を3Dで歩く', run: function () {
      if (!P || typeof P.openSpDistrict !== 'function') return toast('Emu の中で開くと、この画面へ移れます。');
      P.openSpDistrict();
    } }
  };

  /* そのギルドを開く。新3ギルドの表示でないとき（旧5ギルドのまま）は、ギルドホールを開く */
  function openGuild(guildId) {
    leave(function (p) {
      Promise.resolve(p.EmuNavigation.existing('logs')).then(function (ok) {
        if (!ok) return;
        let three = false;
        try { three = !!(p.SpGuildStore && p.SpGuildStore.isThree()); } catch (e) {}
        if (!three || typeof p.spGuildOpen !== 'function') return;
        let app = null;
        try { app = p.document.getElementById('spDaoFrame').contentWindow.app; } catch (e) {}
        if (app) p.spGuildOpen(guildId, app);
      });
    });
  }

  function el(tag, attrs, kids) {
    const n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'style') n.setAttribute('style', attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  function card(s, color, extra) {
    const st = S.stateOf(s.state);
    const c = el('article', { class: 'card' + (extra ? ' extra' : ''), 'data-state': s.state, 'data-service': s.id, style: '--c:' + color });
    c.appendChild(el('div', { class: 'card-top' }, [
      el('h3', { text: s.name }),
      el('span', { class: 'badge ' + st.tone, text: st.label })
    ]));
    if (s.copy) c.appendChild(el('p', { class: 'copy', text: s.copy }));
    c.appendChild(el('p', { class: 'role', text: s.role }));
    if (s.id === 'method') {
      c.appendChild(el('ol', { class: 'steps', 'aria-label': 'SchoolPark Method の9段階（順序は強制しない）' },
        S.METHOD.map(function (m) { return el('li', {}, [document.createTextNode(m.en), el('i', { text: m.ja })]); })));
    }
    if (s.id === 'wil') {
      c.appendChild(el('ol', { class: 'steps', 'aria-label': 'WIL の7段階（柔軟に使う）' },
        S.WIL_STAGES.map(function (x) { return el('li', { text: x }); })));
    }
    if (s.id === 'reizo') {
      c.appendChild(el('ul', { class: 'steps', 'aria-label': '専門AI（10種・段階提供）' },
        S.AI_AGENTS.map(function (a) { return el('li', {}, [document.createTextNode(a.name.replace(' Agent', '')), el('i', { text: a.ja })]); })));
    }
    if (s.id === 'passport') {
      c.appendChild(el('ul', { class: 'steps', 'aria-label': 'Passport の10分類' },
        S.PASSPORT_10.map(function (x) { return el('li', {}, [document.createTextNode(x.en), el('i', { text: S.stateOf(x.state).label })]); })));
    }
    if (s.note) c.appendChild(el('p', { class: 'note', text: s.note }));
    const keys = (s.entries || []).filter(function (k) { return ENTRY[k]; });
    if (keys.length) {
      const box = el('div', { class: 'entries' });
      keys.forEach(function (k) {
        const b = el('button', { type: 'button', class: 'go', 'data-entry': k, text: ENTRY[k].label + ' →' });
        b.addEventListener('click', function () {
          try { if (P && P.EmuAnalytics) P.EmuAnalytics.track('sp2027_service_entry', { service: s.id, entry: k }); } catch (e) {}
          ENTRY[k].run();
        });
        box.appendChild(b);
      });
      c.appendChild(box);
    }
    return c;
  }

  const COLORS = { school: 'var(--school)', park: 'var(--park)', society: 'var(--society)', brands: '#8a2d4f' };
  const body = document.getElementById('spsBody');
  const bar = document.getElementById('spsBar');

  S.BUSINESSES.forEach(function (b) {
    const color = COLORS[b.id];
    const sec = el('section', { class: 'biz', id: 'biz-' + b.id, style: '--c:' + color, 'aria-labelledby': 'h-' + b.id });
    const head = el('header', { class: 'biz-head' }, [
      el('h2', { class: 'biz-name', id: 'h-' + b.id }, [el('b', { text: b.name }), el('span', { text: b.ja + '・' + b.services.length + 'サービス' })]),
      el('p', { class: 'biz-copy', text: b.copy }),
      el('p', { class: 'biz-about', text: b.about })
    ]);
    const gl = el('button', { type: 'button', class: 'guild-link', text: b.name + ' Guild を開く' });
    gl.addEventListener('click', function () { openGuild(b.guild); });
    head.appendChild(gl);
    sec.appendChild(head);
    const grid = el('div', { class: 'grid' });
    b.services.forEach(function (s) { grid.appendChild(card(s, color, false)); });
    (b.extras || []).forEach(function (s) { grid.appendChild(card(s, color, true)); });
    sec.appendChild(grid);
    sec.appendChild(el('p', { class: 'empty', text: 'いま Emu で使えるサービスはありません（準備中）。' }));
    body.appendChild(sec);
    const chip = el('button', { type: 'button', class: 'chip', 'data-biz': b.id, style: '--c:' + color, text: b.name });
    chip.addEventListener('click', function () { sec.scrollIntoView({ block: 'start' }); });
    bar.appendChild(chip);
  });

  const brands = el('section', { class: 'biz', id: 'biz-brands', style: '--c:' + COLORS.brands, 'aria-labelledby': 'h-brands' });
  brands.appendChild(el('header', { class: 'biz-head' }, [
    el('h2', { class: 'biz-name', id: 'h-brands' }, [el('b', { text: 'BRANDS' }), el('span', { text: '独立ブランド' })]),
    el('p', { class: 'biz-about', text: 'SchoolPark から生まれた、独立して運営するブランドです。' })
  ]));
  const bgrid = el('div', { class: 'grid' });
  S.BRANDS.forEach(function (s) { bgrid.appendChild(card(s, COLORS.brands, false)); });
  brands.appendChild(bgrid);
  body.appendChild(brands);
  const bchip = el('button', { type: 'button', class: 'chip', 'data-biz': 'brands', style: '--c:' + COLORS.brands, text: '独立ブランド' });
  bchip.addEventListener('click', function () { brands.scrollIntoView({ block: 'start' }); });
  bar.appendChild(bchip);

  /* 「Emu で使えるものだけ」 */
  const only = el('button', { type: 'button', class: 'chip only', 'aria-pressed': 'false', text: 'Emu で使えるものだけ' });
  only.addEventListener('click', function () {
    const on = only.getAttribute('aria-pressed') !== 'true';
    only.setAttribute('aria-pressed', on ? 'true' : 'false');
    document.querySelectorAll('.biz').forEach(function (sec) {
      sec.classList.toggle('filtered', on);
      const visible = Array.prototype.some.call(sec.querySelectorAll('.card'), function (c) { return getComputedStyle(c).display !== 'none'; });
      const empty = sec.querySelector('.empty');
      if (empty) empty.style.display = (on && !visible) ? 'block' : 'none';
    });
  });
  bar.appendChild(only);

  const list = document.getElementById('spsLegendList');
  ['available', 'partial', 'preparing', 'research', 'independent'].forEach(function (k) {
    const st = S.STATE[k];
    const text = { available: 'Emu の中で、いま使えます。', partial: '一部を Emu で使えます。現実の活動や本格的な提供は準備中です。',
      preparing: '条件が整ってから提供します。', research: '2027年は研究のみで、提供はしません。',
      independent: 'SchoolPark から独立したブランドです。' }[k];
    list.appendChild(el('li', {}, [el('span', { class: 'badge ' + st.tone, text: st.label }), document.createTextNode('　' + text)]));
  });

  /* 開いた先の指定（?biz=park など） */
  try {
    const want = new URLSearchParams(location.search).get('biz');
    if (want && document.getElementById('biz-' + want)) setTimeout(function () { document.getElementById('biz-' + want).scrollIntoView({ block: 'start' }); }, 50);
  } catch (e) {}
})();
