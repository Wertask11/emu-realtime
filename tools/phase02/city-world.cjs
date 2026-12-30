'use strict';
const {createHash}=require('node:crypto');
// Test database (Firestore emulator) only. Two things for the City, decided by the server and never by the browser or Unity:
//  1. Resident requests are proved from records of Emu for SchoolPark and the City made after the request was accepted (quest-rules PROOF).
//  2. The City log (lower left): arrivals, Emu posts and finished requests, with reactions. No places are kept or shown.
const LOG='phase02_city_log', CHEERS='phase02_city_cheers', ID=/^(?:in|quest|post|note|water)-[A-Za-z0-9_.:-]{1,160}$/;
const tag=spid=>createHash('sha256').update('city-log:'+spid).digest('base64url').slice(0,22);   // ids never carry a SchoolPark ID
const ms=v=>v&&typeof v.toMillis==='function'?v.toMillis():Number(v)||0;
const mineOf=who=>[...new Set((who.addresses||[]).filter(a=>typeof a==='string'&&a).flatMap(a=>[a,a.toLowerCase()]))].slice(0,10);
const own=(who,d)=>(who.uid&&d.get('userId')===who.uid)||mineOf(who).includes(String(d.get('address')||''))||mineOf(who).includes(String(d.get('address')||'').toLowerCase());

async function myPosts(db,who) {
  const seen=new Map(), mine=mineOf(who);
  if(who.uid) (await db.collection('posts').where('userId','==',who.uid).limit(300).get()).forEach(d=>seen.set(d.id,d));
  if(mine.length) (await db.collection('posts').where('address','in',mine).limit(300).get()).forEach(d=>seen.set(d.id,d));
  return [...seen.values()];
}
// Posts by someone else that this person marked "役に立った"
async function goods(db,who) {
  const seen=new Set();
  for(const a of mineOf(who)) (await db.collection('posts').where('goodUsers','array-contains',a).limit(500).get()).forEach(d=>{ if(!own(who,d)) seen.add(d.id); });
  return seen.size;
}
const tags=d=>[].concat(d.get('tags')||[]).join(',').split(/[,、]/).map(t=>t.trim()).filter(Boolean);
const shown=d=>(d.get('visibility')||'public')==='public'&&d.get('status')!=='draft';
const jst=at=>new Date(at+9*3600000), today=at=>jst(at).toISOString().slice(0,10).replace(/-/g,'');
const no=m=>Object.assign(Error(m),{status:409});
// Everything a request can be proved with. Each value is read at most once per call.
function records(db,who,mirror) {
  const kept={}, once=(k,f)=>()=>kept[k]||(kept[k]=f());
  const r={
    books:once('books',()=>require('./city-books.cjs').facts(db,who,{mirror})),
    posts:once('posts',async()=>(await myPosts(db,who)).filter(shown).map(d=>({id:d.id,at:ms(d.get('createdAt')),tags:tags(d),title:String(d.get('title')||''),body:String(d.get('body')||'')})).sort((a,b)=>a.at-b.at)),
    good:once('good',()=>goods(db,who)),
    cheer:once('cheer',async()=>{ const mine=new Set((await r.posts()).map(p=>'post-'+p.id)), me=tag(who.spid); return (await db.collection(CHEERS).where('by','array-contains',who.spid).limit(1000).get()).docs.filter(d=>!mine.has(d.id)&&!d.id.startsWith('in-'+me)&&!d.id.startsWith('quest-'+me)).length; }),
    water:async()=>(await r.books()).gave, tree:async()=>(await r.books()).tree,
    back:once('back',async()=>(await r.books()).back()),
    emu:once('emu',async()=>{ const ids=mineOf(who), out=[]; if(!ids.length) return out; const qs=await db.collection('sp_quests').select().limit(300).get();
      for(const c of await Promise.all(qs.docs.flatMap(q=>ids.map(a=>q.ref.collection('commits').doc(a).get().then(d=>({q:q.id,d})))))) if(c.d.exists&&c.d.get('approved')===true) out.push({id:c.q,at:ms(c.d.get('lastApprovedAt')||c.d.get('approvedAt'))}); return out; })
  };
  return r;
}
const COUNT=['good','cheer','water','tree'];   // no time on the record: remember the number at the start
const night=at=>{const h=jst(at).getUTCHours();return h>=16||h<4;};
const fits=(n,t,isMine)=>(!n.k||t.k===n.k)&&(!n.line||!!t.line)&&(!n.others||!isMine(t.book))&&(!n.own||isMine(t.book))&&(!n.old||(t.book.at&&t.at-t.book.at>=n.old*86400000))&&(!n.night||night(t.at))&&(!n.themes||t.book.tags.split(',').some(x=>n.themes.includes(x.trim())));

async function start(rules,id,r,time) {
  const t=rules.terms(id,time), on={at:Date.now(),time,base:{}};
  for(const n of t.need) {
    if(COUNT.includes(n.kind)) on.base[n.kind]=await r[n.kind]();
    if(n.kind==='find') {   // 冷蔵庫くんがかくれる本は、サーバーが選ぶ。画面へは手がかりだけを返す
      const {posts,isMine,tried}=await r.books(), did=new Set(tried.map(x=>x.id)), free=posts.filter(p=>!isMine(p)&&!did.has(p.id)&&p.title&&p.tags);
      if(free.length<n.n) throw no('no_hiding');
      const {randomInt}=require('node:crypto'); on.pick=[]; on.hints=[];
      while(on.pick.length<n.n) { const p=free.splice(randomInt(free.length),1)[0], c=[...p.title]; on.pick.push(p.id); on.hints.push('テーマ「'+p.tags.split(',')[0].trim()+'」の本。題名は「'+c.slice(0,n.easy?4:2).join('')+'」ではじまる'+c.length+'文字'); }
    }
  }
  return on;
}
// How far each part is. take: record ids used by this request. have/need are shown to the person.
async function measure(rules,id,on,used,r) {
  const t=rules.terms(id,on.time), out={steps:[],take:[],spend:{},level:0}, gone=new Set(used||[]);
  for(const n of t.need) {
    const want=n.levels?n.levels[0]:n.n; let have=0, ids=[];
    if(COUNT.includes(n.kind)) { have=Math.max(0,await r[n.kind]()-(Number(on.base[n.kind])||0)); if(n.levels) out.level=n.levels.filter(x=>have>=x).length; if(n.kind!=='tree') out.spend[n.kind]=n.levels?0:n.n; }
    else if(n.kind==='try') {
      const {tried,isMine}=await r.books(); ids=tried.filter(x=>x.at>on.at&&!gone.has('try-'+x.id)&&fits(n,x,isMine));
      have=ids.length; if(n.kinds&&have>=n.n) { const first=[]; for(const x of ids) if(!first.some(y=>y.k===x.k)) first.push(x); if(first.length<n.kinds) have=n.n-1; else ids=first.slice(0,n.kinds).concat(ids.filter(x=>!first.slice(0,n.kinds).includes(x))); }
      ids=ids.map(x=>'try-'+x.id);
    }
    else if(n.kind==='find') { const did=new Set((await r.books()).tried.filter(x=>x.at>on.at&&!gone.has('try-'+x.id)).map(x=>x.id)); ids=on.pick.filter(x=>did.has(x)).map(x=>'try-'+x); have=ids.length; }
    else if(n.kind==='post') { ids=(await r.posts()).filter(p=>p.at>on.at&&!gone.has('post-'+p.id)&&(!n.theme||p.tags.includes(n.theme))&&(!n.tags||new Set(p.tags).size>=n.tags)&&(!n.chars||[...p.body.trim()].length>=n.chars)&&(!n.ask||/[?？]/.test(p.title))).map(p=>'post-'+p.id); have=ids.length; }
    else if(n.kind==='back') { ids=(await r.back()).filter(x=>x.at>on.at&&!gone.has('back-'+x.id)).map(x=>'back-'+x.id); have=ids.length; }
    else if(n.kind==='emu') { ids=(await r.emu()).filter(x=>x.at>on.at&&!gone.has('emu-'+x.id)).map(x=>'emu-'+x.id); have=ids.length; }
    else if(n.kind==='days') have=await r.days(on.at);
    out.steps.push({have:Math.min(have,n.levels?n.levels[n.levels.length-1]:want),need:n.levels?n.levels[n.levels.length-1]:want,ok:have>=want}); out.take.push(...ids.slice(0,n.n));
  }
  out.ok=out.steps.every(x=>x.ok); return out;
}
function reader(db,who,mirror) {
  const r=records(db,who,mirror);
  r.days=async at=>{ const me=tag(who.spid), from=today(at), days=[]; for(let i=0;i<60;i++) { const d=today(Date.now()-i*86400000); if(d<=from) break; days.push(db.collection(LOG).doc(`in-${me}-${d}`)); } return days.length?(await db.getAll(...days)).filter(d=>d.exists).length:0; };
  return r;
}

// accept: the starting point to remember. finish: what is used up, or false when the records are not there yet.
async function proof(db,rules,current,what,id,who,{time='morning',level=0,mirror=null}={}) {
  if(!Object.hasOwn(rules.PROOF,id)||(what!=='accept'&&what!=='finish')) return undefined;
  const r=reader(db,who,mirror);
  if(what==='accept') return start(rules,id,r,time);
  const on=current&&current.on&&current.on[id]; if(!on||!on.base) return false;
  const m=await measure(rules,id,on,current.used,r); if(!m.ok) return false;
  const lv=rules.terms(id,on.time).need.find(n=>n.levels); if(lv) { if(!lv.levels[level-1]||m.level<level) return false; m.spend.water=lv.levels[level-1]; }
  return {take:m.take,spend:m.spend,seen:JSON.stringify(on.base)};
}
// What the person sees: how far each accepted request is. Which books hide the fridge stays on the server.
async function progress(db,rules,state,who,mirror) {
  const on={}, r=reader(db,who,mirror);
  for(const [id,o] of Object.entries(state.on||{})) if(o&&o.base&&rules.PROOF[id]) {   // 前の形（基準がない）の依頼は、受け直してもらう
    const m=await measure(rules,id,o,state.used,r).catch(()=>null); on[id]={at:o.at,time:o.time,...(o.hints?{hints:o.hints}:{}),...(m?{steps:m.steps,ok:m.ok,...(m.level?{level:m.level}:{})}:{})};
  }
  const {used,...rest}=state; return {...rest,on};
}

async function logQuest(db,who,q) {
  const at=Date.now();
  await db.collection(LOG).doc(`quest-${tag(who.spid)}-${q.id}`).set({kind:'quest',spid:who.spid,name:who.name||null,resident:q.who.displayName,title:q.title,at});
}

/* 読み取りの節約（2026-12-30）: ログは 1 人 20 秒ごとに読みに来る。毎回データベースを読むと 1 人 1 時間で約 9000 件になり、数人いるだけで無料の枠（1 日 5 万件）を超える。
   一覧は変わった分だけ読む形（onSnapshot）で全員が分け合い、拍手の数はこのサーバーが覚える（サーバーは 1 台。拍手はここでしか変わらない） */
const shelves=new WeakMap(), came=new Set();
function shelf(db) {
  if(!shelves.has(db)) { const {watch,open}=require('./city-books.cjs'); shelves.set(db,{cheers:new Map(),
    logs:watch(db.collection(LOG).orderBy('at','desc').limit(20),s=>s.docs),
    posts:watch(db.collection('posts').orderBy('createdAt','desc').limit(20),s=>s.docs.filter(d=>open(d.data())).slice(0,10))}); }   // 公開していない知識・下書きの題名は出さない
  return shelves.get(db);
}
// 書いたばかりの行が、一覧に届くまで少し待つ（長くても 1.5 秒。届かなくても続ける）
async function settle(db,id,at) {
  for(let i=0;i<30;i++) { if((await shelf(db).logs()).some(d=>d.id===id&&d.get('at')>=at)) return; await new Promise(r=>setTimeout(r,50)); }
}
async function feed(db,who) {
  const day=new Date(Date.now()+9*3600000).toISOString().slice(0,10).replace(/-/g,''), arrive=db.collection(LOG).doc(`in-${tag(who.spid)}-${day}`);
  if(!came.has(arrive.id)) {
    await db.runTransaction(async tx=>{ if(!(await tx.get(arrive)).exists) tx.set(arrive,{kind:'in',spid:who.spid,name:who.name||null,at:Date.now()}); });
    if(came.size>5000) came.clear(); came.add(arrive.id); await settle(db,arrive.id,0);
  }
  const s=shelf(db), [logs,posts]=await Promise.all([s.logs(),s.posts()]);
  const items=[];
  logs.forEach(d=>{ const x=d.data(); items.push({id:d.id,kind:x.kind,mine:x.spid===who.spid,name:x.name||null,at:x.at,...(x.kind==='quest'?{resident:x.resident,title:x.title}:x.kind==='note'?{text:x.text}:x.kind==='water'?{n:Number(x.n)||1}:{})}); });
  posts.forEach(d=>items.push({id:`post-${d.id}`,kind:'post',mine:own(who,d),name:d.get('displayName')||null,title:String(d.get('title')||'').slice(0,60),at:ms(d.get('createdAt'))}));
  items.sort((a,b)=>b.at-a.at); items.splice(20);
  const need=items.filter(i=>!s.cheers.has(i.id));
  if(need.length) (await db.getAll(...need.map(i=>db.collection(CHEERS).doc(i.id)))).forEach((c,k)=>s.cheers.set(need[k].id,c.exists?c.get('by')||[]:[]));
  if(s.cheers.size>500) for(const id of s.cheers.keys()) if(!items.some(i=>i.id===id)) s.cheers.delete(id);
  items.forEach(i=>{ const by=s.cheers.get(i.id)||[]; i.cheers=by.length; i.cheered=by.includes(who.spid); });
  return {items};
}

async function cheer(db,who,id) {
  if(typeof id!=='string'||!ID.test(id)) throw Object.assign(Error('invalid_item'),{status:400});
  const ref=db.collection(CHEERS).doc(id);
  return db.runTransaction(async tx=>{
    const by=((await tx.get(ref)).get?.('by'))||[], on=!by.includes(who.spid), next=on?[...by,who.spid].slice(-500):by.filter(s=>s!==who.spid);
    tx.set(ref,{by:next}); return {id,cheers:next.length,cheered:on,by:next};
  }).then(({by,...v})=>{ shelf(db).cheers.set(id,by); return v; });
}
module.exports={proof,progress,logQuest,feed,cheer,settle};
