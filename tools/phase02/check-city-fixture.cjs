// Loopback-only browser test peer; the default and emulator servers never import it.
'use strict';
const {createPreview}=require('./preview.cjs');
const html=Buffer.from('<!doctype html><html lang="ja"><title>試験用子画面</title><body>通信試験</body></html>');
const credential=()=>({passportId:'TEST',checkedAt:Date.now()-10,expiresAt:Date.now()+60000,status:'verified'});
createPreview({currentSession:async()=>({uid:'synthetic',passportId:'TEST',expiresAt:Date.now()+60000}),
  currentPass:async()=>credential(),currentKyc:async()=>credential(),tutorialInfo:async()=>({firstVisit:true,step:1}),
  shellOrigin:'http://127.0.0.1:3037',saveTutorial:async()=>true,
  integrationBuild:{id:'fixture-only',assets:new Map([['/city-app/index.html',{type:'text/html',body:html}]])}
}).listen(3037,'127.0.0.1');
