'use strict';
(async()=>{
  if(window.SPCityTurn?.outer)return;   // スマホの外側の画面。City は中の枠で動く（hud/city-turn.js）
  const live=document.documentElement.dataset.live==='1';   // 本番のサーバー（live.cjs）が出した画面
  const status=document.getElementById('city-status'), panel=document.getElementById('city-panel');
  const first=document.getElementById('city-first'), end=document.getElementById('city-end');
  // Only whether this browser has opened the City before. Used for the wording, never for admission.
  let loadedBefore=false, watch; try{loadedBefore=localStorage.getItem('sp_city_loaded')==='1';}catch{/* storage unavailable */}
  // 確認専用の公開アドレスだけ: City が開けた・止まった を、サーバーに 1 行残す（本文・ID は送らない）
  const t0=Date.now(),note=x=>{if(/\.(trycloudflare\.com|lhr\.life)$/.test(location.hostname))try{navigator.sendBeacon('/__clientlog',JSON.stringify({screen:'city',code:x+' '+Math.round((Date.now()-t0)/1000)+'s'+(navigator.onLine?'':' offline')}));}catch{/* 記録できなくても続ける */}};
  function opened(){if(!first.hidden)note('opened retry='+(frame?.contentWindow.hubRetry||0));clearInterval(watch);first.hidden=true;try{localStorage.setItem('sp_city_loaded','1');}catch{/* storage unavailable */}}
  const targets={passport:'Passport',wallet:'Wallet',pay:'Pay'};
  let frame,book=null,build,last=0,seq=0,active=null,ready=false,timer,admission,admissionAt=0;
  const seen=new Set();let tutorialLast=Promise.resolve();
  async function check(){
    const r=await fetch('/api/phase02/city/session',{cache:'no-store',signal:AbortSignal.timeout(18000)});
    const s=await r.json();
    if(s&&s.state==='entered'){admission=s;admissionAt=Date.now();}
    return s;
  }
  /* 最初の確認。無料のサーバーは 15 分だれも使わないと眠り、起きるまで 1 分ほどかかる。その間は、こちらの画面で待つ（2026-12-31） */
  const rest=ms=>new Promise(r=>setTimeout(r,ms));
  let played=false;   // 一度でも街を開こうとしたか
  /* 起きるまでの時間はサーバーから分からないので、％ はかかった時間からの目安（99 で止まり、起きたら次へ進む） */
  const guess=since=>Math.min(99,Math.floor(100*(1-Math.exp(-(Date.now()-since)/22000))));
  async function admit(){
    const since=Date.now();let box=null,bad=0,count=0;
    const tell=setTimeout(()=>{box=document.createElement('div');box.id='city-wake';box.setAttribute('role','status');box.innerHTML='<b>SchoolPark を起こしています</b><span>少しだけお待ちください。はじめは 1 分ほどかかることがあります</span><strong><b></b><small>%</small></strong><i><u></u></i>';const go=()=>{const p=guess(since);box.querySelector('strong b').textContent=p;box.querySelector('u').style.width=p+'%';};go();count=setInterval(go,250);document.body.append(box);},1500);
    try{for(;;){
      let s=null;try{s=await check();}catch{/* まだ起きていない・通信が切れた */}
      if(s?.state&&(s.state!=='error'||/^pass_/.test(s.reason||'')||++bad>2))return s;
      if(Date.now()-since>100000)return {state:'error'};
      await rest(2000);
    }}finally{clearTimeout(tell);clearInterval(count);box?.remove();}
  }
  // 2026-12-27: 通信が短く切れただけで City を終わらせない。資格を確かめられない間は、Unity が操作を止める（資格の基準は変えない）。
  // サーバーが「資格がない・期限切れ」と答えたときだけ終える。つながらないままなら 10 分で終える
  let failing=0,cut=false,confirming=null,waiting='',waitingAt=0;
  function cutOff(on){if(cut===on||!frame)return;cut=on;try{frame.contentWindow.dispatchEvent(new Event(on?'offline':'online'));}catch{/* the child is gone */}}
  function answer(){
    const id=waiting;if(!id)return;
    if(replyNow(id)){waiting='';return;}
    // Unity は 34 秒答えが無いと再読み込みを求める画面で止まる。その前に「確かめられなかった」と答え、つながったら自分で続きから始める
    if(Date.now()-waitingAt>20000){waiting='';send('session',id,{state:'error',roles:[]});cutOff(true);}
  }
  function confirmNow(){
    return confirming||(confirming=check().then(s=>{
      if(!frame)return;
      if(s?.state==='entered'&&s.build===build&&s.expiresInSec>0){failing=0;armLease(s.expiresInSec);answer();cutOff(false);return;}
      if(['expired','revoked'].includes(s?.state)||s?.state==='entered'){stop(s.state==='entered'?'error':s.state);return;}
      throw Error('unconfirmed');
    }).catch(()=>{
      if(!frame)return;
      if(!failing){failing=Date.now();note('check failed');}
      if(Date.now()-failing>600000){stop('error');return;}
      answer();clearTimeout(timer);timer=setTimeout(confirmNow,3000);
    }).finally(()=>{confirming=null;}));
  }
  function armLease(seconds){
    clearTimeout(timer);
    // The lease tells Unity when to ask again. Do not remove the iframe on that
    // clock: a panel stays open without a status query, and a still-valid session
    // must survive the 60s cap. Confirm with the server, and leave only if it refuses.
    // 期限の 15 秒前に確かめ直す。Unity が 60 秒ごとに聞いてきたときに、待たせず答えられる
    timer=setTimeout(confirmNow,Math.max(1,seconds>20?seconds-15:seconds)*1000);
  }
  function leaseLeft(){
    const s=admission,left=s?s.expiresInSec-Math.floor((Date.now()-admissionAt)/1000):0;
    return s&&s.state==='entered'&&s.build===build&&Number.isInteger(left)&&left>0?left:0;
  }
  // The membership read can take longer than the 5s Unity waits for "opened", and a panel must not
  // blank the City while it runs. An admission that is still valid answers at once; the server is asked
  // again right away and a refusal ends the session.
  function replyNow(id){
    const s=admission,left=leaseLeft();
    if(!left)return false;
    send('session',id,{state:'entered',roles:Array.isArray(s.roles)?s.roles:[],expiresInSec:left,firstVisit:s.firstVisit===true,
      ...(Number.isInteger(s.tutorialStep)?{tutorialStep:s.tutorialStep}:{})});
    return true;
  }
  function send(op,id,values={}){
    frame?.contentWindow?.postMessage({v:1,op,requestId:id,seq:++seq,...values},location.origin);
  }
  function stop(reason){
    note('stop '+reason+(first.hidden?' after':' before')+' open');
    clearTimeout(timer);
    if(frame) send('exit',crypto.randomUUID(),{reason});
    window.SPCityHub?.end();SPCityHud.stop();frame?.remove();frame=null;panel.hidden=true;active=null;book?.remove();book=null;
    const ended={
      expired:'ログインの有効期限が切れました。入口から再確認してください。',
      revoked:'City に入る資格を確認できませんでした。入口から再確認してください。',
      load:'City を読み込めませんでした。電波のよい所で、もう一度お試しください。'
    };
    clearInterval(watch);first.hidden=true;end.hidden=false;
    if(reason==='load'||reason==='error'){const b=end.querySelector('button')||end.insertBefore(document.createElement('button'),end.querySelector('a'));b.type='button';b.className='btn primary';b.textContent='もう一度読み込む';b.onclick=()=>{if(played)location.hash='go';location.reload();};}
    status.textContent=ended[reason]||'接続を終了しました。入口から再確認してください。';
  }
  /* 閉じるときは、先にサーバーへ資格を聞き直す（通信仕様 P02_03「閉じるときは資格を再検証し、パネルを破棄してから closed、失効していれば exit」。2026-12-28 第1回監査 A1-004）。
     答えが出るまで Unity は止まったまま。失効なら confirmNow が exit を送って終える。
     5 秒で確かめられないときは closed だけ送る。前の答えは捨ててあるので、資格が確かめられるまで操作は戻らない */
  let closing=false;
  async function closePanel(){
    if(!active||closing)return;
    closing=true;const id=active;panel.hidden=true;panel.dataset.closing='1';book?.remove();book=null;
    try{
      const again=async()=>{if(confirming)await confirming;if(frame&&active===id){admission=null;await confirmNow();}};   // 前から動いていた問い合わせの答えは、閉じたあとの資格ではない
      if(await Promise.race([again().then(()=>true),new Promise(r=>setTimeout(r,5000))])!==true)admission=null;
      if(!frame||active!==id)return;
      active=null;send('closed',id,{refresh:['session','membership']});
    }finally{closing=false;delete panel.dataset.closing;}
  }
  document.getElementById('close-panel').onclick=closePanel;
  addEventListener('keydown',e=>{if(e.key==='Escape')closePanel();});
  addEventListener('message',e=>{if(book&&e.origin===location.origin&&e.source===book.contentWindow&&e.data?.type==='sp-panel-close')closePanel();});
  function valid(m){
    if(!m || Object.getPrototypeOf(m)!==Object.prototype || m.v!==1 ||
      !Number.isSafeInteger(m.seq)||m.seq<=last||typeof m.requestId!=='string'||
      !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(m.requestId))return false;
    const fields={ready:['build'],open:['target','from'],status:['reason'],error:['code','detail'],tutorial:['action','step']};
    if(!Object.hasOwn(fields,m.op)||Object.keys(m).some(k=>!['v','seq','requestId','op',...fields[m.op]].includes(k)))return false;
    try{if(new TextEncoder().encode(JSON.stringify(m)).length>2048)return false;}catch{return false;}
    if(m.op==='ready')return !ready && m.build===build;
    if(!ready)return false;
    if(m.op==='open')return Object.hasOwn(targets,m.target)&&m.from&&Object.getPrototypeOf(m.from)===Object.prototype&&
      Object.keys(m.from).every(k=>k==='stationId')&&(!('stationId' in m.from)||allowedStations.has(m.from.stationId));
    if(m.op==='status')return ['visible','online','timeout','reload'].includes(m.reason);
    if(m.op==='tutorial')return ['progress','skip','finish'].includes(m.action)&&Number.isInteger(m.step)&&m.step>=1&&m.step<=14;
    return ['bad_message','open_timeout'].includes(m.code)&&m.detail===undefined;
  }
  let allowedStations=new Set();
  addEventListener('message',async e=>{
    if(!frame||e.origin!==location.origin||e.source!==frame.contentWindow||!valid(e.data))return;
    const m=e.data,id=m.requestId;
    if(m.op==='error'){
      if(m.code==='open_timeout'&&active===id){last=m.seq;active=null;panel.hidden=true;book?.remove();book=null;}
      return;
    }
    if(seen.has(id))return;
    if(seen.size>=4096){stop('error');return;}
    last=m.seq;seen.add(id);
    try{
      if(m.op==='ready'||m.op==='status'){
        ready=true;opened();
        // Unity records the request id only after postMessage returns, then waits on the
        // game loop. A fetch yields that loop and the official player (slow first frames)
        // expires the request before the answer arrives. Reply from the session already
        // checked at page load, on a microtask, then confirm again.
        queueMicrotask(()=>{
          if(!frame)return;
          if(!waiting){waitingAt=Date.now();setTimeout(answer,20500);}
          waiting=id;answer();
          if (m.op === 'ready') {
            const start = Number(sessionStorage.getItem('spLoginStart'));
            if (start > 0) { performance.measure('schoolpark-login-to-city', {start: 0, duration: Math.max(0, Date.now() - start)}); sessionStorage.removeItem('spLoginStart'); }
          }
          confirmNow();
        });
        return;
      }
      if(m.op==='tutorial'){
        // 番号は 1 つずつ順に受け取られる。続けて届いたときに追い越さないよう、前の 1 件を待つ
        const prev=tutorialLast;let next;tutorialLast=new Promise(r=>{next=r;});await prev;
        try{const r=await fetch('/api/phase02/city/tutorial',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({requestId:id,step:m.step,action:m.action})});
        send('tutorialAck',id,{saved:r.ok});}finally{next();}
        return;
      }
      if(active){send('closed',id,{refresh:['session','membership']});return;}
      active=id;
      if(leaseLeft())confirmNow();
      else{await confirmNow();if(!frame||active!==id)return;if(!leaseLeft()){active=null;return;}}   // 確かめられないときは開かない（Unity が 5 秒で戻す）
      // The same Passport book as the entry flow (page 4 Wallet, page 5 Pay). It reads its own session.
      const view=SPCityHud.take(),page=m.target==='wallet'?4:m.target==='pay'?5:view.page;
      const board=view.who==='BOARD'&&m.target==='passport',talk=!!(view.who&&m.target==='passport'&&!board);panel.classList.toggle('talk',talk);
      book=document.createElement('iframe');book.title=board?'依頼ボード':talk?'住民と話す':targets[m.target];panel.classList.remove('mh');if(talk)book.addEventListener('load',()=>{try{const b=book.contentDocument.body,up=()=>panel.classList.toggle('mh',b.classList.contains('w-mh'));up();new MutationObserver(up).observe(b,{attributes:true,attributeFilter:['class']});}catch(e){}});book.src='/entry/?bare=1&panel='+(m.target==='passport'?view.act:'')+(board?'#/37/open':talk?'&talk=1#/36/'+view.who:'#/35/p'+page);
      // パスポートの本には自分の「×」があるので、本が開いている間は City の「閉じる」を重ねない（入金などの画面では出す）
      panel.classList.remove('bk','pg');book.addEventListener('load',()=>{try{const b=book.contentDocument.body,own=()=>{const on=b.classList.contains('sp-passport-open');panel.classList.toggle('bk',on);panel.classList.toggle('pg',!on);};own();new MutationObserver(own).observe(b,{attributes:true,attributeFilter:['class']});}catch{/* keep the close button */}});
      document.getElementById('panel-content').replaceChildren(book);
      if(active!==id)return;
      panel.hidden=false;book.focus();send('opened',id);
    }catch{stop('error');}
  });
  addEventListener('online',()=>{if(frame&&first.hidden)confirmNow();});   // 切れている間は City（Unity）が「再接続を待っています」と出して操作を止める。つながったらすぐ確かめ直す
  /* 街だけを片づけて、開く前の状態にもどす */
  function leave(){
    clearTimeout(timer);clearInterval(watch);active=null;SPCityHud.stop();frame?.remove();frame=null;panel.hidden=true;book?.remove();book=null;first.hidden=true;
    last=0;seq=0;ready=false;seen.clear();waiting='';failing=0;cut=false;tutorialLast=Promise.resolve();
  }
  try{
    const s0=await admit();
    /* ログインしていて、公式パスがまだない人・確かめられなかった人も、メイン画面までは開く（Emu Inquiry OS は公式パスがいらない。2026-12-31 創業者）。街に入れるかは、押したときにサーバーがもう一度決める */
    const passless=s=>['pass_absent','pass_revoked','pass_unknown'].includes(s?.reason)?'none':s?.reason==='verification_unavailable'?'unsure':'';
    const guest=s0.state!=='entered'&&window.SPCityHub?passless(s0):'';
    if(s0.state!=='entered'&&!guest){
      // ログインしていない・資格が確かめられない人は、入口へ。続けて 2 回は送らない（行ったり来たりしない）
      let sent=0;try{sent=+sessionStorage.getItem('sp_city_out')||0;}catch{/* storage unavailable */}
      if(live&&['expired','revoked'].includes(s0.state)&&Date.now()-sent>60000){try{sessionStorage.setItem('sp_city_out',String(Date.now()));}catch{/* storage unavailable */}(window.SPCityTurn?parent:window).location.replace('/entry/');return;}
      stop(['expired','revoked'].includes(s0.state)?s0.state:'load');return;
    }
    // The picture stays on this page. Existing Emu data is read only here, so edits are kept in this browser.
    let mine='';
    const contact=live?async v=>{const r=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...v,source:'schoolpark-city'})});const j=await r.json().catch(()=>({}));if(!r.ok||!j.success)throw Error('contact');}:null;
    const shared=async(path,body)=>{const r=await fetch('/api/phase02/city/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error('city'),{code:String(j.error||'')});return j;};
    const options={guest,async again(){let s=null;try{s=await check();}catch{/* つながらない */}return s?.state==='entered'?'':passless(s)||'unsure';},contact,books:v=>shared('books'+(v?'?v='+encodeURIComponent(v):'')),tryBook:v=>shared('books/try',v),water:n=>shared('tree',{n}),emuNote:live?'':'試験用（本番の記録は出ません）',emuPost:true,stage:true,
      // 冷蔵庫くん（今の Emu と同じ AI の会話）。失敗したときは種類だけ返し、HUD が既存と同じ言葉で答える
      async economy(method,path,body){const r=await fetch('/api/phase02/city/reizo/economy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method,path,body})});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(String(j.error||'ECONOMY_UNAVAILABLE').slice(0,60));return j;},
      async reizo(body){const r=await fetch('/api/phase02/city/reizo',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error('reizo'),{category:String(j.category||j.error||'unavailable')});return j;},
      async emu(screen){const r=await fetch('/api/phase02/emu/open',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({screen})});if(!r.ok)throw Error('emu');return (await r.json()).url;},
      note:live?'City で変えた名前と写真は、この端末の City だけに出ます。Emu forS の名前と写真は変わりません。':'この確認用の画面で変えた内容は、この端末だけに残ります。既存の Emu の名前と写真は変わりません。',
      async load(){const r=await fetch('/api/phase02/profile',{cache:'no-store'});if(!r.ok)throw Error('profile');const p=await r.json();SPCityHud.owner(p.owner===true);mine='sp_city_me_'+p.key;
        try{return JSON.parse(localStorage.getItem(mine))||p;}catch{return p;}},
      async save(v){if(!mine)throw Error('profile');localStorage.setItem(mine,JSON.stringify(v));},
      async logout(){for(const url of ['/api/phase02/logout','/staging/api/setup/logout'])await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).catch(()=>{});stop('logout');location.replace(live?'/city-emu/leave':'/entry/');},
      home(){leave();play().catch(()=>stop('error'));}};   // メイン画面（地球儀）にもどる。ページは読み直さない（2026-12-31 創業者のスマホで、読み直しの途中で止まった）
    // メイン画面（地球儀）。Emu forS が押されたら、先に受け取っている街のファイルを待ち、参加資格をもう一度確かめてから街を開く。#go は「もう一度読み込む」（メイン画面をとばす）
    let again=location.hash==='#go';if(again)history.replaceState(null,'',location.pathname);
    async function play(){
    let got=0,s=admission;const skip=again;again=false;
    if(!skip&&window.SPCityHub){   // 入れ替え中の古い /city には、メイン画面の部品がまだ無い
      const w=await SPCityHub.open(options);first.hidden=false;const u=first.querySelector('u'),num=first.querySelector('strong').firstChild;
      let end=w.end,seen=-1,at=Date.now();w.done.then(()=>{end=true;});
      while(!end&&Date.now()-at<20000){if(w.bytes!==seen){seen=w.bytes;at=Date.now();}got=Math.round(w.pct()*.6);u.style.width=got+'%';num.textContent=got;await new Promise(r=>setTimeout(r,150));}   // 20 秒まったく進まなければ、待たずに街に任せる
      if(end&&w.bytes)got=60;s=await check();if(s.state!=='entered'){stop(['expired','revoked'].includes(s.state)?s.state:'error');return;}
    }
    played=true;build=s.build;allowedStations=new Set(s.stationIds||[]);
    frame=document.createElement('iframe');frame.title='SchoolParkCity';frame.allow='fullscreen; autoplay';frame.src='/city-app/index.html';
    document.getElementById('city').append(frame);SPCityHud.start(frame,options);
    {
      first.hidden=false;const bar=first.querySelector('u'),num=first.querySelector('strong');
      // メイン画面で受け取り済みの分（0〜60%）の続きから数える。Unity の目盛りは 90% で止まり、そのあと組み立てに数秒かかるので、残りはゆっくり進める
      const base=got;let shown=base;if(loadedBefore)first.querySelector('span').textContent='このままお待ちください';
      const tell=()=>{let p=0;try{p=parseFloat(frame.contentDocument.querySelector('#hub-load i').style.width)||0;}catch{/* not loaded yet */}
        const goal=base+(80-base)*Math.min(1,p/90);shown=p>=90&&shown>=79.5?shown+(99-shown)*.02:Math.max(shown,Math.min(goal,shown+Math.max(3,(goal-shown)*.4)));bar.style.width=shown+'%';num.firstChild.textContent=Math.floor(shown);};
      tell();watch=setInterval(tell,200);
    }
    // The fixture child answers ready immediately. The official embed is about 35MB.
    // 遅い回線では 60MB あまりに数分かかる。読み込みが進んでいる間は待ち、8 分まったく進まないときだけ終える（目盛りは大きなファイルの途中では動かない。長くても 15 分）
    const quiet=/^p02-embed-\d{8}-\d{4}$/.test(build)?480000:30000,began=Date.now();let mark='',moved=began;
    const wait=()=>{let now='';try{if(frame.contentDocument.querySelector('#hub-msg:not([hidden])'))return stop('load');if(frame.contentWindow.hubRetry&&!first.hidden)first.querySelector('span').textContent='回線が途切れたので、続きから読み直しています';now=frame.contentDocument.querySelector('#hub-load i').style.width;}catch{/* not loaded yet */}
      if(now!==mark){mark=now;moved=Date.now();}
      if(Date.now()-began>60000&&!first.hidden&&!frame?.contentWindow.hubRetry)first.querySelector('span').textContent='回線がゆっくりなため、時間がかかっています。読み込みは続いています';
      if(Date.now()-moved>=quiet||Date.now()-began>900000)return stop('error');timer=setTimeout(wait,1000);};
    timer=setTimeout(wait,1000);
    }
    await play();
  }catch{stop('error');}
})();
