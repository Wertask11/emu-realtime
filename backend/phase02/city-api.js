'use strict';
/* 本番の City の中の機能の受け口。中身は tools/phase02/city-actions.cjs（確認用の 3443 と同じ）。
   - City に入れる人（公式パスを確かめた人）だけが使える。毎回サーバーが確かめる。
   - 大階段で催しを始められるのは運営（オーナー）だけ（2026-12-25 創業者「当面俺だけ」）。
   - 読み込みに失敗しても、この受け口だけを止め、Emu は止めない。 */
const ROUTES={'GET /city/fukuoka':'fukuoka','POST /city/fukuoka':'fukuoka','GET /city/feed':'feed','POST /city/cheer':'cheer','GET /city/stage':'stage','POST /city/stage':'stage','POST /quests':'quest','POST /quest':'quest',
  'GET /city/books':'books','POST /city/books/try':'book-try','POST /city/tree':'tree-water','POST /city/note':'note','POST /city/meet':'meet','POST /city/avatar':'avatar',
  'GET /city/chat':'chat','POST /city/chat':'chat','GET /city/deeds':'deeds'};
function createCityApi({db,authorize,person,rateLimit,load=()=>require('../../tools/phase02/city-actions.cjs'),log=console}) {
  const router=require('express').Router(), people=new Map(), pass=(q,r,n)=>n();
  const limits={GET:rateLimit?rateLimit({windowMs:60_000,max:90,key:'city-read'}):pass,POST:rateLimit?rateLimit({windowMs:60_000,max:60,key:'city-write'}):pass};
  async function whoIs(gate) {   // 名前・ウォレット・運営かどうか。1 分だけ覚える（ログと大階段は何秒かおきに読むため）
    const key=gate.uid+'|'+gate.passportId, kept=people.get(key); if(kept&&kept.until>Date.now()) return kept.who;
    const who={...await person(gate.uid,gate.passportId),uid:gate.uid,spid:gate.passportId};
    if(people.size>5000) people.clear(); people.set(key,{who,until:Date.now()+60_000}); return who;
  }
  async function handle(req,res,op) {
    res.set('Cache-Control','no-store');
    if(!db) return res.status(503).json({error:'CITY_UNAVAILABLE'});
    const post=req.method==='POST';
    if(post&&!req.is('application/json')) return res.status(400).json({error:'invalid_request'});   // ほかのサイトのフォームから送れない
    try {
      const gate=await authorize(req,'city');
      if(!gate.allowed) return res.status(gate.reason==='verification_unavailable'?503:gate.reason==='login_required'||gate.reason==='session_changed'?401:403).json({error:gate.reason});
      const who=await whoIs(gate), body=post&&req.path!=='/quests'?req.body:null;
      if(post&&req.path!=='/quests'&&(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>4096)) return res.status(400).json({error:'invalid_request'});
      const name=op==='stage'&&!post&&req.query.watch==='1'?'stage-watch':op, state=await load().run(db,name,who,body,{strict:true,v:String(req.query.v||'').slice(0,40)});
      return res.json(op==='quest'?{state}:state);
    } catch(error) {
      const rule=/^[a-z_]{3,40}$/.test(error.message||'');   // 決まりで断ったもの（quest-rules は番号なしで投げる）
      const status=[400,403,404,409,429].includes(error.status)?error.status:op==='quest'&&rule?409:503;
      if(status===503) log.error('City の受け口:',op,error.message);
      return res.status(status).json({error:status===503?'CITY_UNAVAILABLE':error.message});
    }
  }
  for(const [route,op] of Object.entries(ROUTES)) {const [method,path]=route.split(' '); router[method.toLowerCase()](path,limits[method],(q,r)=>handle(q,r,op));}
  return router;
}
module.exports={createCityApi,ROUTES};
