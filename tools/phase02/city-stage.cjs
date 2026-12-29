'use strict';
const {createHash,randomBytes}=require('node:crypto');
// 大階段のステージ（2026-12-21 創業者「大階段のステージの仕組み作って使えるようにして」。1/1 以降、実況・セミナー・イベントを開く側と見る側）。
// Test database (Firestore emulator) only. The server decides who hosts, what the screen shows and the counts; the browser and Unity only show it.
//  - one stage (Sol 大階段). The operator (for now the founder only) opens an event (title, optional YouTube Live, the screen text) and becomes its host. Only the host changes or ends it.
//  - viewers: 👏, questions (the host picks which one goes on the screen), and the number watching now (a count only; no names, no places).
const STAGE='phase02_city_stage', QS='phase02_city_stage_questions', VIEW='phase02_city_stage_viewers';
const tag=spid=>createHash('sha256').update('city-stage:'+spid).digest('base64url').slice(0,22);
const clean=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
const lines=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g,' ').split('\n').slice(0,8).join('\n').trim().slice(0,n):'';
// YouTube only (watch / live / youtu.be / embed links, or an 11-character video id). Anything else is refused.
function youtube(v){
  v=String(v||'').trim(); if(!v) return '';
  if(/^[A-Za-z0-9_-]{11}$/.test(v)) return v;
  let u; try{u=new URL(v);}catch{throw bad('bad_video');}
  if(u.protocol!=='https:') throw bad('bad_video');
  const h=u.hostname.replace(/^(www|m)\./,''), m=h==='youtu.be'?/^\/([A-Za-z0-9_-]{11})$/.exec(u.pathname):h==='youtube.com'?(u.pathname==='/watch'?[0,u.searchParams.get('v')]:/^\/(?:live|embed|shorts)\/([A-Za-z0-9_-]{11})/.exec(u.pathname)):null;
  if(!m||!/^[A-Za-z0-9_-]{11}$/.test(m[1]||'')) throw bad('bad_video');
  return m[1];
}
const bad=(m,s=400)=>Object.assign(Error(m),{status:s});
const LIVE=60000, lastClap=new Map();   // a viewer counts while the stage window polled within the last minute

async function view(db,who,{watch=false}={}){
  const me=tag(who.spid), ref=db.collection(STAGE).doc('main'), s=(await ref.get()).data()||null, live=s&&s.state==='live';
  if(live&&watch) await db.collection(VIEW).doc(s.id).set({[me]:Date.now()},{merge:true});
  let viewers=0, questions=[];
  if(live){
    const v=(await db.collection(VIEW).doc(s.id).get()).data()||{}; viewers=Object.values(v).filter(t=>Date.now()-t<LIVE).length;
    const host=s.host===me, q=await db.collection(QS).where('event','==',s.id).orderBy('at','desc').limit(40).get();
    q.forEach(d=>{ const x=d.data(); if(host||x.by===me) questions.push({id:d.id,text:x.text,name:host?x.name||null:null,mine:x.by===me,at:x.at,shown:s.shown===d.id}); });
  }
  const shown=live&&s.shown?(await db.collection(QS).doc(s.shown).get()).data():null;
  return {canOpen:who.owner===true,event:s?{id:s.id,state:s.state,title:s.title,hostName:s.hostName||null,host:s.host===me,video:live?s.video||'':'',screen:live?s.screen||'':'',shown:shown?shown.text:'',claps:s.claps||0,startedAt:s.startedAt||0,endedAt:s.endedAt||0}:null,viewers,questions};
}

async function act(db,who,b){
  const me=tag(who.spid), ref=db.collection(STAGE).doc('main'), what=String(b&&b.what||'');
  if(what==='open'){
    if(!who.owner) throw bad('owner_only',403);   // 2026-12-25 創業者「主催者は当面俺だけ」
    const title=clean(b.title,60); if(!title) throw bad('need_title');
    const video=youtube(b.video), screen=lines(b.screen,300);
    await db.runTransaction(async tx=>{
      const s=(await tx.get(ref)).data();
      if(s&&s.state==='live'&&s.host!==me) throw bad('stage_busy',409);
      tx.set(ref,{id:'ev-'+Date.now().toString(36)+'-'+randomBytes(4).toString('hex'),state:'live',title,video,screen,shown:'',claps:0,host:me,hostName:clean(who.name,30)||null,startedAt:Date.now(),endedAt:0});
    });
    return view(db,who,{watch:true});
  }
  const s=(await ref.get()).data();
  if(!s||s.state!=='live') throw bad('not_live',409);
  if(['screen','video','show','end'].includes(what)&&s.host!==me) throw bad('host_only',403);
  if(what==='screen') await ref.update({screen:lines(b.screen,300)});
  else if(what==='video') await ref.update({video:youtube(b.video)});
  else if(what==='show'){ const id=String(b.id||''); if(id&&!(await db.collection(QS).doc(id).get()).exists) throw bad('no_question'); await ref.update({shown:id}); }
  else if(what==='end') await ref.update({state:'ended',endedAt:Date.now(),shown:''});
  else if(what==='clap'){ const t=lastClap.get(me)||0; if(Date.now()-t<300) throw bad('too_fast',429); lastClap.set(me,Date.now()); if(lastClap.size>5000) lastClap.clear(); const {FieldValue}=require('./deps.cjs').dep('firebase-admin/firestore'); await ref.update({claps:FieldValue.increment(1)}); }
  else if(what==='ask'){
    const text=clean(b.text,140); if(!text) throw bad('need_text');
    const mine=await db.collection(QS).where('event','==',s.id).where('by','==',me).get(); if(mine.size>=5) throw bad('too_many',429);
    await db.collection(QS).add({event:s.id,by:me,name:clean(who.name,30)||null,text,at:Date.now()});
  }
  else throw bad('bad_action');
  return view(db,who,{watch:true});
}
module.exports={view,act,youtube};
