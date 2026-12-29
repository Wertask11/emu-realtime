'use strict';
/* 今の Emu で、ログインしなくても読める文書（年内目標・今月のテーマ・クエスト）を、この PC の試験用データベースへ写す。
   読むのは公開の読み取りだけ（認証情報を使わない）。書く先は 127.0.0.1:8171 だけ。3443 から開く Emu に、本物と同じ中身を出すため。
   node tools/phase02/emu-test/copy-public.cjs */
const FROM='https://firestore.googleapis.com/v1/projects/emusch-2a111/databases/(default)/documents/',TO='http://127.0.0.1:8171/v1/projects/demo-schoolpark-phase02/databases/(default)/documents/';
const fix=v=>JSON.parse(JSON.stringify(v).replaceAll('projects/emusch-2a111/','projects/demo-schoolpark-phase02/'));
async function put(doc){const at=doc.name.split('/documents/')[1];const r=await fetch(TO+at.split('/').map(encodeURIComponent).join('/'),{method:'PATCH',headers:{authorization:'Bearer owner','content-type':'application/json'},body:JSON.stringify({fields:fix(doc.fields||{})})});if(!r.ok)throw Error(at+' '+r.status);}
async function get(u){const r=await fetch(FROM+u,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('public read '+u+' '+r.status);return r.json();}
(async()=>{
  let n=0;for(const d of ['sp_docs/year-goals','sp_docs/monthly-theme']){await put(await get(d));n++;}
  let next='';do{const p=await get('sp_quests?pageSize=50'+(next?'&pageToken='+encodeURIComponent(next):''));for(const d of p.documents||[]){await put(d);n++;}next=p.nextPageToken||'';}while(next);
  console.log('COPIED '+n);
})().catch(e=>{console.error('NG',e.message);process.exit(1);});
