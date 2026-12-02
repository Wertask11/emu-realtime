'use strict';
// Actual link.js adapters, isolated Firebase/Identity/Wallet interfaces.
// This is not external OAuth, real email delivery or a wallet signature test.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync(path.resolve(__dirname,'../../frontend/public/onboarding/link.js'),'utf8');
function setup({guest=false,mobile=false}={}){
 const values=new Map(),calls={email:[],credentials:[],posts:[],popup:0,redirect:0,wallet:0,fetch:0};
 const user={uid:'same-passport-user',isAnonymous:guest,providerData:[],async getIdToken(){return 'fixture-token';}};
 const state={links:[],fail:'',storageFailure:false};
 const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>{if(state.storageFailure)throw new Error('storage denied');values.set(k,v);},removeItem:k=>values.delete(k)};
 const window={auth:{currentUser:user},crypto:webcrypto,CHES:{config:{lineChannelId:'fixture'},startLine(){calls.redirect++;}},SPID:{async linkWallet(){calls.wallet++;if(state.fail)throw state.fail;state.links.push({kind:'wallet',provider:'wallet'});}}};
 window.fbAuth={GoogleAuthProvider:function(){},async linkWithPopup(u){assert.equal(u,user);calls.popup++;if(state.fail)throw state.fail;u.providerData.push({providerId:'google.com'});u.isAnonymous=false;},async linkWithRedirect(u){assert.equal(u,user);calls.redirect++;},async getRedirectResult(){},async sendSignInLinkToEmail(auth,email,options){calls.email.push({email,options});},EmailAuthProvider:{credentialWithLink(email,href){return {email,href};}},async linkWithCredential(u,c){assert.equal(u,user);calls.credentials.push(c);if(state.fail)throw state.fail;u.providerData.push({providerId:'password'});u.isAnonymous=false;}};
 const fetch=async(url,options={})=>{calls.fetch++;if(url.endsWith('/link/line')){calls.posts.push(options);state.links.push({kind:'fb',provider:'line'});}return {ok:true,async json(){return {ok:true,status:'active',schoolParkId:'SP-SAME-FIXTURE',links:state.links};}};};
 vm.runInNewContext(source,{window,document:{readyState:'complete',addEventListener(){}},localStorage:storage,location:{origin:'https://fixture.invalid'},history:{replaceState(){}},navigator:{userAgent:mobile?'Android':'Desktop'},fetch,URL,Uint8Array,AbortSignal,setTimeout,clearTimeout,Date,Promise});
 return {api:window.EmuObLink,window,user,state,calls,values,storage};
}
for(const guest of [true,false])for(const method of ['line','google','email','wallet'])test(`${guest?'Guest':'Existing login'}: ${method} links to the same UID and verifies its actual method`,async()=>{
 const t=setup({guest});const owner=t.user.uid;
 if(method==='line'){assert.equal(t.api.line().error,'REDIRECT');await t.api.lineReturn('fixture-code','https://fixture.invalid');assert.equal(t.calls.posts.length,1);}
 if(method==='google')assert.equal((await t.api.google()).ok,true);
 if(method==='email'){assert.equal((await t.api.email('test@example.invalid')).sent,true);await t.api.emailReturn(t.calls.email[0].options.url+'&oobCode=fixture',()=>assert.fail('link must not fall back to sign in'));assert.equal(t.calls.credentials.length,1);}
 if(method==='wallet')assert.equal((await t.api.wallet()).ok,true);
 assert.equal(t.user.uid,owner);assert.equal((await t.api.status()).methods[method],true);assert.equal(t.api.result().ok,true);
});
test('Email return rejects another account, a changed nonce, expiration and unbound old links without signing in',async()=>{
 for(const failure of ['uid','nonce','expired','legacy']){
  const t=setup();await t.api.email('test@example.invalid');let href=t.calls.email[0].options.url+'&oobCode=fixture';
  if(failure==='uid')t.window.auth.currentUser={...t.user,uid:'other'};
  if(failure==='nonce')href=href.replace(/obLinkId=[a-f0-9]+/,'obLinkId=wrong');
  if(failure==='expired'){const v=JSON.parse(t.storage.getItem('emuOb.linkEmailIntent'));v.at=1;t.storage.setItem('emuOb.linkEmailIntent',JSON.stringify(v));}
  if(failure==='legacy')t.storage.removeItem('emuOb.linkEmailIntent');
  let fallback=0;await t.api.emailReturn(href,()=>fallback++);assert.equal(fallback,0);assert.equal(t.calls.credentials.length,0);assert.equal(t.api.result().ok,false);
 }
});
test('Email link cannot be replayed and can read the nonce from Firebase continueUrl',async()=>{
 const t=setup();await t.api.email('test@example.invalid');const target=t.calls.email[0].options.url;const href='https://fixture.invalid/?obLink=email&oobCode=fixture&continueUrl='+encodeURIComponent(target);
 await t.api.emailReturn(href);assert.equal(t.api.result().ok,true);await t.api.emailReturn(href);assert.equal(t.calls.credentials.length,1);assert.equal(t.api.result().ok,false);
});
test('No email is sent when the bound intent cannot be saved',async()=>{
 const t=setup();t.state.storageFailure=true;assert.equal((await t.api.email('test@example.invalid')).error,'STORAGE_UNAVAILABLE');assert.equal(t.calls.email.length,0);
});
test('Google redirect does not mark an existing non-Google login as Google-linked',async()=>{
 const t=setup({mobile:true});assert.equal((await t.api.google()).error,'REDIRECT');await t.api.googleReturn();assert.equal(t.api.result().ok,false);assert.equal((await t.api.status()).methods.google,false);
});
test('LINE return from a different UID never sends the linking request',async()=>{
 const t=setup();t.api.line();t.window.auth.currentUser={...t.user,uid:'other'};await t.api.lineReturn('fixture','https://fixture.invalid');assert.equal(t.calls.posts.length,0);assert.equal(t.api.result().ok,false);
});
test('Account switching while obtaining status headers does not read another account',async()=>{
 const t=setup();t.user.getIdToken=async()=>{t.window.auth.currentUser={...t.user,uid:'other'};return 'fixture-token';};await assert.rejects(t.api.status(),/ACCOUNT_CHANGED/);assert.equal(t.calls.fetch,0);
});
test('Provider already used elsewhere and rejected wallet signature do not claim success',async()=>{
 const t=setup();t.state.fail={code:'auth/credential-already-in-use'};assert.equal((await t.api.google()).error,'IN_USE');assert.equal((await t.api.status()).methods.google,false);
 t.state.fail={code:4001,message:'User rejected'};assert.equal((await t.api.wallet()).error,'CANCELLED');assert.equal((await t.api.status()).methods.wallet,false);
});
test('A result from the previous UID is not shown to the next user',async()=>{
 const t=setup();await t.api.google();assert.equal(t.api.result().ok,true);t.window.auth.currentUser={...t.user,uid:'other'};assert.equal(t.api.result(),null);
});

test('Every adapter refuses an initiating UID that no longer owns the session',async()=>{
 const t=setup();assert.equal((await t.api.google('other')).error,'STATE_MISMATCH');assert.equal(t.api.line('other').error,'STATE_MISMATCH');assert.equal((await t.api.email('test@example.invalid','other')).error,'STATE_MISMATCH');assert.equal((await t.api.wallet('other')).error,'STATE_MISMATCH');assert.equal(t.calls.popup+t.calls.redirect+t.calls.wallet+t.calls.email.length,0);
});

test('Pending redirect return is observable until the same account has finished restoring',async()=>{
 const t=setup({mobile:true});await t.api.google();let resolve;t.window.fbAuth.getRedirectResult=()=>new Promise(r=>resolve=r);const pending=t.api.googleReturn();await new Promise(r=>setTimeout(r,0));assert.equal(t.api.returning,'googleReturn');t.user.providerData.push({providerId:'google.com'});resolve();await pending;await t.api.pending;assert.equal(t.api.returning,'');assert.equal(t.api.result().ok,true);
});
