'use strict';
const {randomBytes, createHash} = require('node:crypto');
const {generateRegistrationOptions,generateAuthenticationOptions,verifyRegistrationResponse,verifyAuthenticationResponse} = require('./deps.cjs').dep('@simplewebauthn/server');
const {ownerWallets} = require('../../backend/phase02/owner-wallets');

// 確認専用の公開入口（demo-preview.cjs・Cloudflare の一時アドレス）でも、パスキーはそのアドレスの名前で確かめる
const testOrigin = /^https:\/\/(?:localhost:\d{1,5}|[a-z0-9-]+\.(?:trycloudflare\.com|(?:app\.)?lhr\.life))$/.test(process.env.PHASE02_SETUP_ORIGIN || '') ? process.env.PHASE02_SETUP_ORIGIN : 'http://localhost:3036';
const random = () => randomBytes(32).toString('base64url');
const digest = value => createHash('sha256').update(value).digest('hex');
const fault = (status, message) => Object.assign(Error(message), {status});
const cookie = (req,name) => (req.headers.cookie || '').split('; ').find(p=>p.startsWith(name+'='))?.slice(name.length+1);

// Constructed by the loopback emulator launcher, or by live.cjs with live:{origin} for the public entry.
// No browser-supplied UID or SPID in either case.
function createSetup({auth, db, identity, requests,chain,readBalances,trial,proofs,sale,live,shelf}) {
  const origin = live ? live.origin : testOrigin, rpID = new URL(origin).hostname;
  const setCookie = (name,value,age) => name+'='+value+'; HttpOnly; SameSite=Strict; Path='+(live?'/staging/; Secure':'/')+'; Max-Age='+age;
  const state = require('../../backend/phase02/auth-state').authState(db), STAY = live ? 604800 : 1800;   // ログインを覚える秒数（本番は 7 日）
  const keys = db.collection(live ? 'phase02_entry_passkeys' : 'phase02_test_passkeys');
  const stablePay = require('./stable-pay.cjs'), stable = sale ? stablePay.stableShop({db,sale,onArrived:o=>sale.hand?holders.arrived(o.spid,o.wallet,o.item,o.id):null,client:live?live.stable||null:stablePay.clientFromEnv(),returnUrl:origin+'/entry/?billing=stable'}) : null;   // すてぶるペイ（Sandbox）
  if (stable?.ready) setInterval(()=>stable.sweep().catch(()=>{}),60000).unref();
  // 運営が OpenSea から送る形（A）: 支払い済みの一覧と、届いたかの見回り
  // パスの送り先: 本人の署名でつないだウォレットだけ。LINE・Google・パスキーのログイン番号から計算しただけのアドレス（鍵が無い）には、決して送らない
  async function recipient(spid,to) {
    const a=String(to||(await db.collection('phase02_preferences').doc(spid).get()).get('innerWallet')||'').toLowerCase(); if(!a) return null;
    if(!(await ownerWallets(identity,spid)).addresses.includes(a)) return null;
    const {deriveAddress}=require('../../backend/verified-platform'), links=(await identity.readIdentity(spid))?.links||[];
    return links.some(l=>l?.kind==='fb'&&l.subject&&deriveAddress(l.subject).toLowerCase()===a)?null:a;
  }
  const {passHolders}=require('../../backend/phase02/pass-holders'), holders=passHolders(db,{identity});
  const byHand = sale?.hand ? require('./hand-sale.cjs').handOrders({db,sale,origin,
    innerWallet:spid=>recipient(spid),canReceive:(spid,to)=>recipient(spid,to).then(a=>!!a),onArrived:(spid,to,item,order)=>holders.arrived(spid,to,item,order),
    nameOf:async spid=>{const l=((await identity.readIdentity(spid))?.links||[]).find(x=>x.kind==='fb'); return l?String((await db.collection('ches_accounts').doc(l.subject||'-').get()).get('displayName')||'').slice(0,30):'';}}) : null;
  if (byHand) setInterval(()=>byHand.sweep().catch(()=>{}),60000).unref();
  // 公式パスを「いま持っている人」の一覧: 第二弾は Polygon で確かめ、手放した人は外す
  if (sale?.holding) { passHolders.useReader(db,sale.holding); const look=()=>holders.sweep().catch(()=>{}); setTimeout(look,5000).unref(); setInterval(look,300000).unref(); }
  async function passHoldersPage({release,restore,figures,by}) {
    if (figures) {   // 第一弾・第三弾の姿。運営が登録した人（HEXA の分）だけ
      if (!(await holders.all()).ledger.includes(String(figures.address).toLowerCase())) throw fault(404,'holder_not_found');
      await require('./city-peers.cjs').setFigures(db,figures.address,figures.skins,by);
    } else if (release) await holders.release(release,by); else if (restore) await holders.restore(restore);
    return holders.all();
  }
  // スマホ用の確認サイトだけ: 運営役がいないので、支払いから 20 秒たった注文を、テスト用の網で送ったことにする（testSend は本番の形には無い）
  if (byHand&&sale.testSend&&process.env.PREVIEW_PASS2_HAND_AUTO==='1') { let busy=false; setInterval(async()=>{ if(busy) return; busy=true; try { if(stable) await stable.sweep(); for(const r of await byHand.list()) if(r.to&&r.paidAtMs<Date.now()-20000) { await sale.testSend(r.item,r.to); if(stable) await stable.sweep(); await byHand.sweep(); } } catch { /* 次の回 */ } finally { busy=false; } },10000).unref(); }
  async function passOrders(send,delay) {   // 呼べるのは運営だけ（protected-preview.cjs が確かめる）
    if(!byHand) throw fault(404,'not_by_hand');
    if(stable) await stable.sweep();
    if(delay) await byHand.delay(delay.id,delay.text);
    let rows=await byHand.list();
    if(send) {   // 確認環境だけ: 「送った」の代わりをテスト用の網でする
      const r=rows.find(x=>x.id===send); if(!sale.testSend||!r?.to) throw fault(409,'cannot_send');
      await sale.testSend(r.item,r.to); if(stable) await stable.sweep(); rows=await byHand.list();
    }
    return {orders:rows,test:!!sale.testNetwork,contract:sale.info().pass,stock:await sale.stock()};
  }
  async function establish(req,res,uid,spid,key=null,via=null,issued=null) {   // issued: 前からの会員は、もとのログインの時刻を引き継ぐ
    const id=random(), now=Date.now();
    await state.create('session',id,{uid,spid,key,via,issued:issued===null?now:issued,expires:now+STAY*1000});
    await state.remove('session',cookie(req,'sp_session'));
    res.setHeader('Set-Cookie', [setCookie('sp_session',id,STAY),setCookie('sp_challenge','',0)]);
  }
  // ログインに使った方法（LINE・Google・つないだウォレット）が、いまもそのパスポートのものか
  const viaOwner=async uid=>await identity.findByUid(uid)||(/^wallet:0x[0-9a-f]{40}$/.test(uid)?identity.findByAddress(uid.slice(7)):null);
  async function session(req) {
    const s=await state.read('session',cookie(req,'sp_session'));
    if (!s || s.expires<=Date.now()) throw fault(401,'login_required');
    const user=await auth.getUser(s.uid);
    const record=await identity.readIdentity(s.spid);
    if (user.disabled || Date.parse(user.tokensValidAfterTime)>s.issued ||
        await identity.findByUid(s.uid)!==s.spid || record?.status!=='active' || record.duplicateReview)
      throw fault(401,'session_expired');
    if (s.key && !(await keys.doc(s.key).get()).exists) throw fault(401,'key_revoked');
    if (s.via && await viaOwner(s.via)!==s.spid) throw fault(401,'login_method_removed');
    return s;
  }
  function fresh(s) { if(Date.now()-s.issued>300000) throw fault(401,'recent_login_required'); }
  const credentialId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{16,400}$/.test(value)?value:null;
  const PICTURE=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/]+=*$/;
  const pictureOf=doc=>{const v=doc.get('avatar');return typeof v==='string'&&v.length<=200000&&PICTURE.test(v)?v:'';};
  const displayName=value=>{const name=typeof value==='string'?value.trim():'';
    return name&&[...name].length<=20&&!/[\u0000-\u001f\u007f]/.test(name)?name:null;};
  async function options(req,res,kind,body={}) {
    const s=kind==='register' ? await session(req) : null;
    if (s) fresh(s);
    const existing=s ? await keys.where('uid','==',s.uid).get() : null;
    if (s && existing.docs.length && !s.key) throw fault(403,'passkey_reauthentication_required');
    const signup=kind==='signup';
    const result=s || signup ? await generateRegistrationOptions({rpName:'SchoolPark',rpID,
      userID:s ? Buffer.from(digest(s.uid),'hex') : randomBytes(32),userName:s?.spid || (displayName(body.name) || 'SchoolPark')+'（パスポート）',attestationType:'none',
      authenticatorSelection:{residentKey:'required',userVerification:'required'},
      excludeCredentials:(existing?.docs || []).map(d=>({id:d.data().id}))}) :
      // A hint only. finish() still accepts just a stored key and its verified assertion.
      await generateAuthenticationOptions({rpID,userVerification:'required',...(credentialId(body.id)?{allowCredentials:[{id:body.id}]}:{})});
    const ticket=random();
    await state.remove('challenge',cookie(req,'sp_challenge'));
    await state.create('challenge',ticket,{kind,challenge:result.challenge,session:s ? digest(cookie(req,'sp_session')) : null,expires:Date.now()+120000});
    res.setHeader('Set-Cookie',setCookie('sp_challenge',ticket,120));
    return result;
  }
  async function finish(req,res,kind,response) {
    const token=cookie(req,'sp_challenge'), p=await state.consume('challenge',token);
    if (!p || p.kind!==kind || p.expires<=Date.now() || typeof response?.id!=='string')
      throw fault(400,'invalid_ceremony');
    const expected={response,expectedChallenge:p.challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true};
    const ref=keys.doc(digest(response.id));
    if (kind==='signup') {
      if(await state.read('session',cookie(req,'sp_session'))) throw fault(409,'already_signed_in');
      const proof=await verifyRegistrationResponse(expected);
      if(!proof.verified)throw fault(400,'invalid_registration');
      const c=proof.registrationInfo.credential;
      // A new registration cannot replace a credential or an existing Passport.
      // Provision the isolated identity only after the first verified assertion.
      await ref.create({uid:'passkey:'+digest(c.id),pending:true,id:c.id,
        publicKey:Buffer.from(c.publicKey).toString('base64url'),counter:c.counter,createdAt:Date.now()});
      return {ok:true};
    }
    if (kind==='register') {
      const s=await session(req); fresh(s);
      if(p.session!==digest(cookie(req,'sp_session'))) throw fault(401,'session_changed');
      const proof=await verifyRegistrationResponse(expected);
      if(!proof.verified) throw fault(400,'invalid_registration');
      const c=proof.registrationInfo.credential;
      await db.runTransaction(async tx=>{
        const existing=await tx.get(keys.where('uid','==',s.uid));
        if(existing.docs.length && !s.key) throw fault(403,'passkey_reauthentication_required');
        if(s.key) {
          const authenticatingKey=await tx.get(keys.doc(s.key));
          if(!authenticatingKey.exists || authenticatingKey.data().uid!==s.uid)
            throw fault(401,'key_revoked');
        }
        tx.create(ref,{uid:s.uid,spid:s.spid,id:c.id,publicKey:Buffer.from(c.publicKey).toString('base64url'),
          counter:c.counter,createdAt:Date.now()});
      });
    } else {
      const savedAt=Date.now();
      const key=await db.runTransaction(async tx=>{
        const snap=await tx.get(ref), k=snap.data();
        if (!k) throw fault(403,'unknown_key');
        const proof=await verifyAuthenticationResponse({...expected,credential:{id:k.id,counter:k.counter,
          publicKey:Buffer.from(k.publicKey,'base64url')}});
        if(!proof.verified) throw fault(403,'invalid_assertion');
        tx.update(ref,{counter:proof.authenticationInfo.newCounter});
        return k;
      });
      if(key.pending===true){
        if(key.uid!=='passkey:'+digest(key.id))throw fault(403,'identity_changed');
        try{await auth.createUser({uid:key.uid});}
        catch(error){if(error.code!=='auth/uid-already-exists')throw error;}
        const user=await auth.getUser(key.uid);
        if(user.disabled)throw fault(403,'identity_changed');
        const {spid}=await identity.resolveForUid(key.uid,{signInProvider:'passkey',strict:true});
        await ref.update({spid,pending:false});
        key.spid=spid;
      }
      const user=await auth.getUser(key.uid), record=await identity.readIdentity(key.spid);
      if(user.disabled || Date.parse(user.tokensValidAfterTime)>savedAt || await identity.findByUid(key.uid)!==key.spid ||
        record?.status!=='active' || record.duplicateReview) throw fault(403,'identity_changed');
      await establish(req,res,key.uid,key.spid,ref.id);
    }
    return {ok:true};
  }
  // LINE / Google: the protected server verifies the account, then hands over a one-time proof.
  // The proof is usable only in the browser that started it (cookie ticket), for the purpose it was started for.
  async function proofStart(req,res,purpose) {
    if(!['link','enter'].includes(purpose)) throw fault(400,'invalid_purpose');
    if(purpose==='link') fresh(await session(req));
    const ticket=random();
    await state.remove('challenge',cookie(req,'sp_challenge'));
    await state.create('challenge',ticket,{kind:'proof-'+purpose,session:purpose==='link'?digest(cookie(req,'sp_session')):null,expires:Date.now()+600000});
    res.setHeader('Set-Cookie',setCookie('sp_challenge',ticket,600));
    return {bind:digest(ticket)};
  }
  // どの ID で使われているか。いまこの方法で本人だと確かめた人にだけ返す（2026-12-25 創業者「どれにつなげてあるのかわからん」）
  async function ownerView(proof,owner) {
    const way=/line/i.test(proof.provider)?'line':'google';
    if(proof.member) return {way,member:true,spid:proof.spid||null};
    const record=await identity.readIdentity(owner).catch(()=>null), first=(record?.links||[]).find(l=>l.kind==='fb'&&String(l.subject).startsWith('passkey:'))?.subject;
    const name=first?(await db.collection('ches_accounts').doc(first).get().catch(()=>null))?.data?.()?.displayName:null, at=record?.createdAt;
    return {way,member:false,spid:owner,name:typeof name==='string'?name.slice(0,30):null,createdAt:typeof at?.toMillis==='function'?at.toMillis():Number(at)||null};
  }
  async function proofFinish(req,res,code) {
    const ticket=cookie(req,'sp_challenge'), p=await state.consume('challenge',ticket), proof=await proofs?.take(code);
    if(!p || !proof || proof.bind!==digest(ticket)) throw fault(403,'invalid_proof');
    let owner=await identity.findByUid(proof.uid);
    if(p.kind==='proof-link') {
      const s=await session(req);
      if(p.session!==digest(cookie(req,'sp_session'))) throw fault(401,'session_changed');
      // Never merged or moved: an account that already belongs to another Passport stays there.
      if(proof.member || (owner && owner!==s.spid)) throw Object.assign(fault(409,'already_used'),{owner:await ownerView(proof,owner)});
      const {ticket:link}=await identity.issueLinkTicket(s.spid,s.uid,{enforceLimit:true});
      await identity.completeLinkWithTicket(link,proof.uid,{signInProvider:proof.provider});
      return {ok:true};
    }
    if(p.kind!=='proof-enter') throw fault(403,'invalid_proof');
    // 前からの会員が、City 側でログイン中の本人のまま進む（/api/phase02/member/passport の券だけ）。新しいパスポートは作らない
    if(proof.self===true) {
      const record=owner?await identity.readIdentity(owner):null, issued=Number(proof.issued);
      if(proof.member!==true || !owner || owner!==proof.spid || record?.status!=='active' || record.duplicateReview || (await auth.getUser(proof.uid)).disabled ||
        !Number.isFinite(issued) || issued>Date.now()) throw fault(403,'identity_changed');
      await establish(req,res,proof.uid,owner,null,null,issued);
      return {ok:true};
    }
    // ウォレット: 署名でつないだ人のパスポートへ（本人がつないだ記録 wallet-finish だけを見る）
    if(!owner&&proof.provider==='wallet') owner=await viaOwner(proof.uid);
    if(!owner) throw fault(403,'EXISTING_PASSPORT_REQUIRED');
    const record=await identity.readIdentity(owner);
    // Same person, same books: continue as the account the Passport was issued with.
    const first=(record?.links||[]).find(l=>l.kind==='fb'&&String(l.subject).startsWith('passkey:'))?.subject;
    if(!first || record.status!=='active' || record.duplicateReview || await identity.findByUid(first)!==owner ||
      (await auth.getUser(first)).disabled) throw fault(403,'identity_changed');
    await establish(req,res,first,owner,null,proof.uid);
    return {ok:true};
  }
  // 新しく発行した人を City へ通す 1 回だけの券（60 秒）。3443 の City の入口が IPC で受け取り、パスの保有はその都度テスト用の網で確かめ直す
  const cityTickets=new Map();
  function redeemCityTicket(code) {
    for(const [k,v] of cityTickets) if(v.expires<=Date.now()) cityTickets.delete(k);
    const t=cityTickets.get(String(code||'')); cityTickets.delete(String(code||''));
    return t&&t.expires>Date.now()?{uid:t.uid,spid:t.spid,via:t.via}:null;
  }
  // 公式パスの判定は、今の Emu と同じ entitlement.holdsOfficialPass が先（学校の公式パスも、そこに足せばここに効く）。当たらないときだけ Polygon を読む
  const entitlement=require('../../backend/entitlement').createEntitlement({db,identity});
  async function passOf(spid) {
    const wallet=await ownerWallets(identity,spid), uid=((await identity.readIdentity(spid))?.links||[]).find(l=>l?.kind==='fb'&&l.subject)?.subject;
    if(uid&&await entitlement.holdsOfficialPass(uid,null,{live:true})) return {passportId:spid,status:'verified',addresses:wallet.addresses,checkedAt:Date.now(),expiresAt:Date.now()+30000};
    if(!chain) return {passportId:spid,status:'unknown',addresses:wallet.addresses,checkedAt:Date.now(),expiresAt:Date.now()+30000};
    try {return {...await chain.ownership(spid,wallet.addresses),addresses:wallet.addresses};} catch {return {passportId:spid,status:'unknown',addresses:wallet.addresses,checkedAt:Date.now(),expiresAt:Date.now()+30000};}
  }
  async function handle(req,res,route,body) {
    if(route==='proof-start')return proofStart(req,res,body.purpose);
    if(route==='proof-finish')return proofFinish(req,res,body.code);
    if(route==='signup-options')return options(req,res,'signup',body);
    if(route==='signup-finish')return finish(req,res,'signup',body);
    if (route==='login' || route==='signup') {
      if(live) throw fault(403,'password_retired');
      if(origin.startsWith('https:'))throw fault(403,'password_retired');
      const method=route==='login'?'signInWithPassword':'signUp';
      const result=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'+method+'?key=demo',
        {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:body.email,password:body.password,returnSecureToken:true})});
      if (!result.ok) throw fault(401,'login_failed');
      const claims=await auth.verifyIdToken((await result.json()).idToken,true);
      const {spid,identity:record}=await identity.resolveForUid(claims.uid,{signInProvider:claims.firebase.sign_in_provider});
      if(record?.status!=='active'||record.duplicateReview) throw fault(403,'identity_review');
      await establish(req,res,claims.uid,spid);
      return {ok:true};
    }
    if(route==='logout') {
      await state.remove('session',cookie(req,'sp_session')); await state.remove('challenge',cookie(req,'sp_challenge'));
      res.setHeader('Set-Cookie',[setCookie('sp_session','',0),setCookie('sp_challenge','',0)]); return {ok:true};
    }
    if(route==='register-options'||route==='login-options') return options(req,res,route.split('-')[0],body);
    if(route==='register-finish'||route==='login-finish') return finish(req,res,route.split('-')[0],body);
    const s=await session(req);
    if(route==='profile') {
      const name=displayName(body.displayName);
      if(!name) throw fault(400,'invalid_name');
      // 写真（2026-12-28 創業者「このタイミングで画像も選べるように」）。形と大きさの決まりは今の Emu（/api/user/setname）と同じ。送られてこなければ変えない
      const avatar=body.avatar;
      if(avatar!==undefined&&avatar!==''&&!(typeof avatar==='string'&&avatar.length<=200000&&PICTURE.test(avatar))) throw fault(400,'invalid_avatar');
      await db.collection('ches_accounts').doc(s.uid).set({displayName:name,...(avatar===undefined?{}:{avatar:avatar||null})},{merge:true});
      return {ok:true};
    }
    if(route==='wallet-options') {
      fresh(s);
      const address=String(body.address||'').toLowerCase();
      if(!/^0x[0-9a-f]{40}$/.test(address)) throw fault(400,'invalid_wallet');
      const ticket=random(), expires=Date.now()+120000;
      const message=['SchoolPark Wallet link',origin,'Polygon chain 137',s.spid,address,
        'Link this wallet only. No transfer or payment.',ticket,String(expires)].join('\n');
      await state.create('wallet-link',ticket,{uid:s.uid,spid:s.spid,address,message,expires});
      return {ticket,message};
    }
    if(route==='wallet-finish') {
      fresh(s);
      const proof=await state.consume('wallet-link',body.ticket);
      if(!proof||proof.uid!==s.uid||proof.spid!==s.spid)throw fault(403,'invalid_challenge');
      const verify=require('../../backend/wallet-signature').createWalletSignatureVerifier({ethers:require('./deps.cjs').dep('ethers')});
      if(!(await verify(proof.address,proof.message,body.signature)).ok)throw fault(403,'invalid_signature');
      await session(req);
      await identity.registerWalletLink(s.spid,proof.address,{source:live?'phase02-entry-signature':'phase02-isolated-signature'});
      return {ok:true};
    }
    if(route==='payment-source') {
      const wallet=await ownerWallets(identity,s.spid);
      const address=String(body.address||'').toLowerCase();
      if(!wallet.addresses.includes(address))throw fault(403,'unlinked_wallet');
      await db.collection('phase02_preferences').doc(s.spid).set({paymentSource:address},{merge:true});
      return {ok:true};
    }
    if(route==='inner-wallet') {
      // Address only. The key is made and kept, encrypted, in the owner's browser.
      fresh(s);
      const wallet=await ownerWallets(identity,s.spid), address=String(body.address||'').toLowerCase();
      if(Object.keys(body).length!==1) throw fault(400,'address_only');
      if(!wallet.addresses.includes(address))throw fault(403,'unlinked_wallet');
      await db.collection('phase02_preferences').doc(s.spid).set({innerWallet:address,paymentSource:address},{merge:true});
      return {ok:true};
    }
    if(route==='balances') {
      if(!readBalances) throw fault(503,'balances_unavailable');
      const wallet=await ownerWallets(identity,s.spid);
      try {return await readBalances(wallet.addresses);} catch {throw fault(503,'balances_unavailable');}
    }
    if(route==='trial') {
      if(!trial) throw fault(503,'trial_unavailable');
      const wallet=await ownerWallets(identity,s.spid);
      const source=(await db.collection('phase02_preferences').doc(s.spid).get()).get('paymentSource');
      if(!wallet.addresses.includes(source)) throw fault(409,'wallet_required');
      await trial.grant(s.uid,s.spid,source);
      return {ok:true};
    }
    // 公式パス第二弾の購入（隔離環境のテスト用の網だけ。sale-chain.cjs）。署名は本人のブラウザ、サーバーは確かめて中継するだけ
    if(route.startsWith('sale-')||route.startsWith('stable-')||route==='card-deliver'||route==='card-test-send') {
      if(!sale) throw fault(503,'sale_unavailable');
      const mine=await recipient(s.spid);
      // 確認環境だけ: 買った画面から、運営の代わりに送る（自分の注文だけ。本番の形には testSend が無いので、この道は無い）
      if(route==='card-test-send') {
        if(live||!byHand||!sale.testSend) throw fault(404,'unknown_route');
        if(stable) await stable.sweep();
        const r=(await byHand.list()).find(x=>x.spid===s.spid&&x.to); if(!r) throw fault(409,'cannot_send');
        await sale.testSend(r.item,r.to); if(stable) await stable.sweep(); await byHand.sweep(); return {ok:true};
      }
      if(route==='sale-info') {
        const stock=await sale.stock(), shop=await shopLeft(s.spid), held=[...new Set([...await stable.held(),...shop.held])].filter(id=>stock[id]&&!shop.sold.includes(id)); for(const id of [...held,...shop.sold]) if(id in stock) stock[id]=0;   // すてぶるペイの振込待ちで取り置き中の子
        return {...sale.info(),wallet:mine,stock,held,stable:stable.ready,stableOrder:await stable.open(s.spid),...(byHand?{cardOrder:await byHand.mine(s.spid)}:{})};
      }
      if(route==='stable-start'&&live?.saleOpen&&!live.saleOpen(s.spid)) throw fault(409,'SALE_NOT_OPEN');   // 売り始める時刻の前
      if(route==='stable-status') return {order:await stable.mine(s.spid,body.orderId)};
      if(!mine) throw fault(409,'inner_wallet_required');
      if(route==='stable-start') return {order:await stable.start({spid:s.spid,uid:s.uid,wallet:mine,item:Number(body.item)})};
      if(sale.hand&&body.method==='eth_sendRawTransaction'&&sale.buyItem(String(body.params?.[0]||''))) throw fault(409,'JPYC_PAUSED');   // 第二弾の JPYC 直接払いは、自動で渡す仕組みを置くまで準備中
      if(route==='sale-faucet') return sale.faucet(s.spid,mine);
      if(route==='sale-rpc') {
        if(typeof body.method!=='string'||(body.params!==undefined&&!Array.isArray(body.params))) throw fault(400,'bad_rpc');
        if(body.method==='eth_sendRawTransaction') {
          const {ethers}=require('./deps.cjs').dep('ethers'); let from=''; try{from=ethers.utils.parseTransaction(String(body.params?.[0]||'')).from.toLowerCase();}catch{}
          if(from!==mine) throw fault(403,'not_your_wallet');   // 本人の内蔵ウォレットの署名だけ
          const item=sale.buyItem(String(body.params?.[0]||'')); if(item){const shop=await shopLeft(s.spid); if(shop.sold.includes(item)||shop.held.includes(item)||(await stable.held()).has(item)) throw fault(409,'SOLD_OUT');}
        }
        try {return {result:await sale.rpc(body.method,body.params)};} catch(e) {throw fault(e.status||409,e.message);}
      }
      if(route==='sale-confirm') {
        if(!/^0x[0-9a-f]{64}$/.test(String(body.txHash||''))) throw fault(400,'bad_tx');
        let r; try {r=await sale.confirmBuy(body.txHash,mine);} catch(e) {throw fault(e.status||409,e.message);}
        await markSold(r.id);
        const ref=db.collection('phase02_pass_purchases').doc(body.txHash);
        await ref.create({spid:s.spid,uid:s.uid,method:'jpyc',id:r.id,price:r.price,wallet:mine,block:r.block,createdAtMs:Date.now(),testNetwork:true,origin}).catch(e=>{if(e.code!==6)throw e;});
        const row=(await ref.get()).data(); if(row.spid!==s.spid) throw fault(409,'NOT_SOLD');
        return {ok:true,id:r.id,txHash:body.txHash};
      }
      if(route==='card-deliver') {
        const id=String(body.orderId||''); if(!/^[a-f0-9]{40}$/.test(id)) throw fault(400,'bad_order');
        const ref=db.collection('mitemiru_orders').doc(id), o=(await ref.get()).data();
        const m=/^pass2-no-(\d+)$/.exec(String(o?.productId||''));
        if(byHand&&o&&o.passportId===s.spid&&m&&o.method==='jpy_card'&&o.status==='paid'){const r=await byHand.checkCard(id,o); return {ok:true,id:Number(m[1]),...(r.arrived?{already:true}:{waiting:true})};}
        if(!o||o.passportId!==s.spid||!m||o.method!=='jpy_card') throw fault(404,'order_not_found');
        if(!['paid','fulfilled'].includes(o.status)) throw fault(409,'not_paid');   // Stripe の支払い確認（mitemiru の confirm）を通った注文だけ
        let r; try {r=await sale.deliver(Number(m[1]),o.passDelivery?.to||mine,id);} catch(e) {throw fault(409,'SOLD_OUT');}
        if(r.ok) await ref.set({passDelivery:{to:mine,txHash:r.txHash,block:r.block,atMs:Date.now(),testNetwork:true,origin}},{merge:true});
        return {ok:true,id:Number(m[1]),already:!!r.already};
      }
      throw fault(404,'unknown_route');
    }
    if(route==='city-ticket') {
      if(cityTickets.size>=500) throw fault(503,'busy');
      const code=require('node:crypto').randomBytes(32).toString('base64url'); cityTickets.set(code,{uid:s.uid,spid:s.spid,via:s.via||'',expires:Date.now()+60000});
      return {ticket:code};
    }
    if(route==='cancel-purchase') return requests.cancelPurchase(s.spid,body.series,body.id);
    if(route==='kyc-start') return requests.startKyc(s.spid);
    if(['purchase','return','migration'].includes(route)) return requests.intent(s.spid,route,body.series);
    if(route==='remove-key') {
      fresh(s);
      if(typeof body.id!=='string') throw fault(400,'invalid_key');
      if (!s.key) throw fault(403,'passkey_reauthentication_required');
      const ref=keys.doc(digest(body.id));
      await db.runTransaction(async tx=>{
        const snap=await tx.get(ref);
        if(snap.data()?.uid!==s.uid || snap.data()?.spid!==s.spid) throw fault(403,'not_owner');
        tx.delete(ref);
      });
      return {ok:true};
    }
    if(route==='quests'||route==='quest') {
      if(live) { const p=await passOf(s.spid); if(p.status!=='verified') throw p.status==='unknown'?fault(503,'verification_unavailable'):fault(403,'pass_required'); }   // City の依頼は、City に入れる人だけ（/api/phase02/quests と同じ）
      try {return {state:await require('./city-actions.cjs').run(db,'quest',{uid:s.uid,spid:s.spid,addresses:(await ownerWallets(identity,s.spid)).addresses},route==='quest'?body:null,{mirror:shelf?shelf():null})};}
      catch(e) {throw e.status||!/^[a-z_]{3,40}$/.test(e.message||'')?e:fault(409,e.message);}
    }
    if(route!=='me') throw fault(404,'unknown_route');
    const [wallet,list,record,account,adventure]=await Promise.all([ownerWallets(identity,s.spid),keys.where('uid','==',s.uid).get(),
      identity.readIdentity(s.spid),db.collection('ches_accounts').doc(s.uid).get(),db.collection('sp_onboarding').doc(s.uid).get()]);
    let assets=null;
    if(chain) {try {assets=await chain.snapshot(wallet.addresses);} catch { assets=null; }}
    let pass = null;
    if (chain) pass = await passOf(s.spid);
    const kyc = await requests.currentKyc(s.spid);
    const valid = value => value && value.passportId === s.spid &&
      Number.isSafeInteger(value.checkedAt) && value.checkedAt <= Date.now() &&
      Number.isSafeInteger(value.expiresAt) && value.expiresAt > Date.now();
    await session(req);
    const saved=await db.collection('phase02_preferences').doc(s.spid).get(), linked=a=>wallet.addresses.includes(a)?a:null;
    const paymentSource=linked(saved.get('paymentSource'));
    return {paymentSource,innerWallet:linked(saved.get('innerWallet')),trial:trial?await trial.state(s.uid,s.spid,paymentSource):null,assets,member:!/^passkey:/.test(s.uid),displayName:account.get('displayName')||null,avatar:pictureOf(account),adventure:adventure.exists?{done:adventure.get('done')===true}:null,schoolParkId:s.spid,methods:(record.links||[]).filter(l=>l.kind==='fb').map(l=>l.provider),joinedAt:record.createdAt,wallet,keys:list.docs.map(d=>({id:d.data().id,createdAt:d.data().createdAt})),
      requests:await requests.read(s.spid),pass:valid(pass)?pass.status:'unknown',kyc:valid(kyc)?kyc.status:'unknown',pay:'unconnected',balance:null,activities:null,credit:null};
  }
  async function http(req,res) {
    try {
      if(!live && req.headers.host!=='localhost:3036') throw fault(403,'wrong_host');
      const route=req.url.slice('/api/setup/'.length);
      if(req.method!==(route==='me'||route==='left'?'GET':'POST')) throw fault(405,'wrong_method');
      let body={};
      if(req.method==='POST') {
        if(req.headers.origin!==origin || req.headers['content-type']!=='application/json') throw fault(403,'wrong_origin');
        if(live && req.body!==undefined) {   // server.js has already parsed the body
          if(!req.body||typeof req.body!=='object'||Array.isArray(req.body)||JSON.stringify(req.body).length>(route==='profile'?220000:32768)) throw fault(400,'bad_request');
          body=req.body;
        } else {
          let size=0;const chunks=[];
          for await(const chunk of req){size+=chunk.length;if(size>(route==='profile'?220000:32768)) throw fault(413,'too_large');chunks.push(chunk);}
          body=JSON.parse(Buffer.concat(chunks).toString());
        }
      }
      const result=route==='left'?await leftNow():await handle(req,res,route,body);
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(result));
    } catch(e) {
      res.writeHead(e.status||400,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify({error:e.status?e.message:'request_failed',...(e.status&&e.owner?{owner:e.owner}:{})}));
    }
  }
  async function profileOf(spid,uid) {   // City の名前と写真（発行のときに本人が選んだもの）
    if(await identity.findByUid(uid)!==spid) return null;
    const a=await db.collection('ches_accounts').doc(uid).get();
    return {name:String(a.get('displayName')||'').slice(0,40),avatar:pictureOf(a),mode:pictureOf(a)?'avatar':'name'};
  }
  // テスト用の網は起動のたびに初めからになるので、この入口（同じアドレス）で買った公式パスを記録から届け直す。新しい順に、在庫があるものだけ
  // お店の在庫（カード・すてぶるペイの記録）。テスト用の網の在庫と両方を見ないと、「買える」と出たあとで断ることになる（2026-12-26 創業者のスマホ）
  async function shopLeft(spid) {
    const out={sold:[],held:[]}, own=new Set((await db.collection('mitemiru_orders').where('passportId','==',spid).get()).docs.map(d=>d.data()).filter(o=>o.status==='pending_payment').map(o=>o.productId));
    for(const d of (await db.collection('mitemiru_products').where(live?'entryOnly':'phase02TestCardGoods','==',true).get()).docs){const m=/^pass2-no-(\d+)$/.exec(d.id),p=d.data(); if(!m) continue;
      if(Number(p.sold||0)>=Number(p.stock)) out.sold.push(Number(m[1])); else if(Number(p.sold||0)+Number(p.reserved||0)>=Number(p.stock)&&!own.has(d.id)) out.held.push(Number(m[1]));}
    return out;
  }
  /* ログインしていない人にも見せる、第二弾の残り（2026-12-31）。番号だけを返し、人のことは返さない。5 分に 1 回だけ調べる。買えるかどうかは、これまでどおり買うときに確かめる */
  let left={at:0,value:null,run:null};
  function leftNow() {
    if(!sale) return Promise.resolve({left:null,held:[]});
    if(Date.now()-left.at<300000) return Promise.resolve(left.value);
    return left.run||(left.run=(async()=>{
      try { const stock=await sale.stock(),shop=await shopLeft(''),wait=new Set([...(stable?await stable.held():[]),...shop.held]),here=Object.keys(stock).map(Number).filter(id=>stock[id]&&!shop.sold.includes(id));
        left.value={left:here.filter(id=>!wait.has(id)),held:here.filter(id=>wait.has(id))}; left.at=Date.now(); }
      catch { left.value={left:null,held:[]}; left.at=Date.now()-240000; }   // 読めなかったとき: 1 分後にもう一度。画面は前もって書いた数のまま
      finally { left.run=null; }
      return left.value;
    })());
  }
  const markSold=id=>db.runTransaction(async tx=>{const ref=db.collection('mitemiru_products').doc('pass2-no-'+id),p=(await tx.get(ref)).data(); if(p&&Number(p.sold||0)<Number(p.stock)) tx.set(ref,{sold:Number(p.sold||0)+1},{merge:true});});
  async function restoreSales() {
    if(!sale) return 0;
    const fixture=new Set(['じろう','たろう','はなこ<b>','確認さん','カード確認']);
    const ours=async(row,uid)=>{ if(row.origin) return row.origin===origin;
      if(!uid) return false; const a=await db.collection('ches_accounts').doc(uid).get(); return a.exists&&!fixture.has(String(a.get('displayName')||'')); };
    const rows=[];
    for(const d of (await db.collection('phase02_pass_purchases').get()).docs){const r=d.data(); if(r.wallet&&r.id&&await ours(r,r.uid)) rows.push({id:Number(r.id),to:r.wallet,key:'restore:'+d.id,at:r.createdAtMs||0});}
    for(const d of (await db.collection('mitemiru_orders').where('method','==','jpy_card').get()).docs){const o=d.data(),m=/^pass2-no-(\d+)$/.exec(String(o.productId||''));
      if(m&&o.passDelivery?.to&&await ours(o.passDelivery,o.uid)) rows.push({id:Number(m[1]),to:o.passDelivery.to,key:d.id,at:o.passDelivery.atMs||0});}
    for(const d of (await db.collection('phase02_stable_orders').where('status','==','fulfilled').get()).docs){const o=d.data(); if(o.delivery?.to&&await ours(o,o.uid)) rows.push({id:o.item,to:o.delivery.to,key:'stable:'+o.id,at:o.delivery.atMs||0});}
    rows.sort((a,b)=>b.at-a.at); let n=0;
    for(const r of rows){try{const x=await (sale.restore||sale.deliver)(r.id,r.to,r.key);if(x.ok&&!x.already)n++; await markSold(r.id);}catch{/* 先に新しい人へ届いた・在庫なし */}}
    return n;
  }
  return {http,session,redeemCityTicket,passOf,profileOf,restoreSales,passOrders,passHolders:passHoldersPage,stableNotified:id=>stable?stable.notified(id):false,
    // カードで買う前の確かめ（本番の入口）: 受け取るウォレットがあり、まだ運営の手元にあり、お届け待ちが無い
    async canBuy(req,item){const s=await session(req); if(!byHand) throw fault(503,'sale_unavailable'); if(!await recipient(s.spid)) throw fault(409,'inner_wallet_required');
      if(!(await sale.stock())[item]) throw fault(409,'SOLD_OUT'); if(await byHand.mine(s.spid)||(await stable.open(s.spid))) throw fault(409,'STABLE_PENDING_OTHER');}};
}
module.exports={createSetup};
