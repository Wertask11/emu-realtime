'use strict';

const http = require('node:http');
const { serveWeb, serveSound } = require('./web-assets.cjs');
const { createAccess } = require('../../backend/phase02/access');
const { passCatalog } = require('../../backend/phase02/pass-catalog');

// Diagnostic fixture. No cookies, tokens, chain clients or external services.
function createPreview(adapters = {
  currentSession: async () => null,
  currentPass: async () => null,
  currentKyc: async () => null,
}) {
  const authorize = createAccess(adapters);
  return http.createServer(async (req, res) => {
    function json(status, result) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(result));
    }
    if (adapters.shop && req.url.startsWith('/api/phase02/shop/')) return adapters.shop(req,res);
    if (adapters.setup && req.url.startsWith('/api/setup/')) return adapters.setup(req,res);
    if (adapters.setup && req.url === '/setup-capabilities') return json(200,{ available:req.headers.host==='localhost:3036' });
    if (adapters.saveTutorial && req.url==='/api/phase02/city/tutorial' && req.method==='POST') {
      if (req.headers.origin!==(adapters.shellOrigin || 'http://localhost:3036') || req.headers['content-type']!=='application/json')
        return json(403,{saved:false});
      const gate=await authorize(req,'city');
      if(!gate.allowed)return json(403,{saved:false});
      try {
        const chunks=[];let size=0;
        for await(const chunk of req){size+=chunk.length;if(size>2048)return json(413,{saved:false});chunks.push(chunk);}
        const saved=await adapters.saveTutorial(gate.passportId,JSON.parse(Buffer.concat(chunks).toString()));
        return json(saved?200:409,{saved});
      } catch {return json(400,{saved:false});}
    }
    if (req.method !== 'GET') return json(405, { error: 'read_only' });
    if (req.url==='/city' || req.url==='/api/phase02/city/session' || req.url.startsWith('/city-app/')) {
      try { return await require('./city-shell.cjs').cityRoute(req,res,authorize,adapters); }
      catch { return json(503,{state:'error',roles:[]}); }
    }
    if(req.url==='/api/phase02/pay/history' && adapters.orders){
      try {
        const gate=await authorize(req,'pay');
        if(!gate.allowed)return json(403,{error:'membership_required'});
        const orders=await adapters.orders(gate.uid,gate.passportId);
        const latest=await authorize(req,'pay');
        if(!latest.allowed||latest.uid!==gate.uid||latest.passportId!==gate.passportId)return json(403,{error:'session_changed'});
        return json(200,{orders});
      }catch{return json(503,{error:'history_unavailable'});}
    }
    if (req.url === '/catalog') return json(200, passCatalog());
    if (adapters.setup && req.url === '/webauthn.js') {
      const file = require('node:path').join(__dirname,'node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js');
      res.writeHead(200,{'Content-Type':'text/javascript'});
      require('node:fs').createReadStream(file).on('error',()=>res.destroy()).pipe(res);
      return;
    }
    if (!adapters.setup && req.url.split('?')[0] === '/setup.html') return json(404,{error:'unavailable'});
    if (serveSound(req, res) || serveWeb(req.url, res)) return;
    if (!['/city', '/passport', '/wallet', '/pay', '/wallet/outside'].includes(req.url))
      return json(404, { error: 'unknown_route' });
    if (req.url === '/wallet/outside' && adapters.ownerWallets) {
      const gate = await authorize(req, 'wallet/outside');
      if (!gate.allowed) return json(403, gate);
      try {
        const wallet = await adapters.ownerWallets(gate.passportId);
        const latest = await authorize(req, 'wallet/outside');
        if (!latest.allowed || latest.passportId !== gate.passportId) return json(403, { allowed: false, reason: 'session_changed' });
        return json(200, { allowed: true, wallet });
      } catch { return json(503, { allowed: false, reason: 'link_unverified' }); }
    }
    const result = await authorize(req, req.url.slice(1));
    return json(result.allowed ? 200 : 403, { fixture: true, allowed: result.allowed, reason: result.reason });
  });
}
if (require.main === module) createPreview().listen(3035, '127.0.0.1');
module.exports = { createPreview };
