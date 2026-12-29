'use strict';
const {createRequire} = require('node:module');
const requireBackend = createRequire(require('node:path').resolve(__dirname, '../../backend/package.json'));
const express = requireBackend('express');
const {createMitemiruRouter, createChainAdapter} = require('../../backend/mitemiru');
const {createEntitlement} = require('../../backend/entitlement');
const {ownerWallets} = require('../../backend/phase02/owner-wallets');

function emulatorShop(db, identity, setup, sale = null) {
  if (db.projectId !== 'demo-schoolpark-phase02' || process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8171')
    throw Error('loopback_emulators_required');
  let stripe = null;
  const entry = (process.env.PHASE02_SETUP_ORIGIN || 'http://localhost:3036') + '/entry/?billing=pass2';
  const { PAY_TEST } = require('./pass2-shop.cjs'), book = (process.env.PHASE02_SETUP_ORIGIN || 'http://localhost:3036') + '/entry/?bare=1#/35/p5';   // Pay で払った品は、パスポートの Pay のページへ戻る
  if (process.env.PREVIEW_STRIPE_TEST_KEY_FILE) {
    try {
      const key = require('node:fs').readFileSync(process.env.PREVIEW_STRIPE_TEST_KEY_FILE,'utf8').trim();
      const port = /^\d{4,5}$/.test(process.env.PREVIEW_STRIPE_TEST_PORT || '') ? Number(process.env.PREVIEW_STRIPE_TEST_PORT) : 0; // loopback stand-in for automated checks
      if (/^(?:sk|rk)_test_[a-zA-Z0-9]+$/.test(key)) {
        const client = requireBackend('stripe')(key, port ? { host: '127.0.0.1', port, protocol: 'http', maxNetworkRetries: 0 } : {});
        const { sessions } = client.checkout;
        // A pass is bought from the entry flow, so Stripe returns there.
        const back = p => String(p.metadata?.productId).startsWith('pass2-no-') ? { ...p, success_url: entry, cancel_url: entry } :
          p.metadata?.productId === PAY_TEST ? { ...p, success_url: book, cancel_url: book } : p;
        stripe = { checkout: { sessions: { create: p => sessions.create(back(p)), retrieve: id => sessions.retrieve(id), expire: id => sessions.expire(id) } } };
      }
    } catch { /* Optional test checkout is unavailable. Other methods remain usable. */ }
  }
  const app = express();
  app.disable('x-powered-by');
  const api = '/api/phase02/shop';
  app.use(api, async (req,res,next) => {
    res.set('Cache-Control','no-store');
    if (req.headers.host !== 'localhost:3036') return res.sendStatus(403);
    const read = req.method === 'GET' && ['/products','/orders'].includes(req.path);
    const write = req.method === 'POST' && (req.path === '/orders' || /^\/orders\/[a-f0-9]{40}\/(?:confirm|cancel)$/.test(req.path));
    if (!read && !write) return res.sendStatus(404);
    if (write && (req.headers.origin !== (process.env.PHASE02_SETUP_ORIGIN || 'http://localhost:3036') || !req.is('application/json')))
      return res.sendStatus(403);
    try {
      const s = await setup.session(req);
      const preferred = (await db.collection('phase02_preferences').doc(s.spid).get()).get('paymentSource');
      const {addresses} = await ownerWallets(identity,s.spid);
      req.identity = {uid:s.uid, walletAddress:addresses.includes(preferred) ? preferred : '', account:{}};
      next();
    } catch { return res.status(401).json({error:'login_required'}); }
  }, express.json({limit:'8kb'}), (req,res,next) => {
    if (req.path.endsWith('/confirm')) {
      const keys = Object.keys(req.body || {});
      if (keys.length === 1 && keys[0] === 'txHash' && typeof req.body.txHash === 'string') return next();
      if (!stripe || keys.length) return res.sendStatus(409);
      return next();
    }
    if (req.path.endsWith('/cancel')) return next();
    const no = /^pass2-no-(\d+)$/.exec(String(req.body?.productId || ''));   // JPYC で先に売れた子を、カードで買えないようにする（払ったのに届かない、を防ぐ）
    if (sale && no) return sale.stock().then(s => s[no[1]] ? next() : res.status(409).json({error:'SOLD_OUT'}), () => res.status(503).json({error:'CHAIN_UNAVAILABLE'}));
    if (req.method === 'POST' && !['emuer_ledger','jpyc','jpy_cash',...(stripe ? ['jpy_card'] : [])].includes(req.body?.method))
      return res.status(409).json({error:'TEST_METHOD_UNAVAILABLE'});
    next();
  }, createMitemiruRouter({
    db, identity, bindOrderToPassport:true, testCardCatalogOnly:true, env:{PUBLIC_SITE_ORIGIN:process.env.PHASE02_SETUP_ORIGIN ? process.env.PHASE02_SETUP_ORIGIN+'/staging' : 'http://localhost:3036'}, stripe,
    chain:{...createChainAdapter({}),...(sale?.shopChain||{})}, emuerEnabled:()=>true, entitlement:createEntitlement({db,identity}),
    pass2Home:process.env.PHASE02_SETUP_ORIGIN || "http://localhost:3036",
    requireFirebaseUser:(_req,_res,next)=>next(),requireOwner:(_req,res)=>res.sendStatus(403)
  }).router);
  return app;
}
module.exports = {emulatorShop};
