'use strict';
/* / を開いた人を、新しい入口（/entry/）へ進めるかどうかの決まり（2026-12-29 創業者）。
   Vercel（frontend/middleware.js）と Render（backend/server.js）が、同じこの 1 枚を使う。
   ここは画面の行き先だけ。使えるかどうかを決めるのはサーバー（backend/entry-gate.js）。

   設定（環境変数）:
   SCHOOLPARK_ENTRY_ORIGIN     入れると入口が動く。無い間は、今の表示と動きのまま。消せば戻る（Vercel と Render の両方）
   SCHOOLPARK_ENTRY_FROM       / を入口へ進め始める日時。例 2027-01-01T14:12:00+09:00。無ければすぐ（Vercel と Render の両方に同じ値）
   SCHOOLPARK_PASS_ONLY_FROM   公式パスの無い人を閉める日時。無ければ閉めない。入口を開く前には閉めない（Render）
   SCHOOLPARK_SUBSCRIPTIONS    on で、サブスクの申し込みとプラン変更を再開する。無ければ、入口を開いたときから止まる（Render） */
const COOKIE = 'sp_emu', FRAME = 'sp_emu_f';
/* 「Emuを開く」で開いたしるし。12 時間。入口を開くと消える */
const MARK = COOKIE + '=1; Path=/; Max-Age=43200; SameSite=Lax; Secure', CLEAR = COOKIE + '=; Path=/; Max-Age=0; SameSite=Lax; Secure';
/* ログインと支払いから戻ってきたときの印。今の Emu が受け取る */
const RETURNS = ['code', 'billing', 'oobCode', 'emailSignIn', 'obLink', 'direct'];
/* パスも月額プランも無い人が、そのまま開いてよいページ */
const FREE = /^\/(?:(?:terms|privacy|tokushoho|guarantee|membership|membership-plans|proof|ticket|invite|effort|inquiry-connect|camellia(?:-[a-z]+)?|[a-z-]+-admin)\.html$|camellia\/)/;
const has = (cookie, name) => new RegExp('(?:^|;\\s*)' + name + '=1(?:;|$)').test(String(cookie || ''));

/* 日時は時差まで書いたものだけ受ける（書き忘れで 9 時間ずれるのを防ぐ）。無い ＝ null、読めない ＝ NaN */
function when(v) { v = String(v || '').trim(); return !v ? null : /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)$/.test(v) ? Date.parse(v) : NaN; }
function opened(from, now = Date.now()) { const t = when(from); return t === null || now >= t; }   // 読めない日時では開かない

/* 答え: { to: 行き先 } ＝ そこへ進める ／ { mark: true } ＝ そのまま見せて、しるしを付ける ／ {} ＝ そのまま */
function decide({ origin, path, search = '', dest = '', site = '', referer = '', cookie = '' }) {
  if (path !== '/' && !/\.html$/.test(path) || FREE.test(path) || /^\/(?:entry|city|city-app|city-emu|login|hud|api|staging)\//.test(path)) return {};   // 入口・City・ログインの中のファイルは対象にしない
  if (dest && dest !== 'document') return {};                        // City の中の枠など。ここを入口へ飛ばすと City が壊れる
  if (!dest && has(cookie, FRAME)) return {};                        // 枠かどうかを知らせない古いブラウザ
  const top = path === '/' || path === '/index.html', q = new URLSearchParams(search);
  if (top && RETURNS.some(k => q.has(k))) return { mark: true };
  if (top && /^https?:\/\/[^/]+\/__\/auth\//.test(referer)) return { mark: true };   // Google から
  if (has(cookie, COOKIE) && site !== 'none') return {};             // 「Emuを開く」で開いた Emu の中の移動・読み直し
  return { to: origin + '/entry/' + (top && q.has('contact') ? '#/30/contact' : '') };
}
module.exports = { decide, when, opened, COOKIE, FRAME, MARK, CLEAR, RETURNS };
