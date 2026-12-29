'use strict';
/* A1-010: 募集・回答・投稿の保存を、firestore.rules だけで何度も確かめる（この PC の試験用データベースだけ。本番にはつながらない）。
   いろいろな会員で「許すべき書き込みが毎回通る・断るべき書き込みが毎回断られる」を見る。架空プロジェクトを毎回新しく作り、ほかの試験とは混ざらない。
   node tools/phase02/check-answer-rules.cjs [firestore.rules の場所] [回数=20]   ポートは FS_PORT（既定 8171） */
const fs=require('node:fs'),path=require('node:path'),{randomBytes}=require('node:crypto');
const file=process.argv[2]||path.join(__dirname,'../../firestore.rules'),N=+(process.argv[3]||20),HOST='http://127.0.0.1:'+(process.env.FS_PORT||'8171'),P='demo-a1010-'+randomBytes(4).toString('hex'),DB=`projects/${P}/databases/(default)/documents`;
const enc=v=>v===null?{nullValue:null}:typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:Number.isInteger(v)?{integerValue:String(v)}:v instanceof Date?{timestampValue:v.toISOString()}:Array.isArray(v)?{arrayValue:{values:v.map(enc)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,enc(x)]))}};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),now=Math.floor(Date.now()/1000);
const token=uid=>b64({alg:'none',typ:'JWT'})+'.'+b64({iss:'https://securetoken.google.com/'+P,aud:P,sub:uid,user_id:uid,iat:now,exp:now+3600,auth_time:now,firebase:{sign_in_provider:'custom',identities:{}}})+'.';
const commit=async(writes,auth)=>{const r=await fetch(`${HOST}/v1/${DB}:commit`,{method:'POST',headers:{authorization:'Bearer '+auth,'content-type':'application/json'},body:JSON.stringify({writes})});return {ok:r.ok,s:r.status,m:r.ok?'':await r.text()};};
const W=(doc,data,o={})=>({update:{name:DB+'/'+doc,fields:enc(data).mapValue.fields},...(o.new?{currentDocument:{exists:false}}:{}),...(o.mask?{updateMask:{fieldPaths:o.mask}}:{}),...(o.inc?{updateTransforms:[{fieldPath:o.inc,increment:{integerValue:'1'}}]}:{})});
const seed=async docs=>{const r=await commit(docs.map(([d,x])=>W(d,x)),'owner');if(!r.ok)throw Error('seed '+r.m.slice(0,300));};
const hex=n=>randomBytes(n).toString('hex'),addr=()=>'0x'+hex(20),mixed=a=>'0x'+[...a.slice(2)].map((c,i)=>i%2?c.toUpperCase():c).join('');
const LIM={light:5,plus:30};
const jm=new Date(Date.now()+9*36e5),month="m"+jm.getUTCFullYear()+"-"+(jm.getUTCMonth()+1);
const A4='0123456789ABCDEFGHJKMNPQRSTVWXYZ',spidOf=()=>'SP-'+Array.from({length:4},()=>[...randomBytes(4)].map(x=>A4[x%32]).join('')).join('-');
/* 会員を作る。pass: 'lower'|'mixed'|'ches'（City の記録の書き方）、sub/grant: 段の名前、two: ウォレットと別の住所を持つ、moved: 契約・付与の参照先が別の uid、used: 今月の回数 */
async function person(k={}){
  const a=addr(),c=k.two?addr():a,uid=k.two?'wallet:'+a:'line:'+hex(8),spid=spidOf(),src=k.moved?'google:'+hex(8):uid,acc={uid,walletAddress:k.caps?mixed(a):a,chesAddress:c,spid,passportBindingVersion:1};
  if(k.nospid){delete acc.spid;delete acc.passportBindingVersion;} if(k.noches)delete acc.chesAddress;
  const d=[['ches_verified_accounts/'+uid,acc],['ches_wallets/'+a,{uid,spid,passportBindingVersion:1}]];if(c!==a)d.push(['ches_wallets/'+c,{uid,spid,passportBindingVersion:1}]);
  if(!k.nospid)d.push(['sp_identities/'+spid,{spid,uids:[uid],...(k.moved?{membershipSources:{grantUid:src,subscriptionUid:src}}:{})}]);
  if(k.pass)d.push(['paid_users/'+(k.pass==='mixed'?mixed(a):k.pass==='ches'?c:a),{address:a}]);
  if(k.sub)d.push(['subscriptions/'+src,{plan:k.sub,status:k.subStatus||'active'}]);
  if(k.grant)d.push(['entitlements/'+src,{plan:k.grant,...(k.over?{expiresAt:new Date(Date.now()-864e5)}:{})}]);
  const counter='plan_usage/'+(k.nospid?uid:spid)+'_r_'+month;if(k.used||!k.nospid)d.push([counter,{...k.used,updatedAt:new Date(),migratedUids:[uid]}]);   // 番号のある人の回数の記録は、サーバーが先に用意する
  await seed(d);return {a,c,uid,spid,counter,used:k.used||null,spid2:!k.nospid,t:token(uid)};
}
const use=(p,kind,step=1)=>W(p.counter,{[kind]:((p.used||{})[kind]||0)+step,updatedAt:new Date()},{mask:[kind,'updatedAt'],new:!p.spid2});
const req=(p,o={})=>({question:'q',context:'c',bounty:1,author:p.a,status:'open',answerCount:0,settlementStatus:'treasury_review',rewardPolicy:'emuer-v2-treasury-1',createdAt:new Date(),...o});
const openReq=async(p,o)=>{const id='r'+hex(8);await seed([['knowledge_requests/'+id,req(p,o)]]);return id;};
const answer=(p,q,asker,o={})=>W('knowledge_answers/a'+hex(8),{requestId:q,requestAuthor:asker.a,answerAuthor:p.a,experience:'e',knowledge:'k',limits:'l',status:'submitted',createdAt:new Date(),...o},{new:true});
const bump=q=>({transform:{document:DB+'/knowledge_requests/'+q,fieldTransforms:[{fieldPath:'answerCount',increment:{integerValue:'1'}}]}});
const why=m=>/maximum of \d+ expressions|expressions? .*limit/i.test(m)?'式が上限':/access call|Service call error|too many/i.test(m)?'記録を見に行く回数が上限':/evaluation error/i.test(m)?'評価の失敗':'条件で断り';
(async()=>{
  let r=await fetch(`${HOST}/emulator/v1/projects/${P}:securityRules`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({rules:{files:[{name:'security.rules',content:fs.readFileSync(file,'utf8')}]}})});if(!r.ok){console.log('NG rules '+(await r.text()).slice(0,900));process.exit(1);}
  let bad=0,seen={};const row=async(name,want,f)=>{let ok=0,cause={};for(let i=0;i<N;i++){const x=await f(i);if(x.ok===want)ok++;else{const w=x.ok?'通ってしまった':why(x.m);cause[w]=(cause[w]||0)+1;if(!seen[name]&&!x.ok){seen[name]=1;if(process.env.DBG)console.log('   '+x.m.slice(0,1200));}}}
    if(ok!==N)bad++;console.log((ok===N?'OK ':'NG ')+(want?'通る　':'断る　')+name+' '+ok+'/'+N+(ok===N?'':' '+JSON.stringify(cause)));};
  const members={'公式パスだけ':{pass:'lower'},'公式パスだけ・今月 2 回目':{pass:'lower',used:{answer:1,request:1,post:3}},'公式パスだけ・記録が大文字まじり':{pass:'mixed',caps:true},'公式パスだけ・ウォレットと住所が別':{pass:'lower',two:true},'公式パスだけ・住所のほうに記録':{pass:'ches',two:true,used:{answer:1,request:1}},'公式パスだけ・住所の欄が無い':{pass:'lower',noches:true},'公式パスだけ・入り方を結び直した人':{pass:'lower',moved:true,used:{answer:1,request:1}},'公式パス＋期限切れの付与':{pass:'lower',grant:'light',over:true,used:{answer:1,request:1}},'公式パス＋解約した契約':{pass:'lower',sub:'light',subStatus:'canceled',used:{answer:1,request:1}},
    '公式パスだけ・住所が 2 つで大文字まじり・期限切れの付与':{pass:'ches',two:true,caps:true,grant:'light',over:true,sub:'light',subStatus:'canceled',used:{answer:1,request:1}},'回数が light の上限を超えた公式パス':{pass:'lower',grant:'light',used:{answer:12,request:4}},'番号の無い古い会員の募集だけ':{sub:'light',nospid:true},
    'light の契約':{sub:'light'},'light の契約・2 回目':{sub:'light',used:{answer:1,request:1}},'plus の契約':{sub:'plus',used:{answer:1,request:1}},'pro の契約':{sub:'pro'},'light の付与':{grant:'light',used:{answer:1}},'plus の付与・結び直した人':{grant:'plus',moved:true,used:{answer:1,request:1}},'付与と契約と公式パス':{grant:'light',sub:'light',pass:'lower',two:true,used:{answer:1,request:1}}};
  for(const [n,k] of Object.entries(members)){
    if(!k.nospid)await row('回答 '+n,true,async i=>{const asker=await person({sub:'plus',two:i%2===1}),p=await person(k),q=await openReq(asker);return commit([answer(p,q,asker),bump(q),use(p,'answer')],p.t);});
    if(n!=='light の契約・2 回目')await row('募集 '+n,true,async()=>{const p=await person(k);return commit([W('knowledge_requests/r'+hex(8),req(p),{new:true}),use(p,'request')],p.t);});
  }
  for(const [n,k] of [['公式パスだけ',{pass:'lower',used:{post:7}}],['light',{sub:'light',used:{post:1}}],['pro',{sub:'pro',used:{post:99}}],['light・今月はじめて・番号の無い会員',{sub:'light',nospid:true}],['light の付与・番号の無い会員',{grant:'light',nospid:true,two:true}],['公式パス・番号の無い会員',{pass:'ches',two:true,caps:true,nospid:true}],['公式パス・期限切れの付与・住所 2 つ',{pass:'ches',two:true,caps:true,grant:'light',over:true,used:{post:8}}]])await row('投稿 '+n,true,async()=>{const p=await person(k);return commit([W('posts/p'+hex(8),{title:'t',body:'b',tags:'経験',displayName:'n',address:p.a,userId:p.uid,goodUsers:[],goodCount:0,changeUsers:[],changeCount:0,createdAt:new Date(),updatedAt:new Date()},{new:true}),use(p,'post')],p.t);});
  const no=async(name,f)=>row(name,false,f),M={pass:'lower'};
  // 下書きと、クエストのための投稿（2026-12-29）。住所が 2 つで期限切れの付与が残る公式パスの人が、いつも断られていた
  const draft=async(p,have,step=1,o={})=>{const c='plan_counts/'+(p.spid2?p.spid:p.uid);await seed([[c,{drafts:have,updatedAt:new Date(),migratedUids:[p.uid]}]]);return [W('knowledge_drafts/d'+hex(8),{owner:p.a,title:'t',...o},{new:true}),W(c,{drafts:have+step,updatedAt:new Date()},{mask:['drafts','updatedAt']})];};
  const quest=async(p,taken=true)=>{const q='q'+hex(6);await seed([['sp_quests/'+q,{title:'q',status:'OPEN'}],...(taken?[['sp_quests/'+q+'/commits/'+p.a,{name:'n'}]]:[])]);return [W('posts/p'+hex(8),{title:'t',body:'b',tags:'経験',displayName:'n',address:p.a,userId:p.uid,questId:q,goodUsers:[],goodCount:0,changeUsers:[],changeCount:0,createdAt:new Date(),updatedAt:new Date()},{new:true})];};
  for(const [n,k] of Object.entries({...members,'公式パス・住所が 2 つ・期限切れの付与だけ':{pass:'ches',two:true,caps:true,grant:'light',over:true}})){await row('下書き '+n,true,async()=>{const p=await person(k);return commit(await draft(p,2),p.t);});await row('クエストの投稿 '+n,true,async()=>{const p=await person(k);return commit(await quest(p),p.t);});}
  await row('下書き 無料の人の 1 件目',true,async()=>{const p=await person({});return commit(await draft(p,0),p.t);});
  for(const [n,k,have] of [['無料の人の 2 件目',{},1],['light の 31 件目',{sub:'light'},30],['公式パスの 1,001 件目',M,1000],['pro の 1,001 件目',{sub:'pro'},1000]])await no('下書き '+n,async()=>{const p=await person(k);return commit(await draft(p,have),p.t);});
  await no('下書き 数を増やさない',async()=>{const p=await person(M);return commit(await draft(p,2,0),p.t);});await no('下書き ほかの人の名前',async()=>{const p=await person(M);return commit(await draft(p,2,1,{owner:addr()}),p.t);});
  for(const [n,k,t] of [['無料の人',{},true],['期限切れの付与だけの人',{grant:'plus',over:true},true],['受けていない公式パスの人',M,false]])await no('クエストの投稿 '+n,async()=>{const p=await person(k);return commit(await quest(p,t),p.t);});
  {const guest=async f=>{const uid='anon'+hex(8);return f({a:addr(),uid,spid:'x',spid2:false,counter:'plan_usage/'+uid+'_r_'+month,used:null,t:token(uid)});};   // ゲスト（会員の記録が無い）
    await no('ゲスト: 回答',()=>guest(async p=>{const s=await person({sub:'plus'}),q=await openReq(s);return commit([answer(p,q,s),bump(q),use(p,'answer')],p.t);}));await no('ゲスト: 募集',()=>guest(async p=>commit([W('knowledge_requests/r'+hex(8),req(p),{new:true}),use(p,'request')],p.t)));
    await no('ゲスト: クエストの投稿',()=>guest(async p=>commit(await quest(p),p.t)));await no('ゲスト: 下書き',()=>guest(async p=>commit([W('knowledge_drafts/d'+hex(8),{owner:p.a,title:'t'},{new:true})],p.t)));}
  for(const [n,k] of [['見学の人',{}],['解約した人',{sub:'light',subStatus:'canceled'}],['期限切れの付与',{grant:'plus',over:true}]]){await no('回答 '+n,async()=>{const s=await person({sub:'plus'}),p=await person(k),q=await openReq(s);return commit([answer(p,q,s),bump(q),use(p,'answer')],p.t);});await no('募集 '+n,async()=>{const p=await person(k);return commit([W('knowledge_requests/r'+hex(8),req(p),{new:true}),use(p,'request')],p.t);});}
  for(const [kn,k] of [['公式パス',M],['light',{sub:'light'}]]){
    const two=async()=>{const s=await person({sub:'plus'}),p=await person(k);return [s,p,await openReq(s)];};
    await no(kn+': 回数を増やさない回答',async()=>{const [s,p,q]=await two();return commit([answer(p,q,s),bump(q)],p.t);});
    await no(kn+': 回数を 2 つ増やす回答',async()=>{const [s,p,q]=await two();return commit([answer(p,q,s),bump(q),use(p,'answer',2)],p.t);});
    await no(kn+': ほかの人の名前で回答',async()=>{const [s,p,q]=await two(),o=await person(k);return commit([answer(p,q,s,{answerAuthor:o.a}),bump(q),use(p,'answer')],p.t);});
    await no(kn+': 自分の募集に自分で回答',async()=>{const p=await person(k),q=await openReq(p);return commit([answer(p,q,p),bump(q),use(p,'answer')],p.t);});
    await no(kn+': 自分の別の住所の募集に回答',async()=>{const p=await person({...k,two:true}),q=await openReq({...p,a:p.c});return commit([answer(p,q,{a:p.c}),bump(q),use(p,'answer')],p.t);});
    await no(kn+': 同じ人の別のウォレットの募集に回答',async()=>{const p=await person(k),b=addr();await seed([['ches_wallets/'+b,{uid:'x',spid:p.spid,passportBindingVersion:1}]]);const q=await openReq({a:b});return commit([answer(p,q,{a:b}),bump(q),use(p,'answer')],p.t);});
    await no(kn+': 本人が分からない募集に回答',async()=>{const p=await person(k),b=addr();const q=await openReq({a:b});return commit([answer(p,q,{a:b}),bump(q),use(p,'answer')],p.t);});
    await no(kn+': 終わった募集に回答',async()=>{const s=await person({sub:'plus'}),p=await person(k),q=await openReq(s,{status:'awarded'});return commit([answer(p,q,s),bump(q),use(p,'answer')],p.t);});
    await no(kn+': 募集した人を偽って回答',async()=>{const [s,p,q]=await two(),o=await person({sub:'plus'});return commit([answer(p,q,o),bump(q),use(p,'answer')],p.t);});
    await no(kn+': 無い募集に回答',async()=>{const [s,p]=await two();return commit([answer(p,'none'+hex(4),s),use(p,'answer')],p.t);});
    await no(kn+': 採用済みの形で回答',async()=>{const [s,p,q]=await two();return commit([answer(p,q,s,{status:'accepted'}),bump(q),use(p,'answer')],p.t);});
    await no(kn+': 自分のパスポートに番号が無い人の回答',async()=>{const s=await person({sub:'plus'}),p=await person({...k,nospid:true}),q=await openReq(s);return commit([answer(p,q,s),bump(q),use(p,'answer')],p.t);});
  }
  await no('light: 月 6 件目の投稿',async()=>{const p=await person({sub:'light',used:{post:5}});return commit([W('posts/p'+hex(8),{title:'t',body:'b',tags:'経験',displayName:'n',address:p.a,userId:p.uid,goodUsers:[],goodCount:0,changeUsers:[],changeCount:0,createdAt:new Date(),updatedAt:new Date()},{new:true}),use(p,'post')],p.t);});
  await no('light: 月 2 件目の募集',async()=>{const p=await person({sub:'light',used:{request:1}});return commit([W('knowledge_requests/r'+hex(8),req(p),{new:true}),use(p,'request')],p.t);});
  await no('解約した契約と期限切れの付与: 上限の広い段を使えない',async()=>{const s=await person({sub:'plus'}),p=await person({sub:'light',grant:'pro',over:true,used:{answer:5}}),q=await openReq(s);return commit([answer(p,q,s),bump(q),use(p,'answer')],p.t);});
  await no('light: 今月の上限を超える回答',async()=>{const s=await person({sub:'plus'}),p=await person({sub:'light',used:{answer:LIM.light}}),q=await openReq(s);return commit([answer(p,q,s),bump(q),use(p,'answer')],p.t);});
  await no('公式パス: 今月の上限を超える回答',async()=>{const s=await person({sub:'plus'}),p=await person({pass:'lower',used:{answer:LIM.plus}}),q=await openReq(s);return commit([answer(p,q,s),bump(q),use(p,'answer')],p.t);});
  console.log((bad?'NG ':'PASS ')+'answer-rules bad='+bad+' ×'+N+' '+path.resolve(file));process.exit(bad?1:0);
})().catch(e=>{console.log('NG '+e.stack);process.exit(1);});
