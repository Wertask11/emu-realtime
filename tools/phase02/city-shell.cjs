'use strict';
const { readFileSync } = require('node:fs');
const path = require('node:path');

function bridgeState(reason) {
  if (['login_required','session_changed'].includes(reason)) return 'expired';
  if (['pass_absent','pass_revoked','kyc_revoked'].includes(reason)) return 'revoked';
  if (reason==='kyc_pending') return 'checking';
  return 'error';
}
// The reviewed integration build will supply an immutable manifest/asset reader.
// A child is never served when the server has no such build.
async function cityRoute(req,res,authorize,adapters) {
  const send=(status,type,body,extra={})=>{
    const headers={'Content-Type':type,'Cache-Control':extra.cache||'no-store','X-Content-Type-Options':'nosniff'};
    // The shipped Unity page loads its framework from a blob URL. A script-src
    // without blob: stops startup at 90%, after the downloads finish.
    if(extra.csp!==false) headers['Content-Security-Policy']=extra.csp||"default-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'";
    if(body!=null) headers['Content-Length']=Buffer.byteLength(body);
    if(extra.encoding) headers['Content-Encoding']=extra.encoding;
    if(extra.referrer) headers['Referrer-Policy']=extra.referrer;
    if(extra.robots) headers['X-Robots-Tag']=extra.robots;
    res.writeHead(status,headers);
    res.end(body);
  };
  const build=adapters.integrationBuild;
  const asset=build?.assets.get(req.url);
  // The shipped child page stops itself before the loader. Fixture children stay denied.
  if(asset?.serveDirect && req.url==='/city-app/index.html' && req.headers['sec-fetch-dest']!=='iframe')
    return send(200,asset.type,asset.body,asset);
  const gate=await authorize(req,'city');
  const endpoint=req.url==='/api/phase02/city/session';
  if(!gate.allowed) return send(403,'application/json',JSON.stringify({allowed:false,state:bridgeState(gate.reason),roles:[],reason:gate.reason}));
  if(!build) return send(503,'application/json',JSON.stringify({allowed:false,state:'error',roles:[],reason:'build_pending'}));
  if(endpoint) {
    const expiresInSec=Math.min(60,Math.floor((gate.expiresAt-Date.now())/1000));
    if(!(expiresInSec>0)) return send(403,'application/json',JSON.stringify({state:'expired',roles:[]}));
    const info=await adapters.tutorialInfo?.(gate.passportId);
    const developer=(await adapters.developerRole?.(gate.uid))===true;
    return send(200,'application/json',JSON.stringify({state:'entered',roles:developer?['developer']:[],expiresInSec,
      firstVisit:info?.firstVisit===true,...(info?.step?{tutorialStep:info.step}:{}),build:build.id,stationIds:build.stationIds||[]}));
  }
  if(req.url==='/city') return send(200,'text/html; charset=utf-8',(t=>adapters.live?t.replace('<html ','<html data-live="1" '):t)(readFileSync(path.join(__dirname,'city-shell.html'),'utf8')),
    {csp:`default-src 'self'; connect-src 'self' https://wttr.in https://emu-inquiry-os.onrender.com${adapters.liveUrl?' '+new URL(adapters.liveUrl).origin:''}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self' ${adapters.live?'':`${adapters.emuOrigin||'https://localhost:'+(Number(adapters.emuPort)||3444)} `}https://www.youtube-nocookie.com; frame-ancestors 'self'; object-src 'none'; base-uri 'none'`});
  if(!asset) return send(404,'text/plain','Not found');
  if(req.url==='/city-app/index.html' && req.headers['sec-fetch-dest']!=='iframe' && !asset.serveDirect)
    return send(403,'text/plain; charset=utf-8','SchoolParkの入口から開いてください。');
  const tag=asset.etag;
  if(tag && String(req.headers['if-none-match']||'').split(',').some(x=>x.trim().replace(/^W\//,'')===tag)) { res.writeHead(304,{ETag:tag,'Cache-Control':asset.cache||'no-store'}); return res.end(); }
  if(tag) res.setHeader('ETag',tag);
  send(200,asset.type,asset.body,asset);
}
module.exports={cityRoute};
