(()=>{
/* 日常の神々（11/30 作り直し）。
   ① 大きすぎ → 1画面（上に CPU・まん中に場・下に手札）。手札は高さを決めて小さく
   ② 対戦カードゲームらしい並び　③ 上下に動かさずに遊べる
   ④ 召喚の演出が見える：場は常に画面の中。カードが飛ぶ→相手が裏返る→VS→技→ダメージの数字と揺れ
   ⑤ 絵が切れる・伸びる → 1柱ずつの絵（cards/00〜18.jpg）を縦横比のまま見せる
   ⑥ お札：入れ替え（手札1枚を山札に戻してランダムに1枚引く）・千里眼（CPUの神を見る）・返し罠
   ⑦ 不具合：運送の神の +2 が攻撃しない神にも付いていた／重複の神が最大8を超えていた／結果の画面が無かった */
const root=document.getElementById('godgame');const $=s=>root.querySelector(s);
const MAX=24;
const gods=[
{name:'ア・ラーム',role:'起床の神',atk:4,heal:0,guard:0,desc:'攻撃4。前のラウンドに回復した相手には攻撃＋2。'},
{name:'イマナンテ',role:'開き直しの神',atk:3,heal:0,guard:3,desc:'攻撃3・防御3。「今なんて？」で攻撃を受け流す。'},
{name:'サロンパス',role:'鎮痛の神',atk:2,heal:4,guard:0,desc:'攻撃2・回復4。いたわりながら反撃。'},
{name:'グヌヌ',role:'言い負かされの神',atk:5,heal:0,guard:0,desc:'攻撃5。ラウンド開始時、自分の気力が相手より低ければ攻撃8。'},
{name:'ユルシタル',role:'心の広い神',atk:0,heal:5,guard:4,desc:'回復5・防御4。攻撃せず、心を立て直す。'},
{name:'カサネル',role:'重複の神',atk:2,heal:0,guard:0,desc:'前回の自分の攻撃力＋2で攻撃（最大8）。初回は攻撃2。'},
{name:'カワランテ',role:'誤差の神',atk:3,heal:0,guard:0,desc:'攻撃3。受けるダメージを最大2にする。貫通には無効。'},
{name:'シュラバトス',role:'発覚の神',atk:5,heal:0,guard:0,desc:'貫通攻撃5。相手の防御とダメージ上限を無視。'},
{name:'キャベ神',role:'胃もたれの神',atk:0,heal:8,guard:0,desc:'回復8。攻撃はしない。ピンチから一気に回復。'},

{name:'アザス',role:'感謝の神',atk:2,heal:3,guard:0,desc:'攻撃2・回復3。前回、自分が実際に回復していれば回復6。'},
{name:'サーセン',role:'謝罪の神',atk:1,heal:1,guard:5,desc:'攻撃1・回復1・防御5。深いお辞儀で受け流す。'},
{name:'オネシャス',role:'懇願の神',atk:1,heal:3,guard:1,desc:'攻撃1・防御1・回復3。開始時の気力が12以下なら回復7。'},
{name:'モノモウス',role:'異議の神',atk:4,heal:0,guard:0,desc:'攻撃4。相手のこのラウンドの回復を0にする。'},
{name:'ドセイロン',role:'王道の神',atk:6,heal:0,guard:1,desc:'攻撃6・防御1。正面から堂々と勝負。'},
{name:'アラマー',role:'驚きの神',atk:3,heal:0,guard:2,desc:'攻撃3・防御2。相手の前回の攻撃力が5以上なら攻撃6。'},
{name:'ハトバス',role:'観光の神',atk:2,heal:3,guard:2,desc:'攻撃2・回復3・防御2。旅で気分をリフレッシュ。'},
{name:'マガサス',role:'犯罪の神',atk:4,heal:2,guard:0,desc:'攻撃4・回復2。開始時の気力が相手より低ければ回復4。'},
{name:'ヒノニトン',role:'運送の神',atk:3,heal:0,guard:2,desc:'攻撃3・防御2。次のラウンドの自分の攻撃力を＋2（攻撃する神のとき）。'},
{name:'オカーン',role:'全てを司る神',atk:3,heal:3,guard:3,desc:'攻撃3・回復3・防御3。お母さんは攻守も回復もお任せ。'}];

/* お札。1回の対戦で、それぞれ1回だけ。CPU は入れ替えと返し罠を持つ（千里眼は、先に選ぶ CPU には意味がない） */
const CHARMS={
 swap:{icon:'🔄',name:'入れ替え札',short:'入れ替え',desc:'えらんだ手札を1枚山札に戻し、山札からランダムに1枚引く。そのまま召喚できる。'},
 peek:{icon:'👁',name:'千里眼札',short:'千里眼',desc:'CPUがこのラウンドにえらんだ神を、召喚の前に見る。'},
 trap:{icon:'🌀',name:'返し罠',short:'返し罠',desc:'このラウンドに受けるダメージを半分（切り上げ）にし、防いだ分を相手に返す。ダメージを受けなければ空振り。'}
};
let state;

// 19柱の召喚演出。ゲームの計算と分離したCSSアニメーション。
const effects=[
['alarm','おはよう、起きる時間！','☀','目覚めの鐘'],
['dodge','今なんて？','？','華麗な聞き流し'],
['patch','痛いの、飛んでいけ。','✚','癒やしの湿布'],
['rage','ぐ、ぐぬぬ…！','♨','悔しさ大噴火'],
['mercy','ええんやで。','♡','すべてを許す光'],
['echo','もう一枚、重ねよう。','◇','重なる残像'],
['error','まあ、変わらんて。','≈','誤差のゆらぎ'],
['reveal','すべて、お見通しだ！','！','秘密の開封'],
['leaves','おなか、いたわろう。','🍃','キャベツの祝福'],
['thanks','アザス！ 感謝を力に。','🌸','感謝の花吹雪'],
['bow','サーセンでした！','💧','全力のお辞儀'],
['wish','どうか、オネシャス！','✦','祈りの流れ星'],
['objection','ちょっと、物申す！','！','異議ありの一撃'],
['royal','これぞ、王道。','♛','王者の光剣'],
['surprise','あらまあ！','!?','びっくり大反響'],
['tour','神々の旅へ、ご案内。','🕊','ハトバス出発'],
['shadow','ちょっと、魔が差して。','◆','忍び寄る影'],
['delivery','力を、お届け！','📦','神速の配達'],
['mother','ごはん食べて、元気出し！','☀','オカーンの大後光']
];
const reduced=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return false;}};
const wait=ms=>new Promise(r=>setTimeout(r,reduced()?0:ms));

/* 1柱ずつの絵。前は2枚の大きな絵から位置をずらして切り出していて、端が切れたり縦に伸びたりしていた */
const art=(id,eager)=>`<img class="art" src="./cards/${String(id).padStart(2,'0')}.jpg" alt="${gods[id].name}" ${eager?'':'loading="lazy"'} decoding="async" draggable="false">`;
const title=id=>`<span class="role">${gods[id].role}</span><span class="cardname">${gods[id].name}</span>`;
function summonMarkup(id,side){
 const [kind,line,particle,move]=effects[id];
 return `<div class="summon summon-${kind}"><div class="summon-halo" aria-hidden="true"></div><div class="summon-portrait">${art(id,true)}</div><div class="summon-particles" aria-hidden="true">${Array.from({length:6},(_,i)=>`<span style="--i:${i};--x:${(i%3-1)*48}px;--y:${Math.floor(i/3)?-65:55}px">${particle}</span>`).join('')}</div><span class="summon-move">${move}</span></div><span class="cardname">${gods[id].name}</span><span class="summon-line">「${line}」</span>${side&&state.visual?.[side]&&state.shown?`<span class="summon-numbers">回復 ＋${state.visual[side].heal} ／ ダメージ −${state.visual[side].damage}</span>`:''}`;
}

const shuffle=()=>{const a=gods.map((_,i)=>i);for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
function makePlayer(){let deck=shuffle();return {hp:MAX,deck,hand:deck.splice(0,3),last:0,lastHeal:0,nextBonus:0};}
function power(id,self,other){
 let g=gods[id],atk=g.atk,heal=g.heal;
 if(id===0&&other.lastHeal>0)atk+=2;
 if(id===3&&self.hp<other.hp)atk=8;
 if(id===5)atk=Math.min(8,self.last+2);
 if(id===9&&self.lastHeal>0)heal=6;
 if(id===11&&self.hp<=12)heal=7;
 if(id===14&&other.last>=5)atk=6;
 if(id===16&&self.hp<other.hp)heal=4;
 /* 運送の神の +2 は「攻撃力」に足す。攻撃しない神（キャベ神・ユルシタル）には付けない（前は回復の神が攻撃2をしていた） */
 if(atk>0)atk+=self.nextBonus||0;
 if(id===5)atk=Math.min(8,atk); // 重複の神は +2 が乗っても最大8（説明どおり）
 return {atk,heal,guard:g.guard,pierce:id===7,cap:id===6?2:Infinity};
}
/* 1ラウンドの計算（画面と切り離して確かめられるように）。回復 → 同時攻撃。
   返し罠：受けるはずだったダメージの半分（切り上げ）だけ受け、残りを相手に返す。返した分はもう一度は返らない */
function resolve(p,c,id,ci,traps={}){
 const a=power(id,p,c),b=power(ci,c,p);
 const ph=ci===12?0:Math.min(a.heal,MAX-p.hp),ch=id===12?0:Math.min(b.heal,MAX-c.hp);
 const rawC=a.pierce?a.atk:Math.min(b.cap,Math.max(0,a.atk-b.guard));
 const rawP=b.pierce?b.atk:Math.min(a.cap,Math.max(0,b.atk-a.guard));
 let toP=rawP,toC=rawC,backC=0,backP=0;
 if(traps.p&&rawP>0){const take=Math.ceil(rawP/2);backC=rawP-take;toP=take;}
 if(traps.c&&rawC>0){const take=Math.ceil(rawC/2);backP=rawC-take;toC=take;}
 toP+=backP;toC+=backC;
 return {a,b,ph,ch,toP,toC,backC,backP,trapP:!!traps.p,trapC:!!traps.c};
}
function cpuScore(id,noise){const {p,c}=state;const a=power(id,c,p);return a.atk+Math.min(a.heal,MAX-c.hp)*.95+a.guard*.6+(id===6?2:0)+(noise?Math.random()*3:0);}
function lockCPU(){
 const {c}=state;
 /* CPU のお札：手札が弱いときに入れ替え。罠は気力が減ってきたら、ときどき仕掛ける（あなたには召喚まで分からない） */
 state.cpuSwapped=null;
 if(state.cCharms.swap&&c.deck.length&&state.round>=2){
  const sc=c.hand.map(id=>({id,s:cpuScore(id,false)})).sort((x,y)=>x.s-y.s);
  if(sc[sc.length-1].s<4.5){const out=sc[0].id;const k=Math.floor(Math.random()*c.deck.length);const inn=c.deck.splice(k,1)[0];c.hand[c.hand.indexOf(out)]=inn;c.deck.splice(Math.floor(Math.random()*(c.deck.length+1)),0,out);state.cCharms.swap=0;state.cpuSwapped=true;}
 }
 state.cTrap=false;
 if(state.cCharms.trap){const ch=state.round>=17?0.6:c.hp<=14?0.3:0.1;if(Math.random()<ch){state.cTrap=true;state.cCharms.trap=0;}}
 state.cpu=c.hand.map(id=>({id,s:cpuScore(id,true)})).sort((a,b)=>b.s-a.s)[0].id;
}
function start(){
 state={p:makePlayer(),c:makePlayer(),round:1,phase:'pick',selected:null,logs:[],pCharms:{swap:1,peek:1,trap:1},cCharms:{swap:1,trap:1},trapArmed:false,peeked:false,shown:false,drawn:null};
 lockCPU();render();
 $('#gg-over').hidden=true;
}
const hpClass=(el,hp)=>el.parentElement.classList.toggle('low',hp<=8);
function slot(sel,html,cls){const el=$(sel);el.className='slot'+(cls?' '+cls:'');el.innerHTML=html;}
function render(){
 const s=state;
 $('#gg-round').textContent=`第${Math.min(s.round,gods.length)} / ${gods.length} 戦`;
 const view=s.view||{p:s.p.hp,c:s.c.hp};
 for(const k of ['p','c']){const hp=view[k];$(`#gg-${k}hp`).textContent=`気力 ${hp} / ${MAX}`;const bar=$(`#gg-${k}bar`);bar.style.width=hp/MAX*100+'%';hpClass(bar,hp);}
 $('#gg-deck').textContent=`山札 ${s.p.deck.length}枚`;
 $('#gg-cbacks').innerHTML='<i></i>'.repeat(s.c.hand.length-(s.phase==='pick'?1:0));
 $('#gg-ccharms').textContent=(s.cCharms.swap?'🔄':'')+(s.cCharms.trap||s.cTrap&&s.phase==='pick'?'🌀':'');
 $('#gg-ccharms').title='CPUのお札（入れ替え・返し罠）';
 const picking=s.phase==='pick';
 $('#gg-hand').innerHTML=s.p.hand.map(id=>`<button type="button" class="godcard${s.drawn===id?' drawn':''}" data-id="${id}" aria-pressed="${s.selected===id}" ${picking?'':'disabled'}>${art(id,true)}<span class="cardtext"><span class="cardname">${gods[id].name}</span><span class="tag">攻${gods[id].atk}・回${gods[id].heal}・防${gods[id].guard}</span></span></button>`).join('');
 s.drawn=null;
 if(picking){
  $('#gg-selected').textContent=s.selected==null?'カードをタップしてえらぶ。もう一度タップで大きく見る。':`${gods[s.selected].name}：${gods[s.selected].desc}（今回の攻撃 ${power(s.selected,s.p,s.c).atk}）`;
 }
 /* お札のボタン */
 const pc=s.pCharms;
 $('#gg-charms').innerHTML=Object.entries(CHARMS).map(([k,v])=>{
  const left=pc[k]>0,armed=k==='trap'&&s.trapArmed;
  const can=picking&&(left||armed)&&(k!=='swap'||(s.selected!=null&&s.p.deck.length>0))&&(k!=='peek'||!s.peeked);
  const label=armed?`${v.icon} 罠を仕掛け中`:`${v.icon} ${v.short}${left?'':'（使用済み）'}`;
  return `<button type="button" data-charm="${k}" ${k==='trap'?`aria-pressed="${armed}"`:''} class="${left||armed?'':'used'}" ${can?'':'disabled'} title="${v.desc}">${label}</button>`;
 }).join('');
 /* 戦っている間もボタンを残す（消すと手札の位置が動いてしまう） */
 $('#gg-play').hidden=!(picking||s.phase==='battle');$('#gg-play').disabled=!picking||s.selected==null;$('#gg-play').textContent=s.phase==='battle'?'召喚中…':'この神を召喚';
 $('#gg-next').hidden=s.phase!=='result';$('#gg-restart').hidden=s.phase!=='end';
 if(picking){
  slot('#gg-pslot',s.selected==null?'<span class="hint">あなたの召喚待ち</span><span>✦</span>':art(s.selected,true)+title(s.selected));
  slot('#gg-cslot',s.peeked?art(s.cpu,true)+title(s.cpu)+'<span class="hint">👁 千里眼で見えた</span>':'<div class="cardback">✦</div><span class="hint">CPUはえらび済み</span>',s.peeked?'peeked':'');
  $('#gg-status').textContent=s.trapArmed?'🌀 罠を仕掛けた。どの神にお願いする？':'どの神にお願いする？';
  $('#gg-vs').classList.remove('on');
  for(const k of ['p','c'])$(`#gg-${k}pop`).classList.remove('on');
 }else if(s.phase!=='battle'){
  $('#gg-status').textContent=s.message;
 }
 $('#gg-log').innerHTML=s.logs.map(t=>`<li>${t}</li>`).join('');
}
function pop(side,heal,dmg){
 const el=$(`#gg-${side}pop`);el.classList.remove('on');void el.offsetWidth;
 el.innerHTML=(heal?`<span class="hl">+${heal}</span>`:'')+(dmg?`<span class="dm">−${dmg}</span>`:'')+(!heal&&!dmg?'<span>±0</span>':'');
 if(!heal&&!dmg){el.classList.remove('on');return;}
 el.classList.add('on');
 if(dmg){const w=el.parentElement;w.classList.remove('shake');void w.offsetWidth;w.classList.add('shake');}
}
function banner(text){const el=$('#gg-banner');el.classList.remove('on');void el.offsetWidth;el.textContent=text;el.classList.add('on');}
async function play(){
 const s=state;if(s.phase!=='pick'||s.selected==null)return;
 closeZoom();
 const id=s.selected,ci=s.cpu;
 const pTrap=s.trapArmed;if(pTrap){s.pCharms.trap=0;}
 const r=resolve(s.p,s.c,id,ci,{p:pTrap,c:s.cTrap});
 const before={p:s.p.hp,c:s.c.hp};
 s.p.hp=Math.max(0,s.p.hp+r.ph-r.toP);s.c.hp=Math.max(0,s.c.hp+r.ch-r.toC);
 /* 運送の神の +2 は次のラウンドだけ（使っても使わなくても消える） */
 s.p.nextBonus=id===17?2:0;s.c.nextBonus=ci===17?2:0;
 s.p.last=r.a.atk;s.c.last=r.b.atk;s.p.lastHeal=r.ph;s.c.lastHeal=r.ch;
 s.p.hand.splice(s.p.hand.indexOf(id),1);s.c.hand.splice(s.c.hand.indexOf(ci),1);
 s.played=id;s.visual={p:{heal:r.ph,damage:r.toP},c:{heal:r.ch,damage:r.toC}};
 const trapText=(r.trapP?(r.backC?`　🌀あなたの返し罠：${r.backC}返した`:'　🌀あなたの返し罠は空振り'):'')+(r.trapC?(r.backP?`　🌀CPUの返し罠：${r.backP}返された`:'　🌀CPUの返し罠は空振り'):'');
 s.message=`あなた：${r.ph}回復・${r.toP}ダメージ ／ CPU：${r.ch}回復・${r.toC}ダメージ`+trapText;
 s.logs.unshift(`第${s.round}戦 ${gods[id].name} vs ${gods[ci].name} — ${s.message}`+(s.cpuSwapped?'（CPUは入れ替え札を使った）':''));
 const over=!s.p.hp||!s.c.hp||s.round===gods.length;
 /* 演出：画面を動かさずに場で見せる。カードが飛ぶ → CPU が表に → VS → 技 → 数字と揺れ */
 s.phase='battle';s.shown=false;s.view=before;s.trapArmed=false;
 render();
 $('#gg-status').textContent='召喚！';
 slot('#gg-pslot',summonMarkup(id,'p'),'fly');
 slot('#gg-cslot','<div class="cardback">✦</div><span class="hint">CPU</span>','');
 await wait(450);
 slot('#gg-cslot',summonMarkup(ci,'c'),'flip');
 $('#gg-vs').classList.add('on');
 await wait(900);
 if(r.trapC){banner(r.backP?`🌀 CPUの返し罠！ ${r.backP} 返された`:'🌀 CPUの返し罠…空振り');await wait(1100);}
 if(r.trapP){banner(r.backC?`🌀 返し罠発動！ ${r.backC} 返した`:'🌀 返し罠…空振り');await wait(1100);}
 s.view={p:s.p.hp,c:s.c.hp};s.shown=true;
 render();
 slot('#gg-pslot',summonMarkup(id,'p'),r.toP?'hit':'');
 slot('#gg-cslot',summonMarkup(ci,'c'),r.toC?'hit':'');
 $('#gg-vs').classList.add('on');
 pop('p',r.ph,r.toP);pop('c',r.ch,r.toC);
 await wait(700);
 s.view=null;
 if(over){
  s.phase='end';
  const win=s.p.hp>s.c.hp,draw=s.p.hp===s.c.hp;
  s.message=(draw?'引き分け！':win?'あなたの勝利！ 神々もご満悦。':'CPUの勝利。グヌヌ…もう一戦！')+` 気力 ${s.p.hp} 対 ${s.c.hp}`;
  saveRecord(draw?'draw':win?'win':'lose');
  render();
  $('#gg-over-title').textContent=draw?'引き分け':win?'勝利！':'敗北…';
  $('#gg-over-text').textContent=`${s.message}（${s.round}戦目で決着）`;
  $('#gg-over').hidden=false;$('#gg-over-again').focus();
 }else{s.phase='result';render();$('#gg-next').focus();}
}
function next(){
 const s=state;if(s.phase!=='result')return;
 for(const p of [s.p,s.c])if(p.deck.length)p.hand.push(p.deck.shift());
 s.drawn=s.p.hand[s.p.hand.length-1];
 s.round++;s.phase='pick';s.selected=null;s.peeked=false;s.shown=false;s.visual=null;
 lockCPU();render();
}
/* 戦績はこの端末だけに残す（数だけ） */
const REC='dailyGods.record.v1';
function loadRecord(){try{const r=JSON.parse(localStorage.getItem(REC)||'{}');return {win:r.win|0,lose:r.lose|0,draw:r.draw|0};}catch(e){return {win:0,lose:0,draw:0};}}
function saveRecord(k){const r=loadRecord();r[k]++;try{localStorage.setItem(REC,JSON.stringify(r));}catch(e){}showRecord();}
function showRecord(){const r=loadRecord();$('#gg-record').textContent=`これまでの戦績（この端末）：${r.win}勝 ${r.lose}敗 ${r.draw}分け`;}

function useCharm(k){
 const s=state;if(s.phase!=='pick')return;
 if(k==='trap'){
  if(s.trapArmed){s.trapArmed=false;}else if(s.pCharms.trap){s.trapArmed=true;}
  render();return;
 }
 if(!s.pCharms[k])return;
 if(k==='peek'){s.pCharms.peek=0;s.peeked=true;s.logs.unshift(`第${s.round}戦 👁 千里眼札：CPUは「${gods[s.cpu].name}」をえらんでいた`);render();return;}
 if(k==='swap'){
  if(s.selected==null||!s.p.deck.length)return;
  const out=s.selected;const k2=Math.floor(Math.random()*s.p.deck.length);const inn=s.p.deck.splice(k2,1)[0];
  s.p.hand[s.p.hand.indexOf(out)]=inn;
  s.p.deck.splice(Math.floor(Math.random()*(s.p.deck.length+1)),0,out);
  s.pCharms.swap=0;s.selected=inn;s.drawn=inn;
  s.logs.unshift(`第${s.round}戦 🔄 入れ替え札：${gods[out].name} を戻して ${gods[inn].name} を引いた`);
  render();
 }
}
/* カードを大きく見る */
function openZoom(id){
 $('#gg-zoom-body').innerHTML=`<div class="zoom-card">${art(id,true)}${title(id)}<span class="tag">攻${gods[id].atk}・回${gods[id].heal}・防${gods[id].guard}（今回の攻撃 ${power(id,state.p,state.c).atk}）</span><span class="desc">${gods[id].desc}</span></div>`;
 $('#gg-zoom').hidden=false;$('#gg-zoom-play').focus();
}
function closeZoom(){$('#gg-zoom').hidden=true;}
function openSheet(tab){
 $('#gg-sheet').hidden=false;
 for(const b of root.querySelectorAll('[data-tab]'))b.setAttribute('aria-selected',String(b.dataset.tab===tab));
 for(const p of root.querySelectorAll('[data-pane]'))p.hidden=p.dataset.pane!==tab;
}

$('#gg-hand').addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(!b||state.phase!=='pick')return;const id=Number(b.dataset.id);if(state.selected===id){openZoom(id);return;}state.selected=id;render();});
$('#gg-charms').addEventListener('click',e=>{const b=e.target.closest('[data-charm]');if(b&&!b.disabled)useCharm(b.dataset.charm);});
$('#gg-play').addEventListener('click',play);
$('#gg-zoom-play').addEventListener('click',play);
$('#gg-next').addEventListener('click',next);
$('#gg-restart').addEventListener('click',start);
$('#gg-over-again').addEventListener('click',start);
$('#gg-over-log').addEventListener('click',()=>{$('#gg-over').hidden=true;openSheet('log');});
$('#gg-menu-btn').addEventListener('click',()=>openSheet('rules'));
root.addEventListener('click',e=>{
 const t=e.target.closest('[data-tab]');if(t)openSheet(t.dataset.tab);
 if(e.target.closest('[data-close]')){$('#gg-sheet').hidden=true;closeZoom();}
 if(e.target.classList.contains('sheet')||e.target.classList.contains('zoom')){e.target.hidden=true;}
});
addEventListener('keydown',e=>{if(e.key==='Escape'){$('#gg-sheet').hidden=true;closeZoom();}});

$('#gg-charm-rules').innerHTML=Object.values(CHARMS).map(v=>`<div>${v.icon} <b>${v.name}</b>：${v.desc}</div>`).join('');
$('#gg-catalog').innerHTML=gods.map((g,id)=>`<div class="entry">${art(id)}${title(id)}<span class="tag">攻${g.atk}・回${g.heal}・防${g.guard}</span><span>${g.desc}</span></div>`).join('');
showRecord();
start();
/* 確かめ用（画面の外からは何も書き換えない） */
window.__dailyGods={get state(){return state;},gods,CHARMS,power,resolve,lockCPU,start};
})();
