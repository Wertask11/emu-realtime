'use strict';
const {createHash}=require('node:crypto');
/* City の人の気配と、集まる時間（2026-12-30 創業者「全部入れる 1・2・3の順にやる」の 1 と 2）。
   - いま City にいる人: ログを読みに来た時刻だけを、このサーバーのメモリに持つ。データベースには書かない。City での場所は受け取らない・持たない。
     画面を閉じた・ほかの画面へ移った人は、50 秒で数えなくなる。同じ人がスマホとパソコンで開いても 1 人。
   - ひとこと: 決まった言葉から選ぶ（自由に書けると、通報や削除の仕組みが要るため）。1 日 1 つ。選び直すと入れ替わる。
   - 集まる時間: 決められるのは運営だけ。日本時間。毎週の曜日か、日にち。
   画面へ SchoolPark ID・アドレス・uid は返さない。 */
const LOG='phase02_city_log', MEET='phase02_city_meet', LIVE=50000;
const PHRASES=['はじめまして！','こんにちは','こんばんは','遊びに来ました','いま、本を読んでいます','Sol の景色が好きです','eS の景色が好きです','知恵の樹がきれいです','屋上からの眺めがおすすめです','新しい知識を書きました','クエストに挑戦しています','集まりで会いましょう','ありがとう','おつかれさまでした','よい一日を','また来ます'];
const PLACES={stage:'Sol の大階段',solhall:'Sol の 1F 大ホール',tree:'eS の知恵の樹',fountain:'Sol の水辺の広場',connect:'Sol の CONNECT カフェ',roof:'Sol の屋上庭園',sky:'Sol の SKY デッキ・星のドーム'};
const bad=(m,s=400)=>Object.assign(Error(m),{status:s});
const clean=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
const tag=spid=>createHash('sha256').update('city-log:'+spid).digest('base64url').slice(0,22);
const J=9*3600000, DAY=86400000, jday=t=>new Date(t+J).toISOString().slice(0,10);

const seen=new Map();
function here(who,now=Date.now()) {
  const me=tag(who.spid); seen.delete(me); seen.set(me,{name:who.name||null,at:now});
  for(const [k,v] of seen) if(now-v.at>LIVE) seen.delete(k);
  if(seen.size>5000) seen.delete(seen.keys().next().value);
  const others=[...seen].filter(([k])=>k!==me).reverse();
  return {n:others.length+1,names:others.slice(0,20).map(([,v])=>v.name)};
}

// 次の集まり（始まる時刻と終わる時刻）。いまがその時間の中なら、いまの回
function next(m,now=Date.now()) {
  if(!m||!m.on) return null;
  const [h,mi]=m.time.split(':').map(Number), len=m.minutes*60000, at=d=>Date.parse(d+'T00:00:00Z')-J+h*3600000+mi*60000;
  let start=0;
  if(m.date) { start=at(m.date); if(now>=start+len) return null; }
  else for(let i=-1;i<9;i++) { const d=jday(now+i*DAY); if(new Date(d+'T00:00:00Z').getUTCDay()===m.weekday&&now<at(d)+len) { start=at(d); break; } }
  return start?{title:m.title,place:m.place,placeName:PLACES[m.place],start,end:start+len,weekly:!m.date}:null;
}
const kept=new WeakMap();
const reader=db=>{ if(!kept.has(db)) kept.set(db,require('./city-books.cjs').watch(db.collection(MEET).doc('main'),d=>d.data()||{})); return kept.get(db); };
async function meeting(db,who) {   // 読めなくても、ログは止めない
  const m=await reader(db)().catch(()=>null);
  return {next:next(m),...(who.owner?{setting:m&&m.time?{on:!!m.on,title:m.title,place:m.place,weekday:m.weekday,date:m.date||'',time:m.time,minutes:m.minutes}:null,places:PLACES}:{})};
}
async function setMeeting(db,who,b) {
  if(!who.owner) throw bad('owner_only',403);
  const on=b.on!==false, title=clean(b.title,30), time=String(b.time||''), minutes=Number(b.minutes), weekday=Number(b.weekday), date=String(b.date||''), old=(await db.collection(MEET).doc('main').get()).data()||null;
  let v;
  if(!on) v={...(old||{}),on:false,at:Date.now()};
  else {
    if(!title) throw bad('need_title');
    if(!Object.hasOwn(PLACES,b.place)) throw bad('bad_place');
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!Number.isInteger(minutes)||minutes<15||minutes>240) throw bad('bad_time');
    if(date) { const t=Date.parse(date+'T00:00:00Z'); if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==date||t>Date.now()+366*DAY) throw bad('bad_time'); }
    else if(!Number.isInteger(weekday)||weekday<0||weekday>6) throw bad('bad_time');
    v={on:true,title,place:b.place,weekday:date?null:weekday,date,time,minutes,at:Date.now()};
    if(!next(v)) throw bad('past_time');
  }
  await db.collection(MEET).doc('main').set(v);
  return {next:next(v),setting:v.time?{on:v.on,title:v.title,place:v.place,weekday:v.weekday,date:v.date,time:v.time,minutes:v.minutes}:null,places:PLACES};
}

const last=new Map();
async function note(db,who,b) {
  const k=b&&b.k; if(!Number.isInteger(k)||!PHRASES[k]) throw bad('bad_note');
  const me=tag(who.spid), now=Date.now(); if(now-(last.get(me)||0)<10000) throw bad('too_fast',429);
  if(last.size>5000) last.clear(); last.set(me,now);
  const id=`note-${me}-${jday(now).replace(/-/g,'')}`; await db.collection(LOG).doc(id).set({kind:'note',spid:who.spid,name:who.name||null,text:PHRASES[k],at:now});
  await require('./city-world.cjs').settle(db,id,now);
  return {ok:true,text:PHRASES[k]};
}
async function logWater(db,who,n) {   // 1 日 1 行。何回やっても、合計で 1 行
  const now=Date.now(), {FieldValue}=require('./deps.cjs').dep('firebase-admin/firestore');
  await db.collection(LOG).doc(`water-${tag(who.spid)}-${jday(now).replace(/-/g,'')}`).set({kind:'water',spid:who.spid,name:who.name||null,n:FieldValue.increment(n),at:now},{merge:true});
}
module.exports={here,next,meeting,setMeeting,note,logWater,PHRASES,PLACES,LIVE};
