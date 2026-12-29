'use strict';
const el = id => document.getElementById(id);
const base=location.pathname.startsWith('/staging/')?'/staging':'';
let current=null;
async function api(route,data) {
  const response=await fetch(base+'/api/setup/'+route, data===undefined ? {cache:'no-store'} :
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(!response.ok) {
    const result=await response.json().catch(()=>({}));
    if(result.error==='passkey_reauthentication_required') throw Error('登録済みのパスキーで再認証してください。すべてのパスキーを紛失した場合の本人確認による復旧は準備中です。');
    throw Error(response.status===401?'ログインを確認してください。':'操作を完了できませんでした。再確認してください。');
  }
  return response.json();
}
function view(name) {
  const box=el('details'); box.dataset.view=name;box.replaceChildren();
  function line(text){const p=document.createElement('p');p.textContent=text;box.append(p);}
  if(name==='passport') {
    line('私は誰なのか　'+current.schoolParkId);
    if(current.displayName)line('名前　'+current.displayName);
    line(current.adventure ? 'はじめての冒険　'+(current.adventure.done?'完了':'途中') : '何をしてきたのか　冒険の記録はありません。');
    line('どんな価値を渡してきたのか　信用・証明は未接続です。');
  } else if(name==='wallet') {
    line('連携ウォレット');
    for(const address of current.wallet.addresses) line(address);
    if(!current.wallet.addresses.length) line('連携済みのウォレットはありません。');
    if(!current.assets) line('資産残高は未取得です。');
    else for(const b of current.assets.balances) line(b.asset+' '+b.address+' '+(b.amount===null?'未取得':b.amount+'（最小単位）'));
  } else {
    line('支払い履歴を確認しています。');
    fetch(base+'/api/phase02/shop/orders',{cache:'no-store'}).then(async response=>{
      if(!response.ok) throw Error('支払い履歴の取得には参加資格の確認が必要です。');
      const data=await response.json();
      if(box.dataset.view!=='pay')return;
      box.replaceChildren();
      if(!data.orders.length)line('支払い履歴はありません。');
      for(const order of data.orders){
        line(order.productName+'　'+order.status+'　'+order.method);
        if(order.status!=='pending_payment')continue;
        if(order.method==='jpy_card' && order.stripeUrl && new URL(order.stripeUrl).origin==='https://checkout.stripe.com'){
          const link=document.createElement('a');link.href=order.stripeUrl;link.textContent='Stripeテスト決済を開く';box.append(link);
        }
        if(order.method==='jpyc' && order.jpyc){
          line('JPYC送付先　'+order.jpyc.receiver+'　数量 '+order.jpyc.amountWei+'　この画面からは送金しません。');
          const hash=document.createElement('input');hash.placeholder='送金後の取引ハッシュ';hash.autocomplete='off';
          const confirm=document.createElement('button');confirm.className='btn';confirm.textContent='JPYC入金を照会';
          confirm.onclick=()=>act(async()=>{
            confirm.disabled=true;
            try {
              const response=await fetch(base+'/api/phase02/shop/orders/'+encodeURIComponent(order.id)+'/confirm',
                {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({txHash:hash.value.trim()})});
              const result=await response.json().catch(()=>({}));
              if(!response.ok)throw Error('入金を確認できませんでした。 '+(result.error||response.status));
              view('pay');
            } finally {confirm.disabled=false;}
          });
          box.append(hash,confirm);
        }
        const action=document.createElement('button');action.className='btn';
        const operation=order.method==='jpy_card'?'confirm':'cancel';
        action.textContent=operation==='confirm'?'カード決済の結果を確認':'予約を取り消す';
        action.onclick=()=>act(async()=>{
          action.disabled=true;
          try {
            const response=await fetch(base+'/api/phase02/shop/orders/'+encodeURIComponent(order.id)+'/'+operation,
              {method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
            if(!response.ok)throw Error('注文の変更を確認できませんでした。履歴から再確認してください。');
            view('pay');
          } finally {action.disabled=false;}
        });
        box.append(action);
      }
      const responseProducts=await fetch(base+'/api/phase02/shop/products',{cache:'no-store'});
      if(!responseProducts.ok)throw Error('検証用の商品一覧を取得できませんでした。');
      const catalog=await responseProducts.json();
      if(box.dataset.view!=='pay')return;
      const labels={jpy_card:['JPY','テストカード決済を開始'],emuer_ledger:['EMUER','未変換EMUERで交換'],jpyc:['JPYC','JPYCの注文を作成'],jpy_cash:['JPY','円の現地払いを予約']};
      for(const product of catalog.products.filter(p=>!p.orderClosed&&!p.soldOut)){
        for(const method of product.methods.filter(m=>Object.hasOwn(labels,m))){
          const [currency,label]=labels[method];
          const button=document.createElement('button');button.className='btn';
          button.textContent=product.name+'　'+product.prices[currency]+' '+currency+'　'+label+'（隔離検証）';
          button.onclick=()=>act(async()=>{
            button.disabled=true;
            const key=JSON.stringify(['order',current.schoolParkId,product.id,method]);
            const requestId=sessionStorage.getItem(key)||crypto.randomUUID();
            sessionStorage.setItem(key,requestId);
            try {
              const r=await fetch(base+'/api/phase02/shop/orders',{method:'POST',headers:{'Content-Type':'application/json'},
                body:JSON.stringify({productId:product.id,method,requestId})});
              const result=await r.json();
              if(!r.ok)throw Error('注文を確認できませんでした。 '+(result.error||r.status));
              sessionStorage.removeItem(key);
              el('notice').textContent='隔離検証の注文状態　'+result.order.status;
              view('pay');
            } finally {button.disabled=false;}
          });
          box.append(button);
        }
      }
    }).catch(error=>{if(box.dataset.view==='pay')line(error.message);});
  }
}
async function refresh(){
  current=await api('me'); el('login').hidden=true;el('owner').hidden=false;
  const states={verified:'確認済み',unknown:'未確認',pending:'審査中',revoked:'失効',absent:'保有なし'};
  el('summary').textContent='SchoolPark ID　'+current.schoolParkId+'　公式パス　'+(states[current.pass]||'未確認')+'　本人確認　'+(states[current.kyc]||'未確認');
  el('payment-source').replaceChildren();
  for(const address of current.wallet.addresses){
    const option=document.createElement('option');option.value=address;option.textContent=address;
    el('payment-source').append(option);
  }
  if(current.paymentSource)el('payment-source').value=current.paymentSource;
  const steps=[
    ['SchoolPark ID',Boolean(current.schoolParkId),'発行済み'],
    ['パスキー',current.keys.length>0,'登録済み'],
    ['Wallet',current.wallet.addresses.length>0,'連携済み'],
    ['公式パス',current.pass==='verified','保有確認済み'],
    ['本人確認',current.kyc==='verified','確認済み'],
  ];
  el('setup-progress').replaceChildren();
  for(const [name,done,label] of steps){
    const item=document.createElement('li');
    item.textContent=name+'　'+(done?label:(name==='本人確認'?'公開時は任意（未確認）':'準備が必要です'));
    el('setup-progress').append(item);
  }
  const labels={purchase:'購入希望を保存しました',kyc:'本人確認の準備を保存しました',return:'返却条件の確定待ち',migration:'移行対象の照合待ち'};
  el('requests').replaceChildren();
  for(const request of current.requests) {
    const row=document.createElement('div');
    const label=document.createElement('span');
    label.textContent=request.status==='cancelled'?'購入希望を取り消しました':labels[request.kind];
    row.append(label);
    if(request.kind==='purchase' && request.status==='sale_pending') {
      const cancel=document.createElement('button');
      cancel.className='btn';cancel.textContent='購入希望を取り消す';
      cancel.onclick=()=>act(async()=>{
        await api('cancel-purchase',{series:request.series,id:request.id});
        await refresh();
      });
      row.append(cancel);
    }
    el('requests').append(row);
  }
  view(new URLSearchParams(location.search).get('billing')==='mitemiru'?'pay':'passport');el('keys').replaceChildren();
  for(const key of current.keys.slice().sort((a,b)=>a.createdAt-b.createdAt)){
    const b=document.createElement('button');b.className='btn';b.textContent=new Date(key.createdAt).toLocaleString('ja-JP')+' 登録のパスキーを削除';
    b.onclick=()=>act(async()=>{if(confirm('このパスキーを削除しますか？')){await api('remove-key',{id:key.id});location.reload();}});el('keys').append(b);
  }
}
async function act(fn){try{el('notice').textContent='';await fn();}catch(e){el('notice').textContent=e.name==='NotAllowedError'?'本人確認を中断しました。':e.message;}}
if(base){
  el('test-instructions').textContent='隔離検証用のPassport・Wallet・Payです。既存の検証用Passportをお持ちの方は登録済みパスキーで入ってください。';
  el('login').querySelectorAll('label,button[value]').forEach(node=>node.hidden=true);
  el('new-passkey').hidden=false;
  el('new-passkey').onclick=()=>act(async()=>{
    const optionsJSON=await api('signup-options',{});
    await api('signup-finish',await SimpleWebAuthnBrowser.startRegistration({optionsJSON}));
    const options=await api('login-options',{});
    await api('login-finish',await SimpleWebAuthnBrowser.startAuthentication({optionsJSON:options}));
    await refresh();
  });
}
el('login').onsubmit=e=>{e.preventDefault();act(async()=>{await api(e.submitter.value,{email:el('email').value,password:el('password').value});el('password').value='';await refresh();});};
el('register').onclick=()=>act(async()=>{
  const optionsJSON=await api('register-options',{});
  const proof=await SimpleWebAuthnBrowser.startRegistration({optionsJSON});
  await api('register-finish',proof);await refresh();el('notice').textContent='パスキーを登録しました。';
});
el('passkey').onclick=()=>act(async()=>{
  const optionsJSON=await api('login-options',{});
  const proof=await SimpleWebAuthnBrowser.startAuthentication({optionsJSON});
  await api('login-finish',proof);await refresh();
});
el('logout').onclick=()=>act(async()=>{await api('logout',{});location.reload();});
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>view(b.dataset.view));
refresh().catch(()=>{current=null;if(location.hash==='#passkey')el('passkey').focus();});

document.querySelectorAll('[data-request]').forEach(button=>button.onclick=()=>act(async()=>{
  const result=await api(button.dataset.request,{series:el('series').value});
  await refresh();
  if(result.status==='announcement_pending') el('notice').textContent='移行の受付は2027年1月1日に始まります。';
}));

el('reauthenticate').onclick=()=>el('passkey').click();

el('link-wallet').onclick=()=>act(async()=>{
  const provider=window.ethereum;
  if(!provider?.request)throw Error('対応するWalletアプリのブラウザまたは拡張機能から開いてください。');
  const addresses=await provider.request({method:'eth_requestAccounts'});
  const address=addresses[0];
  if(!address)throw Error('Walletを選択してください。');
  const challenge=await api('wallet-options',{address});
  const bytes=new TextEncoder().encode(challenge.message);
  const hex='0x'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  const signature=await provider.request({method:'personal_sign',params:[hex,address]});
  await api('wallet-finish',{ticket:challenge.ticket,signature});
  await refresh();el('notice').textContent='Walletを連携しました。';
});
el('save-source').onclick=()=>act(async()=>{
  await api('payment-source',{address:el('payment-source').value});
  await refresh();el('notice').textContent='支払い元を保存しました。支払いは実行していません。';
});
