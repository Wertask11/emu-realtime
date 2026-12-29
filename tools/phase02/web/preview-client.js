const out = document.getElementById('out');
const path = location.pathname === '/login/' ? '/login' : location.pathname;
async function firebaseAuth() {
  const configRes = await fetch('/api/phase02/firebase-config');
  if (!configRes.ok) throw new Error('firebase_unavailable');
  const config = await configRes.json();
  const appMod = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js');
  const authMod = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');
  const app = appMod.getApps()[0] || appMod.initializeApp(config);
  const auth = authMod.getAuth(app);
  await auth.authStateReady();
  return { auth, authMod };
}
async function passkey(kind, button, message) {
  if (location.hostname === '127.0.0.1') {
    const url = new URL('/login', location.origin);
    url.hostname = 'localhost';
    url.hash = kind === 'register' ? 'register-passkey' : 'passkey';
    location.assign(url);
    return;
  }
  button.disabled = true;
  async function post(step, data) {
    const res = await fetch('/api/phase02/passkey/' + kind + '/' + step, {
      method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(data)
    });
    const result = await res.json();
    if (!res.ok) throw Error(result.error);
    return result;
  }
  try {
    const {ticket,options} = await post('options',{});
    const response = kind === 'login' ? await SimpleWebAuthnBrowser.startAuthentication({optionsJSON:options}) :
      await SimpleWebAuthnBrowser.startRegistration({optionsJSON:options});
    await post('finish',{ticket,response});
    if (kind === 'login') location.assign('/passport');
    else message.textContent = 'パスキーを登録しました。';
  } catch (error) {
    const messages = {NotAllowedError:'本人確認が中断されました。', RECENT_LOGIN_REQUIRED:'ログインし直してから登録してください。',
      PASSKEY_REAUTH_REQUIRED:'登録済みのパスキーでログインしてから追加してください。'};
    message.textContent = messages[error.name] || messages[error.message] || 'パスキーの本人確認を完了できませんでした。';
  } finally { button.disabled = false; }
}
const logout = document.getElementById('logout');
if (logout) logout.onclick = async () => {
  logout.disabled = true;
  try {
    const res = await fetch('/api/phase02/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    if (!res.ok) throw new Error('logout_failed');
    try { const { auth, authMod } = await firebaseAuth(); await authMod.signOut(auth); } catch {}
    location.assign('/login');
  } catch { logout.disabled = false; logout.textContent = 'ログアウトできません。再試行'; }
};

if (path === '/login') {
  const msg = document.getElementById('msg');
  document.addEventListener('click', e => { if (e.target.closest('#go,#line,#metamask,#hashport')) sessionStorage.setItem('spLoginStart', String(Date.now())); }, true);
  const key = document.getElementById('passkey-login');
  key.onclick = () => passkey('login',key,msg);
  if (location.hash === '#register-passkey') msg.textContent = 'このホストで既存のGoogleまたはWalletでログインし、Passportからパスキーを登録してください。';
  if (location.hash === '#passkey') key.focus();
  const errors = {
    READONLY_FIREBASE_REQUIRED: 'Firebase読取用認証設定が未接続です。Passportを新規発行せず停止しました。',
    EXISTING_PASSPORT_REQUIRED: '既存Passportの紐付けを確認できません。新規発行はしていません。',
    IDENTITY_REVIEW_REQUIRED: 'Passportの紐付けに確認が必要です。',
    LINE_NOT_CONFIGURED: 'LINE_CHANNEL_ID・LINE_CHANNEL_SECRET・PREVIEW_LINE_REDIRECT_URIの接続が必要です。',
    'auth/unauthorized-domain': 'このPreviewホストをFirebaseの承認済みドメインに追加する必要があります。',
    'auth/invalid-credential': 'メールアドレスまたはパスワードを確認してください。'
  };
  const fail = e => { document.getElementById('returning')?.remove(); document.getElementById('login-choices').hidden = false; const code = e.code || e.message || 'LOGIN_FAILED'; msg.textContent = errors[code] || 'ログインできませんでした。(' + code + ')'; };
  async function post(url, body) {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'EXISTING_PASSPORT_REQUIRED');
    return data;
  }
  // A Passport issued in the isolated environment lives on localhost. Return there with the one-time proof.
  function backToEntry(from, name, value) {
    const url = new URL('/entry/', location.origin);
    if (url.hostname === '127.0.0.1') url.hostname = 'localhost';   // 本番は同じアドレスのまま
    url.search = new URLSearchParams({ [name]: value, way: 'line', ...(from.quick ? { quick: '1' } : {}) });
    url.hash = from.link ? '/33/adding' : '/08/loading';
    location.replace(url);
  }
  async function firebaseLogin(credential) {
    await post('/api/phase02/login', { idToken: await credential.user.getIdToken() });
    location.assign('/passport');
  }
  document.getElementById('go').onclick = async () => {
    try {
      const { auth, authMod } = await firebaseAuth();
      const provider = new authMod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await firebaseLogin(await authMod.signInWithPopup(auth, provider));
    } catch (e) { fail(e); }
  };
  function findWcUri(root = document) {
    if (!root || !root.querySelectorAll) return '';
    for (const el of root.querySelectorAll('*')) {
      const uri = el.getAttribute && el.getAttribute('uri');
      if (uri && uri.startsWith('wc:')) return uri;
      if (el.shadowRoot) {
        const nested = findWcUri(el.shadowRoot);
        if (nested) return nested;
      }
    }
    return '';
  }
  function watchHashportUri() {
    const box = document.getElementById('hashport-link');
    const field = document.getElementById('hashport-uri');
    const timer = setInterval(() => {
      const uri = findWcUri();
      if (!uri || !box || !field) return;
      field.value = uri;
      box.hidden = false;
    }, 400);
    return () => clearInterval(timer);
  }
  async function walletLogin(useHashport) {
    try {
      const config = await (await fetch('/api/phase02/auth-config')).json();
      if (!config.wallet) throw new Error('READONLY_FIREBASE_REQUIRED');
      if (useHashport) {
        const stopWatch = watchHashportUri();
        try {
          if (!await window.emuChooseWallet()) return;
        } finally { stopWatch(); }
      }
      const provider = useHashport ? window.ethereum : (window.ethereum?.providers?.find(p => p.isMetaMask) || window.ethereum);
      if (!provider || (!useHashport && !provider.isMetaMask)) throw new Error('METAMASK_NOT_FOUND');
      const accounts = await provider.request({ method: 'eth_requestAccounts' });
      if (Number(await provider.request({ method: 'eth_chainId' })) !== 137) {
        await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x89' }] });
      }
      if (Number(await provider.request({ method: 'eth_chainId' })) !== 137) throw new Error('WRONG_CHAIN');
      const address = accounts[0];
      const nonce = await post('/api/phase02/wallet/nonce', { address });
      const hex = '0x' + [...new TextEncoder().encode(nonce.message)].map(b => b.toString(16).padStart(2, '0')).join('');
      const signature = await provider.request({ method: 'personal_sign', params: [hex, address] });
      const current = await provider.request({ method: 'eth_accounts' });
      if (current[0]?.toLowerCase() !== address.toLowerCase()) throw new Error('ACCOUNT_CHANGED');
      await post('/api/phase02/wallet/login', { address, nonce: nonce.nonce, signature });
      location.assign('/passport');
    } catch (e) { fail(e); }
  }
  document.getElementById('metamask').onclick = () => walletLogin(false);
  document.getElementById('hashport').onclick = () => walletLogin(true);
  const hashportCopy = document.getElementById('hashport-copy');
  if (hashportCopy) hashportCopy.onclick = async () => {
    const uri = document.getElementById('hashport-uri').value;
    if (!uri) return;
    try { await navigator.clipboard.writeText(uri); msg.textContent = 'HashPort用のリンクをコピーしました。'; }
    catch { document.getElementById('hashport-uri').select(); msg.textContent = 'リンクを選択しました。コピーしてHashPortに貼ってください。'; }
  };
  document.getElementById('line').onclick = async () => {
    // LINE callback and challenge cookie are bound to 127.0.0.1.
    if (location.hostname === 'localhost') {
      const url = new URL('/login/', location.origin);
      url.hostname = '127.0.0.1';
      url.hash = 'line';
      location.assign(url);
      return;
    }
    try { location.assign((await post('/api/phase02/line/start', {})).url); } catch (e) { fail(e); }
  };
  const query = new URLSearchParams(location.search), LIVE = document.querySelector('main').dataset.live === '1';   // LIVE: 本番の入口。古い画面（/passport）へは送らない
  // スマホの LINE は、元のタブではなく新しいタブで開くことがある。そのときも続きが分かるように、10 分だけ端末にも控えておく（real.js が書く）
  function kept() { const here = sessionStorage.getItem('spEntry'); if (here) return here; try { const v = JSON.parse(localStorage.getItem('spEntry')); return v && Date.now() - v.at < 600000 ? JSON.stringify(v) : null; } catch { return null; } }
  function drop() { sessionStorage.removeItem('spEntry'); try { localStorage.removeItem('spEntry'); } catch { /* 使えないブラウザ */ } }
  if (query.has('code') && query.has('state')) {
    const body = { code: query.get('code'), state: query.get('state') };
    history.replaceState(null, '', '/login');
    const entry = kept(); // set by the Phase 3B entry before leaving for LINE
    let from = {}; // {quick, link, bind}
    try { from = JSON.parse(entry) || {}; } catch { /* left by an older page */ }
    drop();
    try {
      const result = await post('/api/phase02/line/login', { ...body, ...(from.bind ? { bind: from.bind, link: from.link === true } : {}) });
      if (result.proof) backToEntry(from, 'proof', result.proof);
      else {
        if (entry || LIVE) sessionStorage.setItem('spEntryBack', from.quick ? 'quick' : '1');
        location.assign(entry || LIVE ? '/entry/#/08/loading' : '/passport');
      }
    } catch (e) { if (from.link) backToEntry(from, 'ng', e.message); else if (entry || LIVE) { sessionStorage.setItem('spEntryError', !entry && /^(CHALLENGE_EXPIRED|LINE_LOGIN_FAILED)$/.test(e.message) ? 'LINE_OTHER_BROWSER' : e.message); location.assign('/entry/#/08/error'); } else fail(e); }
  } else if (query.has('error') && query.has('state') && (LIVE || kept())) {
    // LINE の画面で「やめる」を押して戻った: 入口の同じ画面へ戻し、理由を出す（そのまま /login に残さない）
    let from = {}; try { from = JSON.parse(kept()) || {}; } catch { /* left by an older page */ }
    drop(); history.replaceState(null, '', '/login');
    if (from.link) backToEntry(from, 'ng', 'LINE_CANCELLED'); else { sessionStorage.setItem('spEntryError', 'LINE_CANCELLED'); location.assign('/entry/#/08/error'); }
  } else if (location.hash === '#line' && location.hostname === '127.0.0.1') {
    history.replaceState(null, '', '/login');
    document.getElementById('line').click();
  }
} else if (out) {
  const me = await fetch('/api/phase02/me');
  if (!me.ok) {
    out.textContent = '先にログインしてください。';
  } else {
    const body = await me.json();
    const key = document.getElementById('passkey-register');
    if (key) { key.hidden = false; key.onclick = () => passkey('register',key,document.getElementById('passkey-status')); }
    const states = { verified: '保有確認済み', absent: '非保有', unknown: '確認不能' };
    const lines = [
      'SchoolPark ID　' + body.passportId,
      '連携ログイン方法　' + (body.providers?.join(' ／ ') || '記録なし'),
      '連携Wallet　' + (body.walletAddresses?.join(' ／ ') || '記録なし'),
      '公式パス　' + (states[body.admission] || '確認不能')
    ];
    if (body.admission === 'verified') lines.push(body.legacyRecord ? '確認元　既存Emu運営台帳' : '確認元　Polygon上の公式パス');
    out.textContent = lines.join('\n');
    if (body.admission === 'verified') {
      const open = document.createElement('a');
      open.href = '/city';
      open.textContent = 'City を開く';
      out.appendChild(document.createElement('br'));
      out.appendChild(open);
    }
    if (path === '/passport') {
      const back = await fetch('/api/phase02/return', { cache: 'no-store' });
      if (back.ok) {
        const review = await back.json();
        out.append(document.createTextNode('\n返却先　' + review.address + '\n返却の実移転　停止中\n移行受付開始日　2027年1月1日'));
      }
    }
    if (path === '/wallet') {
      if (body.embeddedAddress) out.append(document.createTextNode('\nCrossmint Staging　' + body.embeddedAddress));
      void showWalletBalances(document.getElementById('balances'));
      out.append(document.createTextNode('\n内蔵Wallet（Crossmint Staging）'));
      const recovery = document.createElement('input');
      recovery.type = 'email';
      recovery.placeholder = '復元用メール（トークンにメールが無い場合）';
      recovery.autocomplete = 'email';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '内蔵 Wallet を確認する';
      const walletMessage = document.createElement('p');
      walletMessage.setAttribute('role', 'status');
      button.onclick = async () => {
        button.disabled = true;
        try {
          const { auth, authMod } = await firebaseAuth();
          let user = auth.currentUser;
          if (!user) {
            const issued = await fetch('/api/phase02/wallet/firebase-token', {
              method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}'
            });
            const payload = await issued.json();
            if (!issued.ok || !payload.customToken) {
              walletMessage.textContent = '\n内蔵 Wallet 用の Firebase 認証を用意できません。理由: ' + (payload.error || issued.status);
              return;
            }
            user = (await authMod.signInWithCustomToken(auth, payload.customToken)).user;
          }
          const idToken = await user.getIdToken();
          const res = await fetch('/api/phase02/wallet/embedded', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ idToken, recoveryEmail: recovery.value.trim() })
          });
          const wallet = await res.json();
          if (wallet.address) {
            walletMessage.textContent = (wallet.restored ? '\n同じ内蔵 Wallet を復元しました: ' : '\n内蔵 Wallet を作りました: ') + wallet.address;
            walletMessage.textContent += '\nPassport ' + wallet.passportId + ' に紐付けました。保存先は Preview 内だけです。';
          } else {
            walletMessage.textContent = '\n内蔵 Wallet はまだ接続できません。理由: ' + (wallet.reason || 'unavailable');
          }
        } catch {
          walletMessage.textContent = '\n内蔵 Wallet を確認できませんでした。';
        } finally { button.disabled = false; }
      };
      out.appendChild(document.createElement('br'));
      out.append(recovery, button, walletMessage);
    }
    if (path === '/pay') {
      out.append(document.createTextNode('\nJPYC の見積は作れますが、送金はしません。公式パスのカード払いは Stripe で行う方針です。Stripe の事前承認までは本番で売りません。隔離した試験注文は /staging/ の Pay で確認します。'));
      const history = await fetch('/api/phase02/pay/history', { cache: 'no-store' });
      if (!history.ok) out.append(document.createTextNode('\n既存の支払い履歴は、読取用の認証設定があるときだけ表示します。'));
      else {
        const data = await history.json();
        out.append(document.createTextNode(data.orders.length
          ? '\n' + data.orders.map(order => order.product + '　' + order.status + '　' + order.method).join('\n')
          : '\n支払い履歴はありません。'));
      }
    }
  }
}
