'use strict';
const {createHash,randomBytes}=require('node:crypto');
/* City のアバター（2026-12-30 創業者「公式パスをアバターにしよう」「1・2・3の順に」の 3）。
   - 環境変数 SCHOOLPARK_CITY_AVATARS=on のときだけ動く。消せば、その場で誰も見えなくなる（City はそのまま）。
   - 姿は公式パスの絵。第二弾は、つないであるウォレットに持っている番号だけ（サーバーが Polygon で確かめる）。第一弾・第三弾は HEXA が預かっていてチェーンで読めないので、運営が /pass-orders で登録した姿だけ（2026-12-31 創業者「持ってないのにこの姿になれるやん」）。
     どれも無い人・選んでいない人は、住民の姿（p0）。入ったときから見える。
   - 位置は、近くの人の画面に出すためだけに使う。このサーバーのメモリに最後の 1 つだけを持ち、データベースにも記録にも書かない。離れたら消える。
   - 「隠す」を選んだ人の位置は、だれにも送らない。相手に渡すのは、その場かぎりの番号・表示名・姿・位置だけ。
   - つなぐには、City に入れる人だけが受け取る 1 回だけの券（30 秒）が要る。10 分ごとに切って、公式パスを確かめ直す。 */
const DOC='phase02_city_avatar', FIRST=Array.from({length:12},(_,i)=>'p1-'+(i+1)), SECOND=n=>'p2-'+n, THIRD=['p3','p3x'], PLAIN='p0', FIGURES='phase02_pass_figures',
  EMOTES=['wave','jump','nod','clap','laugh','love','good','party','wow','bow'];
const NEAR=60, MOST=20, LIMIT=80, TTL=10*60000;
const bad=(m,s=400)=>Object.assign(Error(m),{status:s}), tag=spid=>createHash('sha256').update('city-avatar:'+spid).digest('base64url').slice(0,22);
let conf={on:false,holding:null,url:'',origin:''};
const configure=v=>{conf={...conf,...v};}, tickets=new Map(), held=new Map(), people=new Map(), hiding=new Map(), sure=new Map();   // hiding: 「隠す」の最新の答え。sure: 第二弾を持っていると最後に確かめた時刻

async function seconds(who) {   // 持っている第二弾の番号。読めないときは null
  const me=tag(who.spid), k=held.get(me); if(k&&k.until>Date.now()) return k.ids;
  if(!conf.holding) return null;
  try {
    const ids=new Set(), list=(who.addresses||[]).filter(a=>/^0x[0-9a-fA-F]{40}$/.test(a)).slice(0,10);
    for(const got of await Promise.all(list.map(a=>conf.holding(a)))) for(const id of got) ids.add(Number(id));
    const out=[...ids].sort((a,b)=>a-b); if(held.size>2000) held.clear(); held.set(me,{ids:out,at:Date.now(),until:Date.now()+5*60000}); return out;
  } catch { return null; }
}
/* 運営が登録した、第一弾・第三弾の姿。記録はウォレットごと。サーバーだけが読み書きする */
const low=a=>String(a||'').toLowerCase();
async function figuresOf(db,who) {
  const list=[...new Set((who.addresses||[]).map(low).filter(a=>/^0x[0-9a-f]{40}$/.test(a)))].slice(0,10), out=new Set();
  for(const d of await Promise.all(list.map(a=>db.collection(FIGURES).doc(a).get()))) for(const s of (d.data()||{}).skins||[]) if(FIRST.includes(s)||THIRD.includes(s)) out.add(s);
  return [...FIRST,...THIRD].filter(s=>out.has(s));
}
async function setFigures(db,address,skins,by) {
  const a=low(address); if(!/^0x[0-9a-f]{40}$/.test(a)||!Array.isArray(skins)||skins.length>14||skins.some(s=>!FIRST.includes(s)&&!THIRD.includes(s))) throw bad('invalid_request');
  await db.collection(FIGURES).doc(a).set({skins:[...new Set(skins)],by:String(by||''),atMs:Date.now()});
}
async function avatar(db,who,b) {
  if(!conf.on) return {on:false};
  const ref=db.collection(DOC).doc(tag(who.spid)), [ids,given]=await Promise.all([seconds(who),figuresOf(db,who)]); let v=(await ref.get()).data()||{};
  const mine=(ids||[]).map(SECOND), can=[...mine,...given,PLAIN];
  if(b&&(b.skin!==undefined||b.hide!==undefined)) {
    if(b.skin!==undefined&&!can.includes(b.skin)) throw bad('bad_skin');
    if(b.hide!==undefined&&typeof b.hide!=='boolean') throw bad('bad_skin');
    v={skin:b.skin!==undefined?b.skin:v.skin||'',hide:b.hide!==undefined?b.hide:!!v.hide,at:Date.now()};
    /* 隠すのは、保存を待たずにその場で効かせる。前に渡した券でつないでも、隠れたまま（2026-12-31 第二回監査） */
    if(hiding.size>5000) hiding.clear(); if(v.hide) { hiding.set(tag(who.spid),true); for(const p of people.values()) if(p.tag===tag(who.spid)) p.hide=true; }
    await ref.set(v); hiding.set(tag(who.spid),v.hide);
  }
  // 手放した第二弾の姿は使えない。確かめられないときは、1 時間以内に持っていると確かめた姿だけをそのまま使い、それ以外は確かめられるまで出さない
  let skin=v.skin||'', wait=false; if(/^p[13]/.test(skin)&&!given.includes(skin)) skin=''; if(sure.size>5000) sure.clear();
  if(skin.startsWith('p2-')) { const k=tag(who.spid)+skin; if(ids) { if(mine.includes(skin)) sure.set(k,held.get(tag(who.spid))?.at||0); else { sure.delete(k); skin=''; } } else if(!(sure.get(k)>Date.now()-3600000)) { skin=''; wait=true; } } if(!skin) skin=wait?PLAIN:mine[0]||given[0]||PLAIN;
  const out={on:true,skin,hide:hiding.has(tag(who.spid))?hiding.get(tag(who.spid)):!!v.hide,skins:can,...(wait?{wait}:{}),...(v.at?{}:{first:true})};
  for(const p of people.values()) if(p.tag===tag(who.spid)) { if(p.skin!==skin) { p.skin=skin; p.look=key(); } p.hide=out.hide; }
  if(b&&b.join===true) {
    for(const [t,x] of tickets) if(x.until<Date.now()) tickets.delete(t);
    if(tickets.size>1000) tickets.clear();
    const t=randomBytes(24).toString('base64url'); tickets.set(t,{tag:tag(who.spid),name:who.name||null,skin,hide:out.hide,until:Date.now()+30000}); out.ticket=t; out.url=conf.url;
  }
  return out;
}
const key=()=>{let s=''; while(s.length<9) s+=randomBytes(9).toString('base64').toLowerCase().replace(/[^a-z0-9]/g,''); return s.slice(0,9);};
const num=(v,m)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=m;

function tell() {   // 1 秒ごと。それぞれの人に、近くの人だけを送る
  const now=Date.now();
  for(const [ws,p] of people) {
    if(now-p.from>TTL||!conf.on) { end(ws,4001); continue; }
    if(!p.p) continue;
    const near=[]; for(const [o,q] of people) if(o!==ws&&q.tag!==p.tag&&q.p&&!q.hide&&q.skin) { const d=Math.hypot(q.p[0]-p.p[0],q.p[1]-p.p[1],q.p[2]-p.p[2]); if(d<=NEAR) near.push([d,q]); }
    near.sort((a,b)=>a[0]-b[0]); near.length=Math.min(near.length,MOST);
    if(!near.length&&!p.had) continue; p.had=near.length;
    const s={}; for(const [,q] of near) if(!p.told.has(q.look)) { p.told.add(q.look); s[q.look]={n:q.name,s:q.skin}; } if(p.told.size>500) p.told.clear();
    ws.send(JSON.stringify({l:near.map(([,q])=>({k:q.look,p:q.p,r:q.r,m:q.m,e:q.e,c:q.c})),...(Object.keys(s).length?{s}:{})}));
  }
}
/* 終わりの合図。本番では、途中の中継が「切る」の合図を約20秒おくらせる（番号も届かない）。だから先に文字で知らせて、すぐ切る */
function end(ws,code) {
  people.delete(ws); if(ws.readyState!==1) return;
  try { ws.send(JSON.stringify({x:code})); } catch {} ws.close(code); setTimeout(()=>ws.terminate(),2000).unref();
}
let timer=null, beat=null;
function attach(server) {
  if(!conf.on) return false;
  const {WebSocketServer}=require('./deps.cjs').dep('ws'), wss=new WebSocketServer({noServer:true,maxPayload:512,perMessageDeflate:false});
  server.on('upgrade',(req,socket,head)=>{
    if(String(req.url).split('?')[0]!=='/city-live') return;   // ほかの通信（広場のチャット）には触らない
    if(!conf.on||req.headers.origin!==conf.origin||people.size>=LIMIT) { socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return socket.destroy(); }
    wss.handleUpgrade(req,socket,head,join);
  });
  timer=timer||setInterval(tell,1000); timer.unref();
  beat=beat||setInterval(()=>{for(const [ws,p] of people) { if(!p.ok) { ws.terminate(); continue; } p.ok=false; ws.ping(); }},25000); beat.unref();
  return true;
}
function join(ws) {
  let p=null; const late=setTimeout(()=>{if(!p) end(ws,4003);},5000);
  ws.on('error',()=>{}); ws.on('close',()=>{clearTimeout(late); people.delete(ws);}); ws.on('pong',()=>{if(p) p.ok=true;});
  let n=0,win=0;
  ws.on('message',raw=>{
    if(ws.readyState!==1) return; const now=Date.now(); if(now-win>1000) { win=now; n=0; } if(++n>10) return end(ws,4008);
    let m; try { m=JSON.parse(raw); } catch { return end(ws,4000); }
    if(!p) {
      const t=m&&typeof m.t==='string'?tickets.get(m.t):null; if(t) tickets.delete(m.t);
      if(!t||t.until<now) return end(ws,4003);
      for(const [o,q] of people) if(q.tag===t.tag) end(o,4009);   // 同じ人は 1 つだけ（あとから開いた画面）
      p={tag:t.tag,name:t.name,skin:t.skin,hide:hiding.has(t.tag)?hiding.get(t.tag):t.hide,look:key(),p:null,r:0,m:0,e:'',c:0,from:now,ok:true,told:new Set(),had:0,last:0}; people.set(ws,p); return;
    }
    if(!m||typeof m!=='object') return;
    if(Array.isArray(m.p)&&m.p.length===3&&m.p.every(v=>num(v,5000))&&num(m.r,3600)) { p.p=m.p.map(v=>Math.round(v*100)/100); p.r=Math.round(m.r); p.m=m.m?1:0; }
    if(EMOTES.includes(m.e)&&now-p.last>1000) { p.last=now; p.e=m.e; p.c=(p.c+1)%1000; }
  });
}
module.exports={configure,avatar,attach,setFigures,FIRST,THIRD,FIGURES,_people:people,_forget:()=>held.clear(),_conf:()=>conf};
