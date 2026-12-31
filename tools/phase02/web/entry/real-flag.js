/* 本物につなぐ入口の目印（第二工程の作業用ブランチだけ） */
if (window.parent === window && !/[?&]panel/.test(location.search)) document.cookie = 'sp_emu=; Path=/; Max-Age=0; SameSite=Lax; Secure';   /* 入口に来たら「Emuを開く」のしるしを消す（entry-rules.cjs の CLEAR。ページを Vercel から出すので、ここで消す） */
window.SP_REAL = true; window.SP_LIVE = document.documentElement.dataset.live === '1';   /* SP_LIVE: 本番のサーバー（live.cjs）が出した画面 */
 window.EHON_ASSETS = 'ss/ehon/'; document.documentElement.classList.add('sp-real');
if (!/[?&]bare/.test(location.search)) history.replaceState(null, '', '?bare=1' + (location.search ? '&' + location.search.slice(1) : '') + location.hash);
if (/[?&]billing=(pass2|stable)/.test(location.search) && !location.hash) history.replaceState(null, '', location.search + '#/06/checking');   // Stripe の画面から戻ったとき
