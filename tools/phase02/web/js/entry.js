// Independent Web entry. Design fixtures remain in review.html.
(() => {
  const root = document.getElementById('app');
  const publicStates = {
    '01': ['night','morning','day','reduced','book'], '02': ['default','notice'],
    '03': ['default','error'], '04': ['p1','p2','p3','p3x'], '05': ['p1','p2','p3','returned','cancel'], '06': ['off'],
    '08': ['default','more'], '27': ['off'], '29': ['a11y','preparing','offline'], '31': ['intro','privacy','requirements','hold']
  };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.classList.contains('reduce-motion');
  const timeOfDay = () => {
    const h = new Date().getHours();
    return h >= 4 && h < 10 ? 'morning' : h >= 10 && h < 16 ? 'day' : 'night';
  };
  let renderGeneration = 0;
  let timer;
  SP.ribbon = () => '';
  async function render() {
    const generation = ++renderGeneration;
    clearTimeout(timer);
    let [id, state] = location.hash.slice(1).replace(/^\//,'').split('/');
    id ||= '01';
    const memberArea = ['14','15','16','17','18','19','20','21','22','23','24'].includes(id);
    if (memberArea) {
      const area = id === '14' ? 'api/phase02/city/session' : Number(id) <= 18 ? 'passport' :
        Number(id) <= 21 ? (id === '19' && state === 'outside' ? 'wallet/outside' : 'wallet') : 'pay';
      let reason;
      try {
        const response = await fetch('/' + area, { cache: 'no-store' });
        const result = await response.json();
        reason = response.ok && result.allowed ? 'preparing' : result.reason;
      } catch { reason = 'offline'; }
      if (generation !== renderGeneration) return;
      if (reason === 'login_required' || reason === 'session_changed') [id,state] = ['08','default'];
      else if (reason === 'kyc_pending') [id,state] = ['31','hold'];
      else [id,state] = ['29', reason === 'offline' ? 'offline' : 'preparing'];
    }
    if (!Object.hasOwn(publicStates, id)) [id,state] = ['29','preparing'];
    state = publicStates[id].includes(state) ? state : publicStates[id][0];
    if (id === '01' && state !== 'book') state = reduced() ? 'reduced' : timeOfDay();
    if (id === '01' && state === 'book' && reduced()) { location.replace('#/02'); return; }
    if (id === '03' || id === '04') {
      try {
        const response = await fetch('/catalog', { cache: 'no-store' });
        if (!response.ok) throw Error();
        const rows = await response.json();
        if (generation !== renderGeneration) return;
        SP.data.passes.forEach((pass, i) => {
          pass.price = rows[i].priceJPY;
          pass.stock = rows[i].reportedQuantity;
          pass.stockText = '現在の在庫は未確認';
        });
      } catch {
        if (generation !== renderGeneration) return;
        [id,state] = ['03','error'];
      }
    }
    root.innerHTML = id === '29' && state === 'preparing'
      ? SP.page(SP.status('info','この機能は準備中です','接続が整うまで、こちらの画面からは利用できません。') + SP.btn('紹介へ戻る','02','primary'))
      : SP.screens[id].render(state);
    if (id === '08' && location.origin === 'http://localhost:3036') {
      const action=document.createElement('button');
      action.className='btn primary';
      action.textContent='ログイン・パスキー認証へ';
      action.onclick=()=>location.assign('setup.html#passkey');
      root.prepend(action);
    }
    if (id === '08') {
      for (const control of root.querySelectorAll('.auth-btn')) control.disabled = true;
      const list = root.querySelector('.auth-btn')?.parentElement;
      if (list) list.insertAdjacentHTML('beforeend', SP.status('info','ログイン接続を準備中です','この検証環境では本人情報を入力する必要はありません。'));
    }
    if (id === '01' && state !== 'book' && location.origin === 'http://localhost:3036') {
      const start = root.querySelector('.tap');
      start.textContent = 'SchoolParkをはじめる';
      start.removeAttribute('data-go');
      start.onclick = () => location.assign('setup.html');
      const login = root.querySelector('[data-go="08"]');
      if (login) { login.removeAttribute('data-go'); login.onclick = () => location.assign('setup.html'); }
      const passkey = document.createElement('button');
      passkey.textContent = 'パスキーで入場する';
      passkey.onclick = () => location.assign('setup.html#passkey');
      root.querySelector('.start-foot').prepend(passkey);
    }
    root.dataset.id = id;
    root.dataset.state = state;
    const logo = root.querySelector('.logo-img');
    if (logo && id === '01' && timeOfDay() !== 'night') logo.src = 'assets/brand/logo-' + timeOfDay() + '-640.webp';
    if (id === '01' && state === 'book') timer = setTimeout(() => location.replace('#/02'), 1700);
    for (const input of root.querySelectorAll('[data-toggle-class]'))
      input.checked = document.documentElement.classList.contains(input.dataset.toggleClass);
    document.title = SP.screens[id].title + '｜SchoolParkCity';
    document.getElementById('live').textContent = SP.screens[id].title;
    const heading = root.querySelector('h1, .h2, .tap');
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
    window.scrollTo(0,0);
  }
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-go]');
    if (!button || button.disabled) return;
    event.preventDefault();
    const next = button.dataset.go;
    if (button.dataset.item != null) SP.sel = Number(button.dataset.item);
    if (button.matches('a[target="_blank"]')) {
      const url = new URL(button.href);
      if (url.protocol === 'https:' && ['nft.hexanft.com','opensea.io'].includes(url.hostname))
        window.open(url.href, '_blank', 'noopener,noreferrer');
    }
    const hash = '#/' + next;
    if (hash === location.hash) render(); else location.hash = hash;
  });
  root.addEventListener('change', e => {
    const cls = e.target.dataset.toggleClass;
    if (['reduce-motion','big-text'].includes(cls)) document.documentElement.classList.toggle(cls,e.target.checked);
  });
  window.addEventListener('hashchange', render);
  render();
})();
