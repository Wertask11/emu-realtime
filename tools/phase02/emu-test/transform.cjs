'use strict';
// Served-text changes only. Nothing under frontend/public is written.
// Every Firebase SDK address goes to /__city/firebase/, where the SDK is fixed to the loopback emulators.
const PROJECT='demo-schoolpark-phase02';
const SDK=/https:\/\/www\.gstatic\.com\/firebasejs\/(\d+\.\d+\.\d+)\/(firebase-(?:app|auth|firestore)\.js)/g;
const LIVE=/emusch-2a111|onrender\.com|https:\/\/(?:firestore|identitytoolkit|securetoken)\.googleapis\.com/;
function text(body,base){
  return body.replace(/https:\/\/emu-realtime\.onrender\.com/g,base).replace(/https:\/\/firestore\.googleapis\.com/g,base)
    .replace(/emusch-2a111/g,PROJECT).replace(SDK,(_,v,f)=>`/__city/firebase/${v}/${f}`);
}
// 本番用の 1 枚（City の中でだけ動く）の場所に、確認用の 1 枚を入れる
function swap(out,live,test){
  const tag=`<script src="/${live}"></script></head>`; if(out.split(tag).length!==2) throw Error('CITY_TAG_CHANGED');
  return out.replace(tag,()=>`<script src="/__city/${test}"></script></head>`);
}
function index(body,base){
  const out=text(body,base);
  if(out.split('</head>').length!==2||!out.includes('/__city/firebase/10.8.0/firebase-app.js'))throw Error('EMU_INDEX_CHANGED');
  return swap(out,'city-open.js','open.js');
}
// The knowledge page (知識を届ける) gets one small helper for the City: transparent posting window, "posted" signal.
function knowledge(body,base){
  const out=text(body,base);
  if(out.split('</head>').length!==2)throw Error('EMU_KNOWLEDGE_CHANGED');
  return swap(out,'city-knowledge.js','knowledge.js');
}
const sdk={
  'firebase-app.js':v=>`import * as m from "https://www.gstatic.com/firebasejs/${v}/firebase-app.js";
export * from "https://www.gstatic.com/firebasejs/${v}/firebase-app.js";
export const initializeApp=(_,name)=>m.initializeApp({apiKey:"demo-emulator-only",authDomain:location.host,projectId:"${PROJECT}",appId:"demo-emulator-only"},name);`,
  'firebase-auth.js':v=>`import * as m from "https://www.gstatic.com/firebasejs/${v}/firebase-auth.js";
export * from "https://www.gstatic.com/firebasejs/${v}/firebase-auth.js";
const done=new WeakSet(),fix=a=>{if(!done.has(a)){done.add(a);m.connectAuthEmulator(a,location.origin,{disableWarnings:true});}return a;};
export const getAuth=app=>fix(m.getAuth(app));
export const initializeAuth=(app,o)=>fix(m.initializeAuth(app,o));`,
  'firebase-firestore.js':v=>`import * as m from "https://www.gstatic.com/firebasejs/${v}/firebase-firestore.js";
export * from "https://www.gstatic.com/firebasejs/${v}/firebase-firestore.js";
const kept=new WeakMap();
export const initializeFirestore=(app,s)=>{const d=m.initializeFirestore(app,{...s,experimentalForceLongPolling:true,host:location.host,ssl:true});kept.set(app,d);return d;};
export const getFirestore=app=>kept.get(app)||initializeFirestore(app,{});`
};
module.exports={PROJECT,LIVE,text,index,knowledge,sdk};
