'use strict';
// 3443 server code: the Basic login is remembered by an HttpOnly cookie; an existing member takes resident requests in the test database.
// Needs the loopback emulators. A throwaway wallet logs in with a real signature; production is never contacted.
// NODE_PATH=backend/node_modules node tools/phase02/check-member-quest.cjs
const fs=require('node:fs'),assert=require('node:assert/strict'),ethers=require('ethers'),{randomInt}=require('node:crypto');
process.env.NODE_TLS_REJECT_UNAUTHORIZED='0';
const dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',port=3488,origin='https://localhost:'+port;
const A='0123456789ABCDEFGHJKMNPQRSTVWXYZ',four=()=>Array.from({length:4},()=>A[randomInt(32)]).join(''),spid='SP-'+[four(),four(),four(),four()].join('-');
let n=0;const ok=x=>{n++;console.log('OK '+x);};
(async()=>{
  const wallet=ethers.Wallet.createRandom(),address=wallet.address.toLowerCase();
  const staging=require('./staging-preview.cjs').stagingPreview(port);
  const owners=[],handler=require('./protected-preview.cjs').createProtectedHandler({port,ownerAddresses:owners,readProfile:async()=>({name:'試験の会員'}),entry:true,password:'fixture',staging,
    verifyWallet:require('../../backend/wallet-signature').createWalletSignatureVerifier({ethers}),
    readExisting:async uid=>{if(uid!=='wallet:'+address)throw Error('EXISTING_PASSPORT_REQUIRED');return {passportId:spid,addresses:[address],assetWallets:[],providers:['連携ウォレット'],qualificationStatus:'verified',legacyRecord:true};}});
  const server=require('node:https').createServer({cert:fs.readFileSync(dir+'/preview-cert.pem'),key:fs.readFileSync(dir+'/preview-key.pem')},handler);
  await new Promise(r=>server.listen(port,'127.0.0.1',r));
  try{
    const basic='Basic '+Buffer.from('founder:fixture').toString('base64');let jar={};
    const keep=r=>{for(const c of r.headers.getSetCookie())jar[c.split('=')[0]]=c.split(';')[0];return r;};
    const cookie=()=>Object.values(jar).join('; ');
    const get=(u,h)=>fetch(origin+u,{headers:h,redirect:'manual'}).then(keep);
    const post=async(u,b,h={})=>{const r=keep(await fetch(origin+u,{method:'POST',headers:{'content-type':'application/json',origin,cookie:cookie(),...h},body:JSON.stringify(b)}));return {s:r.status,j:await r.json().catch(()=>({}))};};
    assert.equal((await get('/login')).status,401);ok('no password: refused');
    let r=await get('/login',{authorization:basic});assert.equal(r.status,200);assert.match(jar.p02gate||'',/^p02gate=[A-Za-z0-9_-]{43}$/);ok('password once: remembered for 30 days');
    assert.match(r.headers.getSetCookie().join(),/HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=2592000/);
    assert.equal((await get('/login',{cookie:jar.p02gate})).status,200);ok('remembered: no password prompt');
    assert.equal((await get('/login',{cookie:'p02gate='+'A'.repeat(43)})).status,401);ok('made-up cookie: refused');
    assert.equal((await post('/api/phase02/quests',{})).s,401);ok('not logged in: no requests');
    const c=(await post('/api/phase02/wallet/nonce',{address:wallet.address})).j;
    assert.equal((await post('/api/phase02/wallet/login',{address:wallet.address,nonce:c.nonce,signature:await wallet.signMessage(c.message)})).s,200);
    let q=await post('/api/phase02/quests',{});assert.equal(q.s,200,JSON.stringify(q));assert.ok(q.j.state);ok('member: requests open');
    q=await post('/api/phase02/quest',{what:'accept',id:'MC-04:1'});assert.equal(q.s,200,JSON.stringify(q));assert.ok(q.j.state.on['MC-04:1']);ok('member: request accepted');
    q=await post('/api/phase02/quests',{});assert.ok(q.j.state.on['MC-04:1']);ok('member: kept in the test database');
    q=await post('/api/phase02/quest',{what:'finish',id:'MC-04:1'});assert.equal(q.s,409);assert.equal(q.j.error,'not_yet');for(const i of [1,2,3])assert.equal((await post('/api/phase02/city/cheer',{id:'post-memberquest'+i})).s,200);
    q=await post('/api/phase02/quests',{});assert.deepEqual(q.j.state.on['MC-04:1'].steps,[{have:3,need:3,ok:true}]);q=await post('/api/phase02/quest',{what:'finish',id:'MC-04:1'});assert.equal(q.s,200,JSON.stringify(q));assert.ok(q.j.state.done['MC-04:1']);ok('member: the button alone does not finish it; three claps do ('+q.j.state.done['MC-04:1']+')');
    q=await post('/api/phase02/quest',{what:'finish',id:'MC-04:1'});assert.equal(q.s,409);ok('finish twice: refused by the server ('+q.j.error+')');
    q=await post('/api/phase02/quest',{what:'accept',id:'MC-04:1'},{origin:'https://evil.example'});assert.equal(q.s,403);ok('other site: refused');
    // 大階段のステージ: the server decides the host, the screen and the counts
    owners.push(address);{const g=async()=>{const r=await fetch(origin+'/api/phase02/city/stage?watch=1',{headers:{cookie:cookie()}});return {s:r.status,j:await r.json()};};
     const pre=await g();assert.equal(pre.s,200);if(pre.j.event&&pre.j.event.state==='live'&&pre.j.event.host)await post('/api/phase02/city/stage',{what:'end'});
     assert.equal((await post('/api/phase02/city/stage',{what:'open',title:'テスト',video:'https://evil.example/x'})).j.error,'bad_video');
     assert.equal((await post('/api/phase02/city/stage',{what:'open',title:''})).j.error,'need_title');
     owners.length=0;assert.equal((await g()).j.canOpen,false);const no=await post('/api/phase02/city/stage',{what:'open',title:'だれか',owner:true});assert.equal(no.s,403);assert.equal(no.j.error,'owner_only');owners.push(address);assert.equal((await g()).j.canOpen,true);ok('stage: only the operator can open an event');
     let r=await post('/api/phase02/city/stage',{what:'open',title:'試しのセミナー',video:'https://www.youtube.com/live/abcdefghijk',screen:'こんにちは'});assert.equal(r.s,200,JSON.stringify(r.j));
     assert.equal(r.j.event.state==='live'&&r.j.event.host&&r.j.event.video==='abcdefghijk'&&r.j.event.screen==='こんにちは'&&r.j.viewers>=1,true,JSON.stringify(r.j));
     r=await post('/api/phase02/city/stage',{what:'clap'});assert.equal(r.j.event.claps,1);
     r=await post('/api/phase02/city/stage',{what:'ask',text:'<b>質問</b>です'});assert.equal(r.j.questions.length,1);const q=r.j.questions[0];assert.equal(/</.test(q.text),false);
     r=await post('/api/phase02/city/stage',{what:'show',id:q.id});assert.equal(r.j.event.shown,q.text);
     r=await post('/api/phase02/city/stage',{what:'screen',screen:'次の話'});assert.equal(r.j.event.screen,'次の話');
     r=await post('/api/phase02/city/stage',{what:'end'});assert.equal(r.j.event.state,'ended');assert.equal((await post('/api/phase02/city/stage',{what:'clap'})).j.error,'not_live');
     ok('stage: open (YouTube only) → clap → question → on screen → end, decided by the server');}
    // Requests proved from Emu for SchoolPark records (test database only). Posts are written straight into the emulator, as the Emu server would.
    process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8171';
    const {initializeApp}=require('firebase-admin/app'),{getFirestore,Timestamp}=require('firebase-admin/firestore'),db=getFirestore(initializeApp({projectId:'demo-schoolpark-phase02'},'check-member-quest'));
    const put=(x)=>db.collection('posts').add({title:'試験',body:'試験',displayName:'試験の人',goodUsers:[],goodCount:0,changeCount:0,userType:'wallet',createdAt:Timestamp.now(),updatedAt:Timestamp.now(),...x});
    const old=await put({address,userId:'wallet:'+address,tags:'経験'});
    q=await post('/api/phase02/quest',{what:'accept',id:'NPC-10:1'});assert.equal(q.s,200,JSON.stringify(q));assert.ok(q.j.state.on['NPC-10:1'].at);
    q=await post('/api/phase02/quest',{what:'finish',id:'NPC-10:1'});assert.equal(q.s,409);assert.equal(q.j.error,'not_yet');ok('アレグロ: a post from before accepting does not count (not_yet)');
    await new Promise(r=>setTimeout(r,20));await put({address,userId:'wallet:'+address,tags:'失敗',title:'置いた知識'});
    q=await post('/api/phase02/quest',{what:'finish',id:'NPC-10:1'});assert.equal(q.s,200,JSON.stringify(q));assert.ok(q.j.state.done['NPC-10:1']);ok('アレグロ: a new Emu post proves it ('+q.j.state.done['NPC-10:1']+')');
    const theirs=await put({address:'0x'+'ab'.repeat(20),userId:'wallet:0x'+'ab'.repeat(20)});
    await db.collection('posts').doc(old.id).update({goodUsers:[address]});   // own post: does not count
    q=await post('/api/phase02/quest',{what:'accept',id:'NPC-15A:1'});q=await post('/api/phase02/quest',{what:'finish',id:'NPC-15A:1'});assert.equal(q.j.error,'not_yet');
    await theirs.update({goodUsers:[address]});q=await post('/api/phase02/quest',{what:'finish',id:'NPC-15A:1'});assert.equal(q.s,200,JSON.stringify(q));ok('プリモ: "役に立った" on someone else\'s post proves it (own post does not)');
    // The City log: arrival, posts and finished requests, with reactions. No places.
    let fr=await get('/api/phase02/city/feed',{cookie:cookie()});let f=await fr.json();assert.ok(f.items,fr.status+' '+JSON.stringify(f));
    const kinds=new Set(f.items.filter(i=>i.mine).map(i=>i.kind));assert.ok(kinds.has('in')&&kinds.has('quest')&&kinds.has('post'),JSON.stringify(f.items.slice(0,5)));
    {const real=(await db.collection('phase02_city_log').get()).docs.map(d=>d.get('spid')).filter(Boolean);assert.ok(real.length&&f.items.every(i=>!real.some(s=>JSON.stringify(i).includes(s))));}   // 本物の ID がどこにも出ない（鍵は暗号化した文字列なので、偶然 SP- の並びになることはある）
    assert.ok(f.items.every(i=>!/SP-[0-9A-Z]{4}-[0-9A-Z]{4}-/.test(i.id)&&!('place' in i)&&!('x' in i)&&!('spid' in i)&&!('address' in i)));ok('log: my arrival, my posts and my finished requests; no places, IDs or addresses');
    assert.equal(f.items.find(i=>i.mine&&i.kind==='in').name,'試験の会員');ok('log: the display name is shown');
    const it=f.items.find(i=>i.kind==='quest');q=await post('/api/phase02/city/cheer',{id:it.id});assert.equal(q.s,200);assert.equal(q.j.cheered,true);
    f=await (await get('/api/phase02/city/feed',{cookie:cookie()})).json();assert.equal(f.items.find(i=>i.id===it.id).cheered,true);
    q=await post('/api/phase02/city/cheer',{id:it.id});assert.equal(q.j.cheered,false);assert.equal((await post('/api/phase02/city/cheer',{id:'../x'})).s,400);ok('log: reaction on and off; bad id refused');
    assert.equal((await fetch(origin+'/api/phase02/city/feed')).status,401);ok('log: not logged in, nothing shown');
    // 本と知恵の共有: 本 = 公開の知識。1 冊 1 人 1 つ。水は知恵の数だけ
    const hid=await put({address:'0x'+'cd'.repeat(20),title:'下書きの本',status:'draft'}),priv=await put({address:'0x'+'cd'.repeat(20),title:'非公開の本',visibility:'private'});
    const bk=async()=>(await get('/api/phase02/city/books',{cookie:cookie()})).json();let b0=await bk();
    const a=b0.books.find(b=>b.id===theirs.id);assert.ok(a&&!a.mine&&a.slot>=1&&a.slot<=999&&a.seed>=0&&a.seed<=999);assert.ok(b0.books.find(b=>b.title==='置いた知識').mine);
    assert.ok(!b0.books.some(b=>[hid.id,priv.id].includes(b.id)));assert.equal(new Set(b0.books.map(b=>b.slot)).size,b0.books.length);assert.ok(!/SP-[0-9A-Z]{4}-|0x[0-9a-f]{40}|wallet:/.test(JSON.stringify(b0)));ok('books: public knowledge only, one shelf number each, no IDs or addresses');
    assert.equal((await post('/api/phase02/city/tree',{n:1})).s,409);
    q=await post('/api/phase02/city/books/try',{id:theirs.id,k:'できた',line:'<b>やった</b>'});assert.equal(q.s,200,JSON.stringify(q));assert.equal(q.j.first,true);assert.equal(q.j.wisdom,1);assert.equal(q.j.cards[0].name,'試験の会員');assert.ok(!/</.test(q.j.cards[0].line));
    q=await post('/api/phase02/city/books/try',{id:theirs.id,k:'発見があった'});assert.equal(q.j.first,false);assert.equal(q.j.wisdom,1);const t1=q.j.books.find(b=>b.id===theirs.id);assert.equal(t1.tries,1);assert.equal(t1.tried.k,'発見があった');
    assert.equal((await post('/api/phase02/city/books/try',{id:priv.id,k:'できた'})).s,404);assert.equal((await post('/api/phase02/city/books/try',{id:'../x',k:'できた'})).s,400);ok('wisdom: one per person and book, pressing again only changes the feeling');
    const pair=await Promise.all([post('/api/phase02/city/tree',{n:5}),post('/api/phase02/city/tree',{n:5})]);assert.deepEqual(pair.map(x=>x.s).sort(),[200,409]);const w=pair.find(x=>x.s===200).j;assert.equal(w.watered,1);assert.equal(w.gave,1);assert.equal(w.wisdom,1);assert.equal(w.tree,Math.min(999,b0.tree+1));ok('tree: everyone shares one tree; watering never exceeds the wisdom, even when pressed twice');
    for(const r of [old,theirs,hid,priv]) await r.delete();
    console.log('MEMBER_QUEST_DONE '+n);
  }catch(e){console.log('NG '+(e.stack||e).toString().slice(0,600));process.exitCode=1;}
  finally{server.close();process.exit(process.exitCode||0);}
})();
