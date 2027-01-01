/* City から今の Emu を、同じ人のまま開く（本番）。この端末の Emu に別の人が入っているときは、勝手に切り替えない */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import { getAuth, signInWithCustomToken, signOut, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
const d = JSON.parse(document.getElementById('d').textContent), m = document.getElementById('m');
const auth = getAuth(initializeApp({ apiKey: d.config.apiKey, authDomain: d.config.authDomain, projectId: d.config.projectId }));
if (d.config.emulator) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
const MARK = 'sp_city_signed';   // City がログインさせた人。City のログアウトでは、その人だけログアウトする
async function open() {
  m.textContent = '開いています…'; document.getElementById('b').hidden = true;
  if (auth.currentUser?.uid !== d.uid) { await signInWithCustomToken(auth, d.token); localStorage.setItem(MARK, d.uid); }
  localStorage.setItem('ches_uid', d.uid);   // 今の Emu の自動ログインが見る 2 つ
  localStorage.setItem('emu_auth', JSON.stringify({ type: 'chesFree', provider: d.provider, chesUid: d.uid }));
  if (d.go) return location.replace(d.go);   // 契約の管理・Emu Inquiry OS（あちらの「パスポートで入る」が、このログインを使う）
  document.cookie = window === parent ? 'sp_emu=1; Path=/; Max-Age=43200; SameSite=Lax; Secure' : 'sp_emu_f=1; Path=/; SameSite=Lax; Secure';   // / を開いても入口へ進めない印（frontend/entry-rules.cjs）
  sessionStorage.setItem('cityOpen', d.open); if (window === parent) sessionStorage.setItem('spHub', '1');   // メイン画面（地球儀）から開いた印。ロゴとログインの画面を出さず、「SchoolParkに戻る」を出す
  location.replace(window === parent ? '/?view=read' : '/');
}
const framed = parent !== window, inEntry = framed && parent.location.pathname === '/entry/', tell = s => { if (framed) parent.postMessage({ cityEmu: s }, location.origin); };
/* 人の呼び方: SchoolPark ID の番号。番号が取れないときは、ログイン方法だけ（LINE の番号などは出さない） */
const how = uid => /^wallet:/.test(uid) ? 'ウォレット ' + uid.slice(7, 13) + '…' + uid.slice(-4) : /^line:/.test(uid) ? 'LINE' : /^passkey:/.test(uid) ? 'パスキー' : 'Google・メール';
async function askWho(user) {
  document.getElementById('was').textContent = how(user.uid); document.getElementById('next').textContent = (d.spid ? d.spid + '（' + how(d.uid) + '）' : how(d.uid));
  try { const r = await fetch('/api/identity/status', { headers: { Authorization: 'Bearer ' + await user.getIdToken() }, cache: 'no-store', signal: AbortSignal.timeout(8000) }), v = await r.json(); if (r.ok && /^SP-/.test(v.schoolParkId || '')) document.getElementById('was').textContent = v.schoolParkId + '（' + how(user.uid) + '）'; } catch { }
}
const failed = e => { tell('failed'); console.error('CITY_EMU_ENTER', e && e.code); m.textContent = '開けませんでした。' + (parent !== window && parent.location.pathname === '/city' ? 'City' : '前の画面') + 'に戻って、もう一度お試しください。'; };
try {
  await auth.authStateReady();
  if (d.leave) {
    if (auth.currentUser && localStorage.getItem(MARK) === auth.currentUser.uid) { await signOut(auth); localStorage.removeItem('ches_uid'); localStorage.removeItem('emu_auth'); }
    localStorage.removeItem(MARK); location.replace('/entry/');
  } else {
    const was = auth.currentUser && !auth.currentUser.isAnonymous ? auth.currentUser.uid : '';
    if (was && was !== d.uid) { m.textContent = 'この端末の Emu forS には、別の人（別のログイン方法）で入っています。切り替えますか？'; document.getElementById('b').hidden = false; askWho(auth.currentUser); tell('ask');
      document.getElementById('yes').onclick = () => { if (inEntry) tell('opening'); open().catch(failed); };
      document.getElementById('no').onclick = () => { if (framed) tell('closed'); else location.replace('/entry/'); }; }
    else await open();
  }
} catch (e) { if (d.leave) location.replace('/entry/'); else failed(e); }
