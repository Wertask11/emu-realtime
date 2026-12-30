'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {WebSocket}=require('./deps.cjs').dep('ws'),P=require('./city-peers.cjs');
const ORIGIN='https://city.test',wait=ms=>new Promise(r=>setTimeout(r,ms)),docs=new Map();
const db={collection:c=>({doc:i=>({get:async()=>({data:()=>docs.get(c+'/'+i)}),set:async v=>{docs.set(c+'/'+i,v);}})})};
const W='0x'+'1'.repeat(40),mineOf=n=>'0x'+Buffer.from(n).toString('hex').padEnd(40,'0').slice(0,40),who=(n,a)=>({spid:'SP-'+n,name:n,addresses:a||[mineOf(n)]});
const give=(n,...s)=>P.setFigures(db,mineOf(n),s,'SP-OWNER');
let server,url;
test.before(async()=>{server=http.createServer((q,r)=>r.end());await new Promise(r=>server.listen(0,'127.0.0.1',r));url=`ws://127.0.0.1:${server.address().port}/city-live`;});
test.after(()=>{for(const w of P._people.keys()) w.terminate();server.closeAllConnections();server.close();setTimeout(()=>process.exit(),50).unref();});
const open=(origin=ORIGIN)=>new Promise((ok,ng)=>{const w=new WebSocket(url,{origin});w.got=[];w.on('message',m=>w.got.push(JSON.parse(m)));w.on('close',c=>{w.code=c;});w.on('open',()=>ok(w));w.on('error',ng);});
const enter=async(n,at,b={},a)=>{const j=await P.avatar(db,who(n,a),{join:true,...b}),w=await open();w.send(JSON.stringify({t:j.ticket}));await wait(20);w.send(JSON.stringify({p:at,r:10,m:0}));w.j=j;return w;};
test('オフのときは何も始まらない',async()=>{assert.equal(P.attach(server),false);assert.deepEqual(await P.avatar(db,who('a'),{join:true}),{on:false});});
test('第二弾は持っている番号だけ。確かめられないときは出さない',async()=>{
  P.configure({on:true,url,origin:ORIGIN,holding:async a=>a===W?['7']:[]});assert.equal(P.attach(server),true);
  const j=await P.avatar(db,who('hold',[W]),{});assert.equal(j.skin,'p2-7');assert.deepEqual(j.skins,['p2-7','p0']);assert.equal(j.first,true);
  for(const skin of ['p2-1','p1-13','x','',null,{}]) await assert.rejects(P.avatar(db,who('hold',[W]),{skin}),{message:'bad_skin'});
  await assert.rejects(P.avatar(db,who('hold',[W]),{hide:'yes'}),{message:'bad_skin'});
  P.configure({holding:async()=>{throw Error('rpc');}});const k=await P.avatar(db,who('down',[W]),{});assert.equal(k.skin,'p0');assert.ok(!k.skins.some(s=>s.startsWith('p2-')));
});
test('前に選んだ第二弾は、1 時間以内に確かめたものだけ、確かめられない間も使える',async()=>{
  const me=who('keep',[W]);P.configure({holding:async()=>['7']});await P.avatar(db,me,{skin:'p2-7'});
  P._forget();P.configure({holding:async()=>{throw Error('rpc');}});assert.equal((await P.avatar(db,me,{})).skin,'p2-7');
  const now=Date.now;Date.now=()=>now()+3700000;try{const j=await P.avatar(db,me,{});assert.equal(j.skin,'p0');assert.equal(j.wait,true);}finally{Date.now=now;}
  P._forget();P.configure({holding:async()=>[]});assert.equal((await P.avatar(db,me,{})).skin,'p0');   // 手放した
});
test('1 時間は、本当に Polygon に聞いた時刻から数える（覚えている答えを読み直しても延びない）',async()=>{
  const me=who('hour',[W]),real=Date.now;let add=0;Date.now=()=>real()+add;try{
    P._forget();P.configure({holding:async()=>['7']});await P.avatar(db,me,{skin:'p2-7'});add=4*60000;await P.avatar(db,me,{});
    P.configure({holding:async()=>{throw Error('rpc');}});add=59*60000;assert.equal((await P.avatar(db,me,{})).skin,'p2-7');add=61*60000;assert.equal((await P.avatar(db,me,{})).skin,'p0');
  }finally{Date.now=real;}
});
test('券を受け取ったあとに「隠す」を押したら、その券でつないでも見えない',async()=>{
  const a=await enter('see',[0,0,0]),j=await P.avatar(db,who('shy'),{join:true,hide:false});await P.avatar(db,who('shy'),{hide:true});
  const w=await open();w.send(JSON.stringify({t:j.ticket}));await wait(20);w.send('{"p":[1,0,0],"r":0}');await wait(1150);assert.ok(!a.got.some(m=>m.l&&m.l.length));
  await P.avatar(db,who('shy'),{hide:false});await wait(1100);assert.equal(a.got.at(-1).l.length,1);a.close();w.close();await wait(60);
});
test('券が無い・別の場所・使い回しは入れない',async()=>{
  await assert.rejects(open('https://evil.test'));
  const a=await open();a.send('{"t":"x"}');await wait(60);assert.equal(a.code,4003);assert.deepEqual(a.got,[{x:4003}]);
  const j=await P.avatar(db,who('once'),{join:true}),b=await open();b.send(JSON.stringify({t:j.ticket}));await wait(30);const c=await open();c.send(JSON.stringify({t:j.ticket}));await wait(60);assert.equal(c.code,4003);b.close();
});
test('第一弾・第三弾は、運営が登録した人の、登録した姿だけ。外したら使えない。何も無い人は住民の姿',async()=>{
  const me=who('fig');assert.deepEqual((await P.avatar(db,me,{})).skins,['p0']);await assert.rejects(P.avatar(db,me,{skin:'p1-1'}),{message:'bad_skin'});
  await P.setFigures(db,mineOf('fig').toUpperCase().replace('0X','0x'),['p3','p1-4'],'SP-OWNER');const j=await P.avatar(db,me,{});assert.deepEqual(j.skins,['p1-4','p3','p0']);assert.equal(j.skin,'p1-4');
  assert.equal((await P.avatar(db,me,{skin:'p3'})).skin,'p3');assert.ok(!('first' in await P.avatar(db,me,{})));await assert.rejects(P.avatar(db,me,{skin:'p1-1'}),{message:'bad_skin'});
  await give('fig','p1-4');assert.equal((await P.avatar(db,me,{})).skin,'p1-4');await give('fig');assert.equal((await P.avatar(db,me,{})).skin,'p0');
  docs.set('phase02_city_avatar/x',{});for(const [a,s] of [['0x1',['p3']],[mineOf('fig'),['p2-1']],[mineOf('fig'),'p3']]) await assert.rejects(P.setFigures(db,a,s,''),{message:'invalid_request'});
});
test('近くの人だけ・隠した人は出ない・番号に ID は入らない・手を振る',async()=>{
  await give('A','p3');await give('B','p1-2');await give('F','p3x');await give('H','p3');await give('Z','p3');
  const a=await enter('A',[0,0,0],{skin:'p3'}),b=await enter('B',[5,0,0],{skin:'p1-2'}),far=await enter('F',[500,0,0],{skin:'p3x'}),h=await enter('H',[1,0,0],{skin:'p3',hide:true}),none=await enter('N',[2,0,0],{hide:true});
  b.send('{"e":"wave"}');await wait(1150);
  const last=a.got.at(-1);assert.equal(last.l.length,1);assert.deepEqual([last.l[0].p,last.l[0].e,last.l[0].c],[[5,0,0],'wave',1]);assert.deepEqual(Object.values(a.got[0].s),[{n:'B',s:'p1-2'}]);assert.ok(!JSON.stringify(a.got).includes('SP-'));
  assert.equal(far.got.length,0);assert.equal(h.got.at(-1).l.length,2);assert.equal(none.got.at(-1).l.length,2);   // 隠した人は、見えるが見られない
  await P.avatar(db,who('B'),{hide:true});await wait(1100);assert.deepEqual(a.got.at(-1).l,[]);
  const b2=await enter('B',[0,0,0]);await wait(30);assert.equal(b.code,4009);assert.deepEqual(b.got.at(-1),{x:4009});   // 同じ人は 1 つだけ
  a.send('{"p":[1e9,0,0],"r":0}');a.send('{"p":["1",0,0],"r":0}');await wait(30);assert.deepEqual([...P._people.values()].find(p=>p.name==='A').p,[0,0,0]);
  for(let i=0;i<20;i++) a.send('{"p":[1,1,1],"r":0,"m":1}');await wait(60);assert.equal(a.code,4008);
  const big=await enter('Z',[0,0,0],{skin:'p3'});big.send('x'.repeat(2000));await wait(60);assert.equal(big.code,1009);
  for(const w of [b2,far,h,none]) w.close();await wait(60);assert.equal(P._people.size,0);
});
test('決めたリアクションだけが届く。選んでいない人も、住民の姿で最初から見える',async()=>{
  const a=await enter('RA',[0,0,0]),b=await enter('RB',[1,0,0]);b.send('{"e":"party"}');await wait(1150);assert.deepEqual([a.got.at(-1).l[0].e,a.got.at(-1).l[0].c],['party',1]);assert.equal(Object.values(a.got.find(m=>m.s).s)[0].s,'p0');
  b.send('{"e":"<b>"}');await wait(1100);assert.equal(a.got.at(-1).l[0].c,1);a.close();b.close();await wait(60);
});
test('切ったら、つながっている人も止まる',async()=>{const a=await enter('A',[0,0,0]);P.configure({on:false});await wait(1100);assert.equal(a.code,4001);assert.deepEqual(a.got.at(-1),{x:4001});assert.equal(P._people.size,0);});
