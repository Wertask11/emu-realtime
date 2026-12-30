'use strict';
const {createHash}=require('node:crypto');
/* 本と知恵をみんなで共有する（2026-12-25 創業者「本と知恵を本番に共有して良い」「Emu の投稿は 219 件。City の本も 219 ないとおかしい。知恵カードの 43 も」）。決めるのはサーバー。
   - 本 = Emu for SchoolPark に届けられた公開の知識（posts）の全部。City には写しを作らない。Emu で消した・直した知識は、本棚でもそうなる。
   - 知恵 = 今の Emu の知恵カード（sp_wisdom）の全部 + City で「やってみた」を押した知恵（1 冊につき 1 人 1 つ）。
   - 水やり = 自分の知恵 1 つ（知恵カードも数える）で 1 回。水をやっても知恵は減らない。木はみんなで 1 本。
   - Unity へ渡すのは番号だけ（slot 1〜999・seed 0〜999）。題名・本文・名前は渡さない。
   - 読み取り: 一覧は onSnapshot で持ち、最初の 1 回のあとは変わった分だけ読む。30 分だれも使わなければやめる。
   画面へ SchoolPark ID・アドレス・uid は返さない。 */
const STATS='phase02_city_books', TRIES='phase02_city_tries', ME='phase02_city_wisdom', TREE='phase02_city_tree', FEEL=['できた','むずかしかった','発見があった'], SLOTS=999;
const sha=v=>createHash('sha256').update(v), tag=spid=>sha('city-wisdom:'+spid).digest('base64url').slice(0,22);
const ms=v=>v&&typeof v.toMillis==='function'?v.toMillis():Number(v)||0;
const day=t=>new Date(t+9*3600000).toISOString().slice(0,10);
const bad=(m,s=400)=>Object.assign(Error(m),{status:s});
const clean=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
const text=(v,n)=>String(v==null?'':v).slice(0,n);
const low=v=>String(v||'').toLowerCase();
const open=p=>!!p&&(p.visibility||'public')==='public'&&p.status!=='draft';

function feed(query,map) {
  let stop=null,rows=null,wait=null,used=0;
  const end=()=>{if(stop)stop();stop=rows=wait=null;};
  setInterval(()=>{if(stop&&Date.now()-used>30*60000)end();},60000).unref();
  return async()=>{
    used=Date.now(); if(rows) return rows;
    if(!wait) wait=new Promise((ok,ng)=>{const t=setTimeout(()=>ng(Error('LIBRARY_TIMEOUT')),15000);
      stop=query.onSnapshot(s=>{rows=map(s);clearTimeout(t);ok(rows);},e=>{clearTimeout(t);end();ng(e);});});
    try{return await wait;}catch(e){end();throw e;}
  };
}
// 今の Emu の公開の知識と知恵カード。読むだけ。本物の Firestore は onSnapshot に select を付けると断る（試験用データベースは通してしまう）ので付けない。画像は写しに入れない
function createLibrary(db) {
  const posts=feed(db.collection('posts'),s=>s.docs.filter(d=>open(d.data())).map(d=>{const p=d.data();
    return {id:d.id,title:text(p.title,160),body:text(p.body,5000),tags:[].concat(p.tags||[]).join(',').split(/[,、]/).map(x=>x.trim()).filter(Boolean).join(', ').slice(0,300),name:clean(p.displayName,30)||null,address:low(p.address),userId:text(p.userId,160),at:ms(p.createdAt)};})
    .sort((a,b)=>b.at-a.at||(a.id<b.id?-1:1)));
  const wisdom=feed(db.collection('sp_wisdom'),s=>s.docs.map(d=>{const w=d.data();
    return {id:d.id,from:text(w.fromPostId,80),fromTitle:text(w.fromPostTitle,120),knowledge:text(w.knowledge,200),experiment:text(w.experiment,200),insight:text(w.insight,200),quest:text(w.questTitle,200),name:clean(w.authorName,30)||null,author:low(w.author),at:ms(w.createdAt)};})
    .sort((a,b)=>b.at-a.at));
  return async()=>{const [p,w]=await Promise.all([posts(),wisdom()]);return {posts:p,wisdom:w};};
}
const kept=new WeakMap();
function store(db) {
  if(!kept.has(db)) kept.set(db,{library:createLibrary(db),
    stats:feed(db.collection(STATS),s=>new Map(s.docs.map(d=>[d.id,d.data()]))),
    tries:feed(db.collection(TRIES).orderBy('at','desc').limit(200),s=>s.docs.map(d=>d.data()).filter(c=>!c.hidden)),
    tree:feed(db.collection(TREE).doc('main'),d=>Number(d.data()?.gave)||0)});
  return kept.get(db);
}
/* 確認用（3443）だけ: 本番の Emu の本と知恵カードを読むだけで写し見る。試験用データベースの投稿は、自分が書いたものだけ足す（検査の跡を混ぜない） */
async function shelf(db,who,mirror) {
  const own=await store(db).library(); if(!mirror) return own;
  const ids=new Set(mirror.posts.map(p=>p.id));
  return {posts:own.posts.filter(p=>!ids.has(p.id)&&mine(who,p)).concat(mirror.posts).sort((a,b)=>b.at-a.at),wisdom:mirror.wisdom};
}
const has=(who,a)=>!!a&&(who.addresses||[]).some(x=>low(x)===a);
const mine=(who,p)=>(!!who.uid&&p.userId===who.uid)||has(who,p.address);
function slots(posts) {   // 同じ本はいつも同じ番号。重なったときだけ次の空きへ（古い本が先）
  const used=new Set();
  return new Map(posts.slice(0,SLOTS).reverse().map(({id})=>{const h=sha(id).digest(); let n=h.readUInt32BE(0)%SLOTS; while(used.has(n)) n=(n+1)%SLOTS; used.add(n); return [id,{slot:n+1,seed:h.readUInt32BE(4)%1000}];}));
}
const own=(who,lib,w)=>lib.wisdom.filter(c=>has(who,c.author)).length+(Number(w.wisdom)||0);
async function view(db,who,{mirror=null,v=''}={}) {
  const me=tag(who.spid), s=store(db);
  const [lib,stats,tries,tree,doc]=await Promise.all([shelf(db,who,mirror),s.stats(),s.tries(),s.tree(),db.collection(ME).doc(me).get()]);
  const w=doc.data()||{}, at=slots(lib.posts), ids=new Set(lib.posts.map(p=>p.id));
  const books=lib.posts.map(p=>{const st=stats.get(p.id)||{},t=w.tried?.[p.id];
    return {id:p.id,...(at.get(p.id)||{slot:0,seed:0}),title:p.title,body:p.body,tags:p.tags,name:p.name,mine:mine(who,p),at:p.at,tries:Number(st.tries)||0,days:st.days||{},tried:t?{k:t.k,line:t.line||'',at:t.at}:null};});
  const cards=lib.wisdom.map(c=>({card:true,title:c.fromTitle||c.quest,from:ids.has(c.from)?c.from:'',knowledge:c.knowledge,experiment:c.experiment,line:c.insight,name:c.name,mine:has(who,c.author),at:c.at}))
    .concat(tries.filter(c=>ids.has(c.post)).map(c=>({title:c.title,from:c.post,k:c.k,line:c.line||'',name:c.name||null,mine:c.by===me,at:c.at}))).sort((a,b)=>b.at-a.at);
  const out={books,cards,wisdom:own(who,lib,w),gave:Number(w.gave)||0,tree:Math.min(999,tree),totals:{books:books.length,cards:lib.wisdom.length}};
  out.v=sha(JSON.stringify(out)).digest('base64url').slice(0,22);
  return v&&v===out.v?{same:true,v}:out;
}
const until=async ok=>{for(let i=0;i<60&&!await ok();i++) await new Promise(r=>setTimeout(r,50));};   // いま書いた記録が一覧に届くまで少し待つ
async function tryIt(db,who,body,{mirror=null}={}) {
  const id=String(body?.id||''), k=String(body?.k||''), line=clean(body?.line,80), me=tag(who.spid), s=store(db);
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(id)||!FEEL.includes(k)) throw bad('bad_try');
  const book=(await shelf(db,who,mirror)).posts.find(p=>p.id===id); if(!book) throw bad('no_book',404);
  await s.stats(); await s.tries();
  const card=db.collection(TRIES).doc(id+'_'+me),stat=db.collection(STATS).doc(id),mineDoc=db.collection(ME).doc(me);
  const {first,count}=await db.runTransaction(async tx=>{
    const [st,m]=await Promise.all([tx.get(stat),tx.get(mineDoc)]), now=Date.now(), before=m.data()?.tried?.[id], n=Number(st.data()?.tries)||0;
    tx.set(card,{k,line,name:clean(who.name,30)||null,title:book.title,post:id,by:me,at:before?before.at:now},{merge:true});
    tx.set(mineDoc,{tried:{[id]:{k,line,at:before?before.at:now}},...(before?{}:{wisdom:(Number(m.data()?.wisdom)||0)+1})},{merge:true});
    if(before) return {first:false,count:n};
    const days={...(st.data()?.days||{})}, d=day(now); days[d]=(days[d]||0)+1;
    for(const x of Object.keys(days)) if(x<day(now-40*86400000)) delete days[x];   // グラフに要る分だけ残す（合計は tries）
    tx.set(stat,{tries:n+1,days}); return {first:true,count:n+1};
  });
  await until(async()=>(Number((await s.stats()).get(id)?.tries)||0)>=count&&(await s.tries()).some(c=>c.post===id&&c.by===me&&c.k===k&&(c.line||'')===line));
  return {...await view(db,who,{mirror}),first};
}
async function water(db,who,body,{mirror=null}={}) {
  const want=Math.max(1,Math.min(999,Math.trunc(Number(body?.n))||1)), s=store(db), lib=await shelf(db,who,mirror), mineDoc=db.collection(ME).doc(tag(who.spid)), tree=db.collection(TREE).doc('main');
  await s.tree();
  const {give,total}=await db.runTransaction(async tx=>{
    const [m,t]=await Promise.all([tx.get(mineDoc),tx.get(tree)]), w=m.data()||{}, give=Math.min(want,own(who,lib,w)-(Number(w.gave)||0));
    if(give<1) throw bad('no_water',409);
    const total=(Number(t.data()?.gave)||0)+give;
    tx.set(mineDoc,{gave:(Number(w.gave)||0)+give},{merge:true}); tx.set(tree,{gave:total},{merge:true}); return {give,total};
  });
  await until(async()=>await s.tree()>=total);
  return {...await view(db,who,{mirror}),watered:give};
}
/* 依頼が終わったかを確かめるための、この人の記録（city-world.cjs の proof だけが使う） */
async function facts(db,who,{mirror=null}={}) {
  const me=tag(who.spid), s=store(db), [lib,doc,tree]=await Promise.all([shelf(db,who,mirror),db.collection(ME).doc(me).get(),s.tree()]), w=doc.data()||{}, by=new Map(lib.posts.map(p=>[p.id,p]));
  const mineIds=lib.posts.filter(p=>mine(who,p)).map(p=>p.id);
  return {posts:lib.posts,isMine:p=>mine(who,p),gave:Number(w.gave)||0,tree,
    tried:Object.entries(w.tried||{}).map(([id,t])=>({id,k:t.k,line:t.line||'',at:Number(t.at)||0,book:by.get(id)||null})).filter(t=>t.book).sort((a,b)=>a.at-b.at),
    back:async()=>{const out=[];for(let i=0;i<mineIds.length&&i<600;i+=30)(await db.collection(TRIES).where('post','in',mineIds.slice(i,i+30)).get()).forEach(d=>{if(d.get('by')!==me)out.push({id:d.id,at:Number(d.get('at'))||0});});return out;}};
}
module.exports={view,tryIt,water,facts,createLibrary,watch:feed,open};
