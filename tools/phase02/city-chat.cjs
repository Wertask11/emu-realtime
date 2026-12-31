'use strict';
const {createHash,randomBytes}=require('node:crypto');
/* オープンチャット（2026-12-31 創業者「自由に書けるようにして(OpenChatだから)」）。公式パスを確かめた人だけが読める・書ける。
   - 文は、このサーバーのメモリに新しい 100 件を持ち、書いたときだけデータベースに残す（読むたびにデータベースを読まない）。
   - 連絡先（リンク・メール・電話番号・ID・アドレス）と、人を傷つける言葉は送れない。3 秒に 1 回、1 分に 10 回まで。
   - 自分の文は消せる。ほかの人の文は報告できる。2 人が報告した文は、運営が見るまで隠す。運営は、消す・戻す・その人を止めることができる。
   画面へ SchoolPark ID・アドレス・uid は返さない。 */
const CHAT='phase02_city_chat', MUTE='phase02_city_chat_mutes', KEEP=100, MAX=200, HIDE_AT=2;
const bad=(m,s=400)=>Object.assign(Error(m),{status:s});
const tag=spid=>createHash('sha256').update('city-chat:'+spid).digest('base64url').slice(0,22);
const clean=v=>typeof v==='string'?v.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/[ \t]+/g,' ').replace(/\n{2,}/g,'\n').trim():'';
const CONTACT=[/https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|jp|app|io|me|gg|ly|link|site|dev|info|biz|xyz|tv|cc)\b/i,/\S@\S+\.\S/,/(?:\d[\s\-‐-―ー−.()]*){10,}/,/0x[0-9a-f]{20,}/i,/SP(?:-[0-9A-Z]{4}){3,4}/i];
const RUDE=/死ね|氏ね|しね(?:よ|や|$|[!！。])|殺す|殺して|ころすぞ|消えろ|自殺しろ|キチガイ|ガイジ|レイプ|セックス|まんこ|ちんこ|\bfuck|\bnigg|\bkill you/i;
function check(raw) {
  const text=clean(raw), flat=text.normalize('NFKC');
  if(!text) throw bad('empty'); if([...text].length>MAX) throw bad('too_long');
  if(CONTACT.some(r=>r.test(flat))) throw bad('no_contact');
  if(RUDE.test(flat)||RUDE.test(flat.replace(/\s/g,''))) throw bad('no_rude');
  return text;
}
const rooms=new WeakMap(), sent=new Map();
const row=d=>{const v=d.data();return {id:d.id,spid:v.spid,name:v.name||null,text:String(v.text||''),at:Number(v.at)||0,by:Array.isArray(v.by)?v.by:[],hidden:v.hidden===true,ok:v.ok===true};};
async function room(db,now=Date.now()) {
  let r=rooms.get(db);
  if(!r) { r={rev:0,boot:randomBytes(4).toString('hex'),list:[],mutes:new Set(),next:0,ready:null}; rooms.set(db,r); }
  if(!r.ready) r.ready=Promise.all([db.collection(CHAT).orderBy('at','desc').limit(KEEP).get(),db.collection(MUTE).limit(500).get()]).then(([a,m])=>{r.list=a.docs.map(row).reverse();r.mutes=new Set(m.docs.map(d=>d.id));r.next=now+30000;r.rev++;}).catch(e=>{r.ready=null;throw e;});
  await r.ready;
  if(now>=r.next) {   // 入れ替え中の、もう 1 台のサーバーに届いた分を取りこぼさない（30 秒に 1 回、新しい分だけ）
    r.next=now+30000; const from=r.list.length?r.list[r.list.length-1].at:0;
    await db.collection(CHAT).where('at','>',from).orderBy('at').limit(50).get().then(q=>q.docs.map(row).forEach(m=>add(r,m)),()=>{});
  }
  return r;
}
function add(r,m) { if(r.list.some(x=>x.id===m.id)) return; r.list.push(m); r.list.sort((a,b)=>a.at-b.at); if(r.list.length>KEEP) r.list.splice(0,r.list.length-KEEP); r.rev++; }
function show(r,who) {
  const me=tag(who.spid), list=r.list.filter(m=>!m.hidden||who.owner||m.spid===who.spid).map(m=>({id:m.id,name:m.name,text:m.text,at:m.at,...(m.spid===who.spid?{mine:true}:{}),...(m.hidden?{hidden:true}:{}),...(m.by.includes(me)?{told:true}:{}),...(who.owner?{reports:m.by.length,...(r.mutes.has(tag(m.spid))?{stopped:true}:{})}:{})}));
  return {rev:r.boot+'-'+r.rev,list,owner:who.owner===true,stopped:r.mutes.has(me),max:MAX};
}
async function view(db,who,v='') { const r=await room(db), rev=r.boot+'-'+r.rev; return v&&v===rev?{rev,same:true}:show(r,who); }
async function act(db,who,b) {
  const r=await room(db), me=tag(who.spid), now=Date.now(), col=db.collection(CHAT), what=['report','remove','restore','stop','unstop'].find(k=>typeof b?.[k]==='string');
  if(!what) {
    if(r.mutes.has(me)) throw bad('stopped',403);
    const text=check(b&&b.text), log=(sent.get(me)||[]).filter(t=>now-t<60000);
    if(log.length&&now-log[log.length-1]<3000||log.length>=10) throw bad('too_fast',429);
    if(sent.size>5000) sent.clear(); sent.set(me,[...log,now]);
    const id=randomBytes(15).toString('base64url'), v={spid:who.spid,name:who.name||null,text,at:now,by:[],hidden:false};
    try { await col.doc(id).set(v); } catch(e) { sent.set(me,log); throw e; }
    add(r,{id,...v,ok:false}); return show(r,who);
  }
  const m=r.list.find(x=>x.id===b[what]); if(!m) throw bad('not_found',404);
  if(what==='report') {
    if(m.spid===who.spid) throw bad('own_message'); if(m.by.includes(me)) return show(r,who);
    const by=[...m.by,me].slice(0,50), hidden=m.hidden||!m.ok&&by.length>=HIDE_AT; await col.doc(m.id).update({by,hidden}); Object.assign(m,{by,hidden});
  } else if(what==='remove') {
    if(m.spid!==who.spid&&!who.owner) throw bad('not_yours',403);
    await col.doc(m.id).delete(); r.list.splice(r.list.indexOf(m),1);
  } else {
    if(!who.owner) throw bad('owner_only',403);
    if(what==='restore') { await col.doc(m.id).update({hidden:false,ok:true}); Object.assign(m,{hidden:false,ok:true}); }
    else { const t=tag(m.spid); if(what==='stop') { if(m.spid===who.spid) throw bad('own_message'); await db.collection(MUTE).doc(t).set({at:now}); r.mutes.add(t); } else { await db.collection(MUTE).doc(t).delete(); r.mutes.delete(t); } }
  }
  r.rev++; return show(r,who);
}
module.exports={view,act,check,CHAT,MUTE,HIDE_AT};
