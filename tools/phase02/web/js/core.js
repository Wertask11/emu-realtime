/* 新SchoolPark 第二工程 プロトタイプ — 共通の部品
   ※ 表示するデータはすべて見本（サンプル）。実API・実決済・実署名・本番書込みは一切行わない。 */
window.SP = window.SP || {};
(function (SP) {
  const A = 'assets/ehon/';
  SP.A = A;
  SP.screens = {};          // id -> {id, title, group, states:[{k,l}], render(st)}
  SP.order = [];
  SP.def = function (id, title, group, states, render) {
    SP.screens[id] = { id, title, group, states, render };
    SP.order.push(id);
  };

  /* ---------- 見本データ（サンプル） ---------- */
  SP.data = {
    user: { name: '見本 はなこ', id: 'SP-SAMP-LE00-0000-0001', joined: '2026年8月8日', via: 'Google', plan: '既存契約：表示は現行の契約記録に従う（見本）' },
    addr: { ext: '0x12ab…9f3c', ext2: '0x7c40…a1d2', ches: '0xc4e5…0b77' },
    passes: SP.PASS_SOURCES.passes
  };
  /* 販売元の公式画像（URL直接参照）。読み込めない時は枠の文が見える */
  SP.nftImg = (url, alt) => url ? `<img class="nft-img" src="${url}" alt="${alt}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
  SP.checked = () => `${SP.PASS_SOURCES.checkedAt} 確認`;
  SP.yen = (n) => n == null ? '' : n.toLocaleString('ja-JP');

  /* ---------- 小さな部品 ---------- */
  SP.chip = (k, t, cls = '') => `<span class="chip ${k} ${cls}">${t}</span>`;
  SP.status = (k, title, text = '', extra = '') => {
    const ico = { ok: '✓', warn: '!', err: '×', info: 'i', unk: '?', wait: '…', off: '—' }[k] || 'i';
    return `<div class="status ${k}" role="status"><span class="ico" aria-hidden="true">${ico}</span><div><b>${title}</b>${text ? `<p>${text}</p>` : ''}${extra}</div></div>`;
  };
  SP.callout = (k, html, img) => `<div class="callout ${k}">${img ? `<img class="cico" src="${A}${img}" alt="">` : ''}<div>${html}</div></div>`;
  SP.keyNote = () => SP.callout('key', '<b>運営が秘密鍵やシードフレーズを求めることはありません。</b>画面・メール・DMで聞かれても、絶対に入力・送信しないでください。', 'pop-net-key.webp');
  SP.reizo = (img, text, cls = '') => `<div class="reizo ${cls}"><img src="${A}${img}" alt="" width="88" height="88"><div class="bubble">${text}</div></div>`;
  SP.btn = (label, go, cls = '', extra = '') => `<button type="button" class="btn ${cls}" ${go ? `data-go="${go}"` : ''} ${extra}>${label}</button>`;
  SP.link = (label, go) => `<button type="button" class="linkbtn" data-go="${go}">${label}</button>`;
  SP.sample = (t = '見本データ') => `<span class="stamp">${t}</span>`;
  SP.rows = (pairs, cls = '') => `<dl class="rows ${cls}">${pairs.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
  SP.steps = (labels, now) => `<ol class="steps" aria-label="手順">${labels.map((l, i) => `<li class="${i < now ? 'done' : i === now ? 'now' : ''}" ${i === now ? 'aria-current="step"' : ''}><span>${l}</span></li>`).join('')}</ol>`;
  SP.timeline = (items) => `<ol class="timeline">${items.map(([s, t, d]) => `<li class="${s}"><span class="dot" aria-hidden="true">${s === 'done' ? '✓' : s === 'bad' ? '!' : s === 'now' ? '●' : ''}</span><div><b>${t}</b>${d ? `<p>${d}</p>` : ''}</div></li>`).join('')}</ol>`;
  SP.ribbon = (dark) => `<div class="sample-ribbon ${dark ? 'on-dark' : ''}" aria-hidden="true">プロトタイプ・見本データ</div>`;

  SP.topbar = (o = {}) => `<header class="topbar">
      ${o.back ? `<button type="button" class="back" data-go="${o.back}" aria-label="戻る">← <span>${o.backLabel || '戻る'}</span></button>` : ''}
      <button type="button" class="brand" data-go="02" aria-label="SchoolPark 紹介へ"><img class="mark" src="assets/brand/schoolpark-logo.jpg" alt="" width="34" height="34"><span>SchoolPark</span></button>
      <span class="sp"></span>
      ${o.right || `<button type="button" class="help" data-go="30/contact">問い合わせ</button>`}
    </header>`;
  SP.page = (inner, o = {}) => `<div class="scr" data-screen-root>${SP.topbar(o)}<main class="page ${o.w || ''}" id="main">${inner}</main>${SP.ribbon()}</div>`;
  SP.stars = () => `<div class="stars" aria-hidden="true"></div>`;

  /* ---------- City + HUD + 共通タブ + パネル ---------- */
  const DOCK = [
    { k: 'passport', l: 'Passport', img: 'pop-blue-map.webp', go: '15' },
    { k: 'wallet', l: 'Wallet', img: 'pop-money-wallet.webp', go: '19' },
    { k: 'pay', l: 'Pay', img: 'pop-money-coin.webp', go: '22' }
  ];
  SP.DOCK = DOCK;
  SP.city = (o = {}) => {
    const open = o.panel || '';
    const dock = `<nav class="dock" aria-label="Passport・Wallet・Pay">${DOCK.map(d => `
        <button type="button" class="dock-btn" data-dock="${d.k}" data-go="${open === d.k ? '14' : d.go}" aria-expanded="${open === d.k}" aria-controls="sp-panel" ${open === d.k ? 'aria-label="' + d.l + 'を閉じる"' : ''}>
          <span class="x" aria-hidden="true">×</span><img src="${A}${d.img}" alt="">${d.l}</button>`).join('')}</nav>`;
    const sheetTabs = `<nav class="sheet-tabs" aria-label="Passport・Wallet・Pay">${DOCK.map(d => `
        <button type="button" data-go="${open === d.k ? '14' : d.go}" ${open === d.k ? 'aria-current="page"' : ''}><img src="${A}${d.img}" alt="">${d.l}<span class="hint">${open === d.k ? 'もう一度押すと閉じる' : '切り替える'}</span></button>`).join('')}</nav>`;
    const panel = open ? `<aside class="panel" id="sp-panel" role="dialog" aria-modal="false" aria-labelledby="sp-panel-ttl">
        ${o.head || ''}
        ${o.subtabs || ''}
        <div class="panel-body">${o.body || ''}</div>
        ${o.foot ? `<div class="panel-foot">${o.foot}</div>` : ''}
        ${sheetTabs}
      </aside>` : '';
    return `<div class="city ${open ? 'has-panel paused' : ''}" data-screen-root>
      <div class="hud-top">
        <span class="hud-place"><img src="${A}reizo-wave.webp" alt=""><span>中央広場</span></span>
        <button type="button" class="hud-menu" aria-label="Cityメニュー（既存・第一工程）" data-go="14/menu">⋯</button>
      </div>
      ${o.overlay || ''}
      ${dock}
      ${panel}
      ${open ? `<div class="paused-note" aria-live="polite">⏸ パネル表示中は移動・視点操作を止めています</div>` : ''}
      <div class="city-label">City描画領域（参照画像・第一工程の最新ビルドに置換）</div>
      ${SP.ribbon()}
    </div>`;
  };
  SP.panelHead = (title, sub, navy) => `<div class="panel-head ${navy ? 'navy' : ''}"><div><p class="ttl" id="sp-panel-ttl">${title}</p>${sub ? `<p class="sub">${sub}</p>` : ''}</div></div>`;
})(window.SP);
