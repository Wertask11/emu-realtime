import { initializeApp } from '/__city/firebase/10.8.0/firebase-app.js';
import { getAuth, signInWithCustomToken } from '/__city/firebase/10.8.0/firebase-auth.js';
const d = JSON.parse(document.getElementById('d').textContent);
try {
  // Another person's leftovers in this browser must not be shown.
  if (localStorage.getItem('ches_uid') !== d.uid) localStorage.clear();
  await signInWithCustomToken(getAuth(initializeApp({})), d.token);
  localStorage.setItem('ches_uid', d.uid);   // the existing automatic sign-in looks for these two
  if (d.name && !localStorage.getItem('ches_name')) localStorage.setItem('ches_name', d.name);
  localStorage.setItem('emu_auth', JSON.stringify({ type: 'chesFree', provider: d.provider, chesUid: d.uid }));
  sessionStorage.setItem('cityOpen', d.open);
  location.replace('/');
} catch (e) {
  console.error('CITY_EMU_ENTER', e && e.code);
  document.getElementById('m').textContent = '開けませんでした。City に戻って、もう一度お試しください。';
}
