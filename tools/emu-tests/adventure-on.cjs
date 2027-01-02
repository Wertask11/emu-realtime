'use strict';
/* 「はじめての冒険」は 2027-01-02 に終わった（onboarding.js の ADVENTURE）。中の道具（パスポートをつなぐ・ミッション帳など）はまだ使うので、
   前からの試験は、ページを読む前に印を置いて、今までどおり動かす。だれにも出ないことは onboarding-off.test.cjs が見る */
module.exports = browser => {
  const on = async c => { await c.addInitScript(() => { window.__emuAdventure = true; }); return c; }, ctx = browser.newContext.bind(browser);
  browser.newContext = async o => on(await ctx(o));
  browser.newPage = async o => { const c = await browser.newContext(o), p = await c.newPage(), close = p.close.bind(p); p.close = async v => { await close(v); await c.close(); }; return p; };
  return browser;
};
