'use strict';
/* 2027-01-13 0:00（日本時間）から、公式パスの無い人が画面から直接書く所を閉める規則（firestore.rules の passOnlyFrom）を確かめる。
   この PC の試験用データベースだけ。本番にはつながらない。架空プロジェクトを毎回新しく作る。
   書くだけでなく読むほうも（監査 A1R-001）。1 件ずつ・一覧・画面と同じ絞りこみの 3 通りで、本人の分だけは残ることも見る。
   画面が書く形をそのまま送り、閉める前（日時はそのまま）・閉めた後（日時を過去に置きかえた写し）・その時刻をまたぐとき、の 3 通り。
   node tools/phase02/check-close-rules.cjs [firestore.rules の場所] [回数=5]   ポートは FS_PORT（既定 8171） */
const fs=require('node:fs'),path=require('node:path'),{randomBytes}=require('node:crypto');
const file=process.argv[2]||path.join(__dirname,'../../firestore.rules'),N=+(process.argv[3]||5),HOST='http://127.0.0.1:'+(process.env.FS_PORT||'8171'),P='demo-close-'+randomBytes(4).toString('hex'),DB=`projects/${P}/databases/(default)/documents`;
const enc=v=>v===null?{nullValue:null}:typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:Number.isInteger(v)?{integerValue:String(v)}:v instanceof Date?{timestampValue:v.toISOString()}:Array.isArray(v)?{arrayValue:{values:v.map(enc)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,enc(x)]))}};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),now=Math.floor(Date.now()/1000);
const token=uid=>b64({alg:'none',typ:'JWT'})+'.'+b64({iss:'https://securetoken.google.com/'+P,aud:P,sub:uid,user_id:uid,iat:now,exp:now+3600,auth_time:now,firebase:{sign_in_provider:'custom',identities:{}}})+'.';
const commit=async(writes,auth)=>{const r=await fetch(`${HOST}/v1/${DB}:commit`,{method:'POST',headers:{authorization:'Bearer '+auth,'content-type':'application/json'},body:JSON.stringify({writes})});return {ok:r.ok,s:r.status,m:r.ok?'':await r.text()};};
const W=(doc,data,o={})=>({update:{name:DB+'/'+doc,fields:enc(data).mapValue.fields},...(o.new?{currentDocument:{exists:false}}:{}),...(o.mask?{updateMask:{fieldPaths:o.mask}}:{}),...(o.inc?{updateTransforms:[{fieldPath:o.inc,increment:{integerValue:'1'}}]}:{})});
const seed=async docs=>{const r=await commit(docs.map(([d,x])=>W(d,x)),'owner');if(!r.ok)throw Error('seed '+r.m.slice(0,300));};
const hex=n=>randomBytes(n).toString('hex'),addr=()=>'0x'+hex(20),mixed=a=>'0x'+[...a.slice(2)].map((c,i)=>i%2?c.toUpperCase():c).join('');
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
const text=fs.readFileSync(file,'utf8'),DATE="timestamp.date(2027, 1, 12) + duration.value(15, 'h')";
const load=async at=>{if(text.split(DATE).length!==2&&!process.env.BEFORE)throw Error('passOnlyFrom の日時が見つからない');const content=at?text.replace(DATE,`timestamp.value(${at})`):text;
  const r=await fetch(`${HOST}/emulator/v1/projects/${P}:securityRules`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({rules:{files:[{name:'security.rules',content}]}})});if(!r.ok)throw Error('rules '+(await r.text()).slice(0,900));};
const why=m=>/maximum of \d+ expressions|expressions? .*limit/i.test(m)?'式が上限':/access call|Service call error|too many/i.test(m)?'見に行く回数が上限':/evaluation error/i.test(m)?'評価の失敗':'条件で断り';
const id=()=>'x'+hex(8),D=()=>new Date(),upd=(doc,data)=>W(doc,data,{mask:Object.keys(data)}),del=doc=>({delete:DB+'/'+doc}),inc=(doc,f,also)=>({...W(doc,also||{},{mask:Object.keys(also||{})}),updateTransforms:[{fieldPath:f,increment:{integerValue:'1'}}]});
const add1=(doc,f,g,w)=>({transform:{document:DB+'/'+doc,fieldTransforms:[{fieldPath:f,increment:{integerValue:'1'}},{fieldPath:g,appendMissingElements:{values:[{stringValue:w}]}}]}});
const post=(p,o={})=>({title:'t',body:'b',tags:'経験',displayName:'n',address:p.a,userId:p.uid,goodUsers:[],goodCount:0,changeUsers:[],changeCount:0,createdAt:D(),updatedAt:D(),...o});
const put=async(doc,data)=>{await seed([[doc,data]]);return doc;};
const other=()=>person({sub:'plus'});
const drafts=(p,n)=>W('plan_counts/'+(p.spid2?p.spid:p.uid),{drafts:n,updatedAt:D()},{mask:['drafts','updatedAt']});
const counts=(p,n)=>put('plan_counts/'+(p.spid2?p.spid:p.uid),{drafts:n,updatedAt:D(),migratedUids:[p.uid]});
/* 画面が直接書く所。作る人 p → 送る書き込み。 plan: 月額プランだけの人でも前は書けた所（閉める前の比べに使う） */
const WRITES={
  '投稿':{plan:1,f:async p=>[W('posts/'+id(),post(p),{new:true}),use(p,'post')]},
  'クエストのための投稿':{plan:1,f:async p=>{const q=id();await seed([['sp_quests/'+q,{title:'q',status:'OPEN'}],['sp_quests/'+q+'/commits/'+p.a,{name:'n'}]]);return [W('posts/'+id(),post(p,{questId:q}),{new:true})];}},
  '投稿の書き直し':{plan:1,f:async p=>[upd(await put('posts/'+id(),post(p)),{title:'t2',body:'b2',updatedAt:D()})]},
  'Good':{plan:1,f:async p=>{const o=await other(),d='posts/'+id();await put(d,post(o));return [W('post_good_impacts/'+id(),{postId:d.slice(6),postAuthor:o.a,fromAddress:p.w,reasons:['r'],note:'',createdAt:D()},{new:true}),add1(d,'goodCount','goodUsers',p.w)];}},
  'Change':{plan:1,f:async p=>{const o=await other(),d='posts/'+id();await put(d,post(o));return [W('post_changes/'+id(),{postId:d.slice(6),postAuthor:o.a,fromAddress:p.w,target:'t',reason:'r',proposal:'p',suggestion:'p',status:'pending',createdAt:D()},{new:true}),add1(d,'changeCount','changeUsers',p.w)];}},
  'Change の採用':{plan:1,f:async p=>{const o=await other(),d='posts/'+id();await put(d,post(p,{acceptedChangeCount:0}));const c=await put('post_changes/'+id(),{postId:d.slice(6),fromAddress:o.a,status:'pending'});return [upd(c,{status:'accepted',acceptedAt:D(),acceptedBy:p.a}),inc(d,'acceptedChangeCount',{lastChangedAt:D()})];}},
  'Change の反映（記録）':{plan:1,f:async p=>{const d='posts/'+id();await put(d,post(p));const c=await put('post_changes/'+id(),{postId:d.slice(6),fromAddress:addr(),status:'accepted'});return [upd(c,{reflectedAt:D(),reflectedBy:p.a,reflectionNote:'n'})];}},
  'Change の反映（数）':{plan:1,f:async p=>[inc(await put('posts/'+id(),post(p,{reflectedChangeCount:0})),'reflectedChangeCount',{lastChangedAt:D()})]},
  '募集':{plan:1,f:async p=>[W('knowledge_requests/'+id(),req(p),{new:true}),use(p,'request')]},
  '募集への回答':{plan:1,f:async p=>{const o=await person({sub:'plus',two:true}),q=await openReq(o);return [answer(p,q,o),bump(q),use(p,'answer')];}},
  '回答の数だけ増やす':{plan:1,f:async()=>[bump(await openReq(await other()))]},
  '回答の採用（運営から）':{plan:1,f:async p=>{const o=await person({sub:'plus',two:true}),q=await openReq(p),a=id();await put('knowledge_answers/'+a,{requestId:q,requestAuthor:p.a,answerAuthor:o.a,status:'submitted'});return [upd('knowledge_answers/'+a,{status:'accepted',acceptedAt:D()}),upd('knowledge_requests/'+q,{status:'awarded',acceptedAnswerId:a,acceptedAnswerAuthor:o.a,awardedAt:D(),settlementStatus:'treasury_review'})];}},
  '回答の採用（懸賞）':{plan:1,f:async p=>{const o=await person({sub:'plus',two:true}),q=id(),a=id(),r=req(p,{settlementStatus:'uncommitted',bounty:3});delete r.rewardPolicy;await put('knowledge_requests/'+q,r);await put('knowledge_answers/'+a,{requestId:q,requestAuthor:p.a,answerAuthor:o.a,status:'submitted'});return [upd('knowledge_answers/'+a,{status:'accepted',acceptedAt:D()}),upd('knowledge_requests/'+q,{status:'awarded',acceptedAnswerId:a,acceptedAnswerAuthor:o.a,awardedAt:D(),settlementStatus:'pending_distribution'}),W('emuer_bounty_claims/'+id(),{requestId:q,requestAuthor:p.a,recipient:o.a,amount:3,status:'pending',createdAt:D()},{new:true})];}},
  '下書き':{plan:1,f:async p=>{await counts(p,2);return [W('knowledge_drafts/'+id(),{owner:p.a,title:'t'},{new:true}),drafts(p,3)];}},
  '下書きの書き直し':{plan:1,f:async p=>[upd(await put('knowledge_drafts/'+id(),{owner:p.a,title:'t'}),{title:'t2'})]},
  '残高の表示の写し':{plan:1,f:async p=>[W('emuer_rate/'+p.a,{v:1})]},
  '議論を立てる':{f:async p=>[W('discussion_rooms/'+id(),{author:p.a,topic:'t',lastActiveAt:1},{new:true})]},
  '議論の時刻':{plan:1,f:async()=>[upd(await put('discussion_rooms/'+id(),{author:addr(),topic:'t',lastActiveAt:1}),{lastActiveAt:2})]},
  '議論の結論':{plan:1,f:async p=>[W('discussion_conclusions/'+id(),{author:p.a,conclusion:'c'},{new:true})]},
  'ギルドの議題':{f:async p=>[W('sp_votes/'+id(),{createdBy:p.a,kind:'free',guildId:'learn',title:'t',options:[{id:'a'},{id:'b'}],closesAt:9e12},{new:true})]},
  '議題を早く締める':{plan:1,f:async p=>[upd(await put('sp_votes/'+id(),{createdBy:p.a,closesAt:9000}),{closesAt:8000})]},
  '投票':{plan:1,f:async p=>{const v=await put('sp_votes/'+id(),{kind:'free'});return [W(v+'/ballots/'+p.a,{optionId:'a'},{new:true})];}},
  '投票（特殊ギルド）':{f:async p=>{const v=await put('sp_votes/'+id(),{kind:'special'});return [W(v+'/ballots/'+p.a,{optionId:'a'},{new:true})];}},
  'クエストを受ける':{plan:1,f:async p=>{const q=await put('sp_quests/'+id(),{title:'q',status:'OPEN'});return [W(q+'/commits/'+p.a,{name:'n',tookAt:1},{new:true})];}},
  'クエストの報告':{plan:1,f:async p=>{const q='sp_quests/'+id();await seed([[q,{title:'q',status:'OPEN',series:'general',questNumber:2}],[q+'/commits/'+p.a,{name:'n'}]]);return [W(q+'/logs/'+id(),{author:p.a,body:'b',kind:'やってみた',images:['data:image/jpeg;base64,AAAA','data:image/jpeg;base64,AAAA','data:image/jpeg;base64,AAAA']},{new:true})];}},
  '自分の宿題':{plan:1,f:async p=>[W('sp_tasks/'+p.uid+'/items/'+id(),{title:'t',done:false,createdAt:1},{new:true})],soft:1},
  'ギルドに入る':{plan:1,f:async p=>[W('sp_guild_members/learn/joins/'+p.a,{name:'n',at:1},{new:true})]},
  'ギルドを応援':{plan:1,f:async p=>[W('sp_guild_members/learn/supports/'+p.a,{name:'n',at:1},{new:true})]},
  '公園に出す':{plan:1,f:async p=>[W('sp_park/'+id(),{by:p.a,title:'t',kind:'board'},{new:true})]},
  '公園に乗る':{plan:1,f:async p=>{const k=await put('sp_park/'+id(),{by:addr(),title:'t'});return [W(k+'/joins/'+p.a,{name:'n'},{new:true})];}},
  '公園の自分の分をしまう':{plan:1,f:async p=>[upd(await put('sp_park/'+id(),{by:p.a,title:'t'}),{hidden:true})]},
  '知恵の引用':{plan:1,f:async p=>{const w=await put('sp_wisdom/'+id(),{author:addr()});return [W(w+'/cites/'+p.a,{name:'n',citedAt:1},{new:true})];}},
  '星の並び':{plan:1,f:async p=>[W('sp_star_layouts/'+p.uid,{slots:[],customs:[],completed:{},updatedAt:1},{new:true})]},
};
/* 閉めた後も、無料の人ができること */
const KEEP={
  '自分の投稿を消す':async p=>[del(await put('posts/'+id(),post(p)))],
  '自分の下書きを消す':async p=>{await counts(p,2);return [del(await put('knowledge_drafts/'+id(),{owner:p.a})),drafts(p,1)];},
  '自分の募集を取り下げる':async p=>[del('knowledge_requests/'+await openReq(p))],
  'ギルドから抜ける':async p=>[del(await put('sp_guild_members/learn/joins/'+p.a,{name:'n',at:1}))],
  'クエストを降りる':async p=>[del(await put('sp_quests/'+id()+'/commits/'+p.a,{name:'n'}))],
  '名前などの更新（ログイン）':async p=>{await put('ches_accounts/'+p.uid,{uid:p.uid,displayName:'a'});return [upd('ches_accounts/'+p.uid,{displayName:'b',lastLogin:D()})];},
  '自分のウォレットの登録（ログイン）':async p=>{await commit([del('ches_wallets/'+p.c)],'owner');return [W('ches_wallets/'+p.c,{uid:p.uid},{new:true})];},
};
/* 読む所。[場所, 中身(o=持ち主), 画面と同じ絞りこみ] 。mine: 本人の分なら、パスが無くても読める（get＝1 件ずつだけ／all＝絞りこみも） */
const eq=(f,v)=>({where:{fieldFilter:{field:{fieldPath:f},op:'EQUAL',value:enc(v)}}}),isIn=(f,...v)=>({where:{fieldFilter:{field:{fieldPath:f},op:'IN',value:enc(v)}}}),newest={orderBy:[{field:{fieldPath:'createdAt'},direction:'DESCENDING'}]};
const READS={
  '回答':{d:o=>['knowledge_answers/'+id(),{requestId:'r1',answerAuthor:o.a,requestAuthor:o.a,status:'submitted',createdAt:D()}],q:[()=>eq('requestId','r1'),o=>eq('answerAuthor',o.a)]},
  '募集':{d:o=>['knowledge_requests/'+id(),{author:o.a,status:'open',createdAt:D()}],q:[()=>newest]},
  'Change':{d:o=>['post_changes/'+id(),{postId:'p1',fromAddress:o.a,status:'pending',createdAt:D()}],q:[()=>eq('postId','p1'),o=>isIn('fromAddress',o.a,o.c)]},
  'Good の理由':{d:o=>['post_good_impacts/'+id(),{postId:'p1',fromAddress:o.a,createdAt:D()}],q:[()=>eq('postId','p1')]},
  '懸賞の受け取り':{d:o=>['emuer_bounty_claims/'+id(),{recipient:o.a,requestAuthor:o.a,createdAt:D()}],q:[()=>newest]},
  '投稿':{d:o=>['posts/'+id(),{address:o.a,title:'t',goodUsers:[o.a],createdAt:D()}],q:[()=>newest,o=>({where:{fieldFilter:{field:{fieldPath:'goodUsers'},op:'ARRAY_CONTAINS_ANY',value:enc([o.a])}}})],mine:'all',mq:o=>isIn('address',o.a,o.c)},
  '議論の部屋':{d:o=>['discussion_rooms/'+id(),{author:o.a,topic:'t'}]},
  '議論の結論':{d:o=>['discussion_conclusions/'+id(),{author:o.a,conclusion:'c',createdAt:D()}],q:[()=>newest],mine:'all',mq:o=>isIn('author',o.a,o.c)},
  '名前と写真':{d:o=>['user_profiles/'+o.a,{displayName:'n'}],mine:'get'},
  'ランキングの印':{d:o=>['rank_badges/'+o.a,{badges:['x']}],mine:'get'},
  'EVOLVE の印':{d:o=>['evolve_users/'+o.a,{v:1}],mine:'get'},
  'GENESIS の印':{d:o=>['airdrop_registrations/'+o.a,{v:1}],mine:'get'},
  '残高の表示の写し':{d:o=>['emuer_rate/'+o.a,{v:1}],mine:'get'},
  '読みもの':{d:()=>['sp_docs/'+id(),{title:'t'}]},
  'いま開いている人':{d:o=>['sp_active_users/wallet_'+o.a,{ts:Date.now()}],q:[()=>({where:{fieldFilter:{field:{fieldPath:'ts'},op:'GREATER_THAN_OR_EQUAL',value:enc(1)}}})]},
  '議題':{d:o=>['sp_votes/'+id(),{createdBy:o.a,createdAt:1}],q:[()=>newest]},
  '投票':{d:o=>['sp_votes/v1/ballots/'+o.a,{optionId:'a'}],mine:'get'},
  'クエスト':{d:()=>['sp_quests/'+id(),{title:'q',createdAt:1}]},
  'クエストを受けた人':{d:o=>['sp_quests/q1/commits/'+o.a,{name:'n'}],mine:'get'},
  'クエストの報告':{d:o=>['sp_quests/q1/logs/'+id(),{author:o.a,body:'b'}]},
  'クエストの番号':{d:()=>['sp_quest_numbers/'+id(),{questId:'q'}]},
  'クエストの通し番号':{d:()=>['sp_quest_counters/'+id(),{n:1}]},
  'ギルドに関われる人':{d:o=>['sp_trust/'+o.a,{v:1}],mine:'get'},
  'ギルド':{d:()=>['sp_guilds/'+id(),{name:'g'}]},
  'ギルドのまとめ':{d:()=>['sp_guild_members/'+id(),{v:1}]},
  'ギルドの参加者':{d:o=>['sp_guild_members/learn/joins/'+o.a,{name:'n'}],mine:'get'},
  'ギルドの応援':{d:o=>['sp_guild_members/learn/supports/'+o.a,{name:'n'}],mine:'get'},
  '公園':{d:o=>['sp_park/'+id(),{by:o.a,title:'t'}]},
  '公園に乗った人':{d:o=>['sp_park/k1/joins/'+o.a,{name:'n'}],mine:'get'},
  '知恵':{d:o=>['sp_wisdom/'+id(),{author:o.a}]},
  '知恵の引用':{d:o=>['sp_wisdom/w1/cites/'+o.a,{name:'n'}],mine:'get'},
  'トレジャリー':{d:()=>['sp_treasury/'+id(),{amount:1}]},
  'パスの一覧':{d:o=>['paid_users/'+o.a+'x',{address:o.a}]},
};
/* 自分だけが読める記録（パスポート・契約・残高・自分の控え）。前も後も、本人は読め、ほかの人は読めない */
const SELF={
  'アカウント':o=>['ches_accounts/'+o.uid,{uid:o.uid}],'確かめた名義':o=>['ches_verified_accounts/'+o.uid,null],'パスポート':o=>['sp_identities/'+o.spid,null],'ウォレットの登録':o=>['ches_wallets/'+o.a,null],
  '契約':o=>['subscriptions/'+o.uid,{plan:'light',status:'active'}],'付与':o=>['entitlements/'+o.uid,{plan:'plus'}],'今月の回数':o=>[o.counter,null],'下書きの数':o=>['plan_counts/'+o.spid,{drafts:1}],
  'アプリ内の残高':o=>['emuer_offchain/'+o.a,{v:1}],'下書き':o=>['knowledge_drafts/'+id(),{owner:o.a}],'星の並び':o=>['sp_star_layouts/'+o.uid,{v:1}],'宿題':o=>['sp_tasks/'+o.uid+'/items/'+id(),{title:'t'}],'Camellia':o=>['camellia_users/'+o.uid,{v:1}],'入場の印':o=>['sp_entrants/'+o.a,{v:1}],
};
const auth=t=>({'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})});
const got=async r=>{const m=await r.text();return {ok:r.ok&&!/"error"\s*:/.test(m),s:r.status,m:r.ok?m:m};};
const getOne=async(doc,t)=>got(await fetch(`${HOST}/v1/${DB}/${doc}`,{headers:auth(t)}));
const query=async(coll,q,t)=>{const p=coll.split('/'),c=p.pop();return got(await fetch(`${HOST}/v1/${DB}${p.length?'/'+p.join('/'):''}:runQuery`,{method:'POST',headers:auth(t),body:JSON.stringify({structuredQuery:{from:[{collectionId:c}],limit:30,...q}})}));};
const HOLD={'パス':{pass:'lower'},'パス・大文字まじり':{pass:'mixed',caps:true},'パス・住所2つ':{pass:'lower',two:true},'パス・住所2つ・大文字・切れた付与と契約':{pass:'ches',two:true,caps:true,grant:'light',over:true,sub:'light',subStatus:'canceled',used:{answer:1,request:1,post:2}},'パスと pro の契約':{pass:'lower',sub:'pro'}};
const NONE={'無料':{},'light の契約':{sub:'light'},'pro の契約':{sub:'pro'},'plus の付与だけ':{grant:'plus'}};
const make=async k=>{const p=await person(k);return {...p,w:p.a};};
const guest=async()=>{const uid='anon'+hex(8),a=addr();return {a,c:a,w:a,uid,spid:'SP-0',counter:'plan_usage/'+uid,used:null,spid2:false,t:token(uid)};};
(async()=>{
  let bad=0,good=0;const row=async(name,want,f)=>{let hit=0;const cause={};await Promise.all(Array.from({length:N},async()=>{const x=await f();if(x.ok===want)return hit++;const w=x.ok?'通ってしまった':why(x.m);cause[w]=(cause[w]||0)+1;if(process.env.DBG&&!x.ok)console.log('   '+x.m.slice(0,900));}));
    if(hit===N)good++;else{bad++;console.log('NG '+(want?'通る　':'断る　')+name+' '+hit+'/'+N+' '+JSON.stringify(cause));}};
  const run=async(k,f)=>{const p=k==='guest'?await guest():await make(k);return commit(await f(p),p.t);};
  await load();   // 閉める前: 月額プランの人も、パスの人も、今までどおり
  for(const [n,w] of Object.entries(WRITES)){if(w.plan)await row('前 '+n+' light の契約',true,()=>run({sub:'light'},w.f));for(const [h,k] of Object.entries(HOLD))await row('前 '+n+' '+h,true,()=>run(k,w.f));}
  console.log('閉める前 '+good+' 通り');if(process.env.BEFORE)process.exit(bad?1:0);   // BEFORE=1: 閉める規則の無い版（比べる用）
  let g0=good;
  const people=async k=>k==='none'?{t:'',a:addr(),c:addr()}:k==='guest'?guest():make(k),coll=d=>d.split('/').slice(0,-1).join('/');
  const EVERY={...NONE,'ゲスト':'guest','ログインなし':'none'},LOGIN=new Set(['回答','募集','Change','Good の理由','懸賞の受け取り']);
  const reads=async(label,k,want,name,w)=>{   // ほかの人の記録: 1 件・一覧・画面と同じ絞りこみ
    await row(label+' 1件',want,async()=>{const p=await people(k),[d,x]=w.d(await other());await seed([[d,x]]);return getOne(d,p.t);});
    await row(label+' 一覧',want,async()=>{const p=await people(k),[d,x]=w.d(await other());await seed([[d,x]]);return query(coll(d),{},p.t);});
    for(const [i,q] of (w.q||[]).entries())await row(label+' 絞りこみ'+(i+1),want,async()=>{const p=await people(k),o=await other(),[d,x]=w.d(o);await seed([[d,x]]);return query(coll(d),q(o),p.t);});};
  const mine=async(label,k,w)=>{await row(label+' 自分の分',true,async()=>{const p=await people(k),[d,x]=w.d(p);await seed([[d,x]]);return getOne(d,p.t);});if(w.mq)await row(label+' 自分の分の絞りこみ',true,async()=>{const p=await people(k),[d,x]=w.d(p);await seed([[d,x]]);return query(coll(d),w.mq(p),p.t);});};
  const self=async t=>{for(const [n,f] of Object.entries(SELF))for(const [h,k] of Object.entries({'無料':{},'light の契約':{sub:'light'},'パス':{pass:'lower'}})){await row(t+' 本人だけ '+n+' '+h,true,async()=>{const p=await make(k),[d,x]=f(p);if(x)await seed([[d,x]]);return getOne(d,p.t);});await row(t+' 他人の '+n+' '+h,false,async()=>{const p=await make(k),[d,x]=f(await make({}));if(x)await seed([[d,x]]);return getOne(d,p.t);});}};
  for(const [n,w] of Object.entries(READS))for(const [h,k] of Object.entries({...EVERY,'パス':{pass:'lower'}}))await reads('前 読む '+n+' '+h,k,!(k==='none'&&LOGIN.has(n)),n,w);
  await self('前');console.log('閉める前に読む '+(good-g0)+' 通り');g0=good;
  await load(Math.floor(Date.UTC(2026,0,1)));   // 閉めた後
  for(const [n,w] of Object.entries(WRITES)){for(const [h,k] of Object.entries(HOLD))await row('後 '+n+' '+h,true,()=>run(k,w.f));for(const [h,k] of Object.entries({...NONE,'ゲスト':'guest'}))await row('後 '+n+' '+h,false,()=>run(k,w.f));}
  for(const [n,f] of Object.entries(KEEP))for(const k of [{},{sub:'light'},{pass:'lower'}])await row('後も通る '+n+' '+JSON.stringify(k),true,()=>run(k,f));
  console.log('閉めた後に書く '+(good-g0)+' 通り');g0=good;
  for(const [n,w] of Object.entries(READS)){for(const [h,k] of Object.entries(HOLD))await reads('後 読む '+n+' '+h,k,true,n,w);for(const [h,k] of Object.entries(EVERY))await reads('後 読む '+n+' '+h,k,false,n,w);
    if(w.mine)for(const [h,k] of Object.entries({...NONE,'住所2つの無料':{two:true}}))await mine('後 読む '+n+' '+h,k,w);}
  await self('後');
  for(const k of ['none','guest',{}])await row('後 入場者の合計は誰でも '+JSON.stringify(k),true,async()=>{const p=await people(k);await seed([['sp_stats/global',{n:1}]]);return getOne('sp_stats/global',p.t);});
  // 1 画面で続けて読む形。いちばん多く見に行く人（住所 2 つ・大文字・一覧の最後の書き方）が、40 個を同時に・1 回の頼みで 30 件ずつ・70 件の一覧を読む
  for(const [h,k] of Object.entries(HOLD)){await row('後 40個を同時に読む '+h,true,async()=>{const p=await make(k),o=await other(),ds=Object.values(READS).map(w=>w.d(o));await seed(ds);const rs=await Promise.all([...ds,...ds.slice(0,8)].map(([d],i)=>i%2?getOne(d,p.t):query(coll(d),{},p.t)));return rs.find(x=>!x.ok)||rs[0];});
    await row('後 まとめて30件 '+h,true,async()=>{const p=await make(k),o=await other(),ds=Object.values(READS).slice(0,30).map(w=>w.d(o));await seed(ds);return got(await fetch(`${HOST}/v1/${DB}:batchGet`,{method:'POST',headers:auth(p.t),body:JSON.stringify({documents:ds.map(([d])=>DB+'/'+d)})}));});
    await row('後 70件の一覧 '+h,true,async()=>{const p=await make(k),q='sp_quests/'+id();await seed(Array.from({length:70},()=>[q+'/commits/'+addr(),{name:'n'}]));const x=await query(q+'/commits',{limit:300},p.t);return x.ok&&(x.m.match(/"document"/g)||[]).length===70?x:{ok:false,m:x.m};});}
  console.log('閉めた後に読む '+(good-g0)+' 通り');g0=good;
  // 運営はパスの記録が無くてもできる。他人の名前を使っても、パスの人にはなれない
  {const own='0x66a676fdb1d45914472d3e0b53c75c8d0cfd2a98',boss=async()=>{const uid='wallet:'+own;await seed([['ches_verified_accounts/'+uid,{uid,walletAddress:own,chesAddress:own}]]);return {a:own,uid,t:token(uid)};};
    await row('後 運営がクエストを閉じる',true,async()=>{const b=await boss();return commit([upd(await put('sp_quests/'+id(),{owner:addr(),status:'OPEN'}),{status:'CLOSED',closedAt:1})],b.t);});
    for(const [n,w] of Object.entries(READS))await row('後 運営が読む '+n,true,async()=>{const b=await boss(),[d,x]=w.d(await other());await seed([[d,x]]);const r=await getOne(d,b.t);return r.ok?query(coll(d),{},b.t):r;});
    await row('後 運営が周回を認める',true,async()=>{const b=await boss();return commit([upd(await put('sp_quests/'+id()+'/commits/'+addr(),{name:'n'}),{approved:true,approvedAt:1,approvedBy:own,approvedRounds:1,lastApprovedAt:1})],b.t);});}
  await row('後 無料の人が、パスの人の名前で投票',false,async()=>{const h=await make({pass:'lower'}),p=await make({});return commit([W('sp_guild_members/learn/joins/'+h.a,{name:'n',at:1},{new:true})],p.t);});
  await row('後 無料の人が、自分にパスの記録を作る',false,async()=>{const p=await make({});return commit([W('paid_users/'+p.a,{address:p.a},{new:true})],p.t);});
  console.log('運営・なりすまし '+(good-g0)+' 通り');g0=good;
  const at=Date.now()+4000;await load(at);const w=WRITES['ギルドに入る'].f;   // 時刻をまたぐ
  await row('時刻の前 無料',true,()=>run({},w));await new Promise(r=>setTimeout(r,Math.max(0,at+600-Date.now())));await row('時刻の後 無料',false,()=>run({},w));await row('時刻の後 パス',true,()=>run({pass:'lower'},w));
  await row('時刻の後 無料が読む',false,async()=>{const p=await make({}),[d,x]=READS['募集'].d(await other());await seed([[d,x]]);return getOne(d,p.t);});await row('時刻の後 パスが読む',true,async()=>{const p=await make({pass:'lower'}),[d,x]=READS['募集'].d(await other());await seed([[d,x]]);return getOne(d,p.t);});
  const jst=new Date(Date.UTC(2027,0,12,15)).toLocaleString('sv-SE',{timeZone:'Asia/Tokyo'});if(jst!=='2027-01-13 00:00:00')throw Error(jst);
  console.log((bad?'NG ':'PASS ')+'close-rules good='+good+' bad='+bad+' ×'+N);process.exit(bad?1:0);
})().catch(e=>{console.log('NG '+e.stack);process.exit(1);});
