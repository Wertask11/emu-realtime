(() => {
  const root = document.getElementById('entry');
  const hour = new Date().getHours();
  const sky = hour >= 4 && hour < 10 ? 'morning' : hour >= 10 && hour < 16 ? 'day' : 'night';
  document.documentElement.dataset.spTime = sky;
  let timer;
  // Only issued series appear in the existing pass selection screens.
  SP.data.passes = SP.PASS_SOURCES.passes.filter(pass => pass.k === 'p1' || pass.k === 'p2');
  const sellerPages = new Set(SP.data.passes.flatMap(pass => [pass.sellerPage, ...pass.items.map(item => item.url).filter(Boolean)]));
  SP.ribbon = () => '';
  function render(id, state) {
    clearTimeout(timer);
    root.innerHTML = SP.screens[id].render(state);
    root.dataset.screen = id;
    if (id === '02') {
      const test = document.createElement('a');
      test.className = 'btn';
      test.href = '/staging/';
      test.textContent = '新規登録・Payを隔離環境で試す';
      root.querySelector('main').append(test);
    }
  }
  function select() { clearTimeout(timer); root.replaceChildren(); SPStartSelect.open(); }
  function title() { render('01', sky); }
  SPStartSelect.config({sky, onStart: () => location.hash === '#seller-return' ? render('05','returned') : render('02','default'), onContinue: () => location.assign('/login'), onBack: title});
  root.addEventListener('click', e => {
    const target = e.target.closest('[data-go]');
    if (!target) return;
    e.preventDefault();
    const dest = target.dataset.go;
    if (dest === '01/book') {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return select();
      render('01','book'); timer = setTimeout(select,1700);
    } else if (dest === '08' || dest === '08/linkpurchase') location.assign('/login');
    else if (dest === '02' && root.dataset.screen === '01') select();
    else if (dest === '02' || dest === '03') render(dest, 'default');
    else if (['04/p1','04/p2','05/p1','05/p2'].includes(dest)) {
      if (target.dataset.item !== undefined) SP.sel = Number(target.dataset.item);
      const [id, state] = dest.split('/');
      render(id, state);
    } else if (dest === '05/returned' && sellerPages.has(target.href)) {
      window.open(target.href, '_blank', 'noopener,noreferrer');
      location.hash = 'seller-return';
      render('05', 'returned');
    } else if (dest === '05/cancel') {
      history.replaceState(null, '', location.pathname);
      render('05', 'cancel');
    } else if (dest === '07/external') {
      render('05', 'returned');
      const message = document.createElement('p');
      message.setAttribute('role', 'status');
      message.textContent = '販売元で受け取り状況をご確認ください。受け取り後、この画面からログインして保有を確認できます。';
      root.querySelector('main').prepend(message);
    } else select();
  });
  if (location.hash === '#seller-return') render('05', 'returned');
  else title();
})();
