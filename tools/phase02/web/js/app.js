/* ルーター（bare=画面だけ）とビューア（画面カタログ・端末サイズ切替・導線モード） */
(function (SP) {
  SP.reviewMode = true;
  const qs = new URLSearchParams(location.search);
  const BARE = qs.has('bare');
  const parse = () => {
    const m = location.hash.replace(/^#\/?/, '').split('/');
    const id = SP.screens[m[0]] ? m[0] : '01';
    const s = SP.screens[id];
    const st = s.states.some(x => x.k === m[1]) ? m[1] : s.states[0].k;
    return { id, st };
  };
  const goto = (target) => {
    if (!target) return;
    const [id, st] = target.split('/');
    location.hash = '#/' + id + (st ? '/' + st : '');
  };
  SP.goto = goto;

  /* ---------------- 画面だけ（bare） ---------------- */
  function renderBare() {
    const { id, st } = parse();
    const s = SP.screens[id];
    document.title = `${id} ${s.title}｜新SchoolPark 第二工程 プロトタイプ`;
    const root = document.getElementById('app');
    root.innerHTML = s.render(st);
    root.setAttribute('data-id', id);
    // 状態の読み上げ・フォーカス
    const h = root.querySelector('.panel .h2, .panel .ttl, main h1, .modal h2, h1, .h2');
    if (h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) {} }
    const live = document.getElementById('live');
    if (live) live.textContent = `${id} ${s.title}：${(s.states.find(x => x.k === st) || {}).l || ''}`;
    if (window.parent !== window) window.parent.postMessage({ type: 'sp-nav', id, st }, location.origin);
  }

  function bindBare() {
    document.addEventListener('click', (e) => {
      const g = e.target.closest('[data-go]');
      if (g && g.dataset.item != null) SP.sel = +g.dataset.item;
      if (g && g.tagName === 'A' && g.target === '_blank') { setTimeout(() => goto(g.getAttribute('data-go')), 0); return; }
      if (g && (g.dataset.goTut || g.getAttribute('data-go')) && !g.disabled) { e.preventDefault(); goto(g.dataset.goTut || g.getAttribute('data-go')); }
    });
    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('[data-enables]')) { const b = document.getElementById(t.dataset.enables); if (b) b.disabled = !t.checked; }
      if (t.matches('[data-toggle-class]')) document.documentElement.classList.toggle(t.dataset.toggleClass, t.checked);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const { id } = parse();
        if (['15', '16', '17', '18', '19', '20', '21', '22', '23', '24'].includes(id)) goto('14');
        else if (document.querySelector('.modal-wrap') && id === '05') history.back();
      }
    });
    window.addEventListener('message', (e) => { if (e.source !== window.parent || e.origin !== location.origin) return; if (e.data && e.data.type === 'sp-go') goto(e.data.target); if (e.data && e.data.type === 'sp-class') { document.documentElement.classList.toggle(e.data.cls, e.data.on); } });
    window.addEventListener('hashchange', renderBare);
    if (qs.get('reduce') === '1') document.documentElement.classList.add('reduce-motion');
    if (qs.get('big') === '1') document.documentElement.classList.add('big-text');
    renderBare();
  }

  /* ---------------- ビューア ---------------- */
  const DEVICES = [
    ['pc1280', 'PC 1280×720', 1280, 720], ['pc1366', 'PC 1366×768', 1366, 768], ['pc1920', 'PC 1920×1080', 1920, 1080],
    ['sp360', 'スマホ 360×800', 360, 800], ['sp390', 'スマホ 390×844', 390, 844], ['sp412', 'スマホ 412×860', 412, 860], ['spl', 'スマホ横 844×390', 844, 390]
  ];
  const FLOWS = {
    new: ['新規利用者', ['01/night', '01/book', '02', '03', '04/p1', '05/p1', '05/returned', '07/paid', '08/linkpurchase', '09/found', '09/link', '21/sign', '11/checking', '11/holder', '31/hold', '31/intro', '31/privacy', '31/requirements', '31/start', '31/external', '31/checking', '31/verified', '12', '28/1', '28/10', '14', '15']],
    holder: ['既存の公式パス保有者', ['01/night', '08', '09/found', '11/checking', '11/holder', '31/existing', '31/intro', '31/checking', '31/verified', '12', '14', '15', '19', '22', '23', '24/success']],
    non: ['公式パス非保有者', ['01/night', '02', '08', '11/nonholder', '13', '25', '26/target', '26/balance', '26/s-accepted', '30']],
    kyc: ['本人確認（失敗・再申請・障害）', ['11/holder', '31/hold', '31/start', '31/external', '31/outage', '31/checking', '31/failed', '31/reapply', '31/verified', '15/kyc']],
    pay: ['City内の Passport→Wallet→Pay', ['14', '15', '16', '17', '18', '19', '20/emuer', '21', '22', '23', '23/sign', '24/processing', '24/success', '14']]
  };
  function viewer() {
    document.body.classList.add('viewer');
    const groups = {};
    SP.order.forEach(id => { const s = SP.screens[id]; (groups[s.group] = groups[s.group] || []).push(s); });
    const total = SP.order.reduce((n, id) => n + SP.screens[id].states.length, 0);
    document.getElementById('app').innerHTML = `
      <div class="vw">
        <aside class="vw-side" aria-label="画面カタログ">
          <div class="vw-brand"><b>新SchoolPark 第二工程</b><span>UI/UX プロトタイプ・31画面群／${total}状態</span></div>
          <nav>${Object.entries(groups).map(([g, list]) => `<p class="vw-g">${g}</p><ul>${list.map(s => `<li><button data-vid="${s.id}"><span class="vw-id">${s.id}</span>${s.title}<span class="vw-n">${s.states.length}</span></button></li>`).join('')}</ul>`).join('')}</nav>
        </aside>
        <section class="vw-main">
          <div class="vw-tool">
            <label>端末 <select id="vwDev">${DEVICES.map(d => `<option value="${d[0]}">${d[1]}</option>`).join('')}</select></label>
            <label>導線 <select id="vwFlow"><option value="">（自由に見る）</option>${Object.entries(FLOWS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
            <span id="vwFlowNav" hidden><button id="vwPrev">← 前</button><span id="vwFlowPos"></span><button id="vwNext">次 →</button></span>
            <label><input type="checkbox" id="vwBig"> 文字拡大</label><label><input type="checkbox" id="vwRm"> 動きを減らす</label>
            <a id="vwOpen" target="_blank" rel="noopener">この画面だけ開く ↗</a>
          </div>
          <div class="vw-states" id="vwStates" role="toolbar" aria-label="状態"></div>
          <div class="vw-stage" id="vwStage"><div class="vw-frame" id="vwFrameBox"><iframe id="vwFrame" title="画面プレビュー" src="review.html?bare=1${location.hash || '#/01/night'}"></iframe></div></div>
          <p class="vw-foot">表示はすべて見本です。実際のログイン・署名・決済・NFTの移転・本番データの書き込みは行いません。仕様は 02_SCREEN_CATALOG.md・12_CODEX_IMPLEMENTATION_HANDOFF.md。</p>
        </section>
      </div>`;
    const frame = document.getElementById('vwFrame');
    let cur = { id: '01', st: 'night' };
    const fit = () => {
      const d = DEVICES.find(x => x[0] === document.getElementById('vwDev').value);
      const stage = document.getElementById('vwStage');
      const sc = Math.min(1, (stage.clientWidth - 24) / d[2], (stage.clientHeight - 24) / d[3]);
      const box = document.getElementById('vwFrameBox');
      frame.style.width = d[2] + 'px'; frame.style.height = d[3] + 'px';
      frame.style.transform = `scale(${sc})`;
      box.style.width = d[2] * sc + 'px'; box.style.height = d[3] * sc + 'px';
    };
    const send = (target) => frame.contentWindow.postMessage({ type: 'sp-go', target }, location.origin);
    const sync = () => {
      document.querySelectorAll('[data-vid]').forEach(b => b.setAttribute('aria-current', b.dataset.vid === cur.id ? 'true' : 'false'));
      const s = SP.screens[cur.id];
      document.getElementById('vwStates').innerHTML = `<b>${s.id} ${s.title}</b>` + s.states.map(x => `<button data-vst="${x.k}" aria-pressed="${x.k === cur.st}">${x.l}</button>`).join('');
      document.getElementById('vwOpen').href = `review.html?bare=1#/${cur.id}/${cur.st}`;
      history.replaceState(null, '', `#/${cur.id}/${cur.st}`);
      const f = document.getElementById('vwFlow').value;
      if (f) { const list = FLOWS[f][1]; const i = list.findIndex(t => { const [a, b] = t.split('/'); return a === cur.id && (!b || b === cur.st); }); document.getElementById('vwFlowPos').textContent = i >= 0 ? `${i + 1} / ${list.length}` : `— / ${list.length}`; }
    };
    window.addEventListener('message', (e) => { if (e.source === frame.contentWindow && e.origin === location.origin && SP.order.includes(e.data?.id) && e.data.type === 'sp-nav') { cur = { id: e.data.id, st: e.data.st }; sync(); } });
    document.addEventListener('click', (e) => {
      const v = e.target.closest('[data-vid]'); if (v) send(v.dataset.vid);
      const st = e.target.closest('[data-vst]'); if (st) send(cur.id + '/' + st.dataset.vst);
    });
    document.getElementById('vwDev').addEventListener('change', fit);
    window.addEventListener('resize', fit);
    document.getElementById('vwBig').addEventListener('change', (e) => frame.contentWindow.postMessage({ type: 'sp-class', cls: 'big-text', on: e.target.checked }, location.origin));
    document.getElementById('vwRm').addEventListener('change', (e) => frame.contentWindow.postMessage({ type: 'sp-class', cls: 'reduce-motion', on: e.target.checked }, location.origin));
    const flowStep = (d) => { const f = document.getElementById('vwFlow').value; if (!f) return; const list = FLOWS[f][1]; let i = list.findIndex(t => { const [a, b] = t.split('/'); return a === cur.id && (!b || b === cur.st); }); i = Math.max(0, Math.min(list.length - 1, i + d)); send(list[i]); };
    document.getElementById('vwFlow').addEventListener('change', (e) => { const f = e.target.value; document.getElementById('vwFlowNav').hidden = !f; if (f) send(FLOWS[f][1][0]); sync(); });
    document.getElementById('vwPrev').addEventListener('click', () => flowStep(-1));
    document.getElementById('vwNext').addEventListener('click', () => flowStep(1));
    if (window.innerWidth < 900) document.getElementById('vwDev').value = 'sp390';
    fit();
  }

  document.addEventListener('DOMContentLoaded', () => { if (BARE) bindBare(); else viewer(); });
})(window.SP);
