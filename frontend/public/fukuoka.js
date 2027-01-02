
const $=s=>document.querySelector(s)
const jobs=[
 {id:'bakery1',name:'パン屋の仕込み計画',skill:'需要予測',gift:'いちご色',color:'#f65472',x:180,
 intro:'朝の予約は30個。朝と昼は別のパンで、余りは昼に回せません。予約客を待たせず、売れ残りを出さないのが目標です。',
 q:'開店前に何個焼く？',a:[20,30,40],unit:'個',
 news:'雨が上がり、昼の注文が10個入りました。',q2:'追加で何個焼く？',b:[0,10,20],
 result:(a,b)=>[Math.max(0,30-a),'朝に渡せなかったパン',Math.max(0,10-b),'昼の不足',Math.max(0,a-30)+Math.max(0,b-10),'売れ残り'],
 lesson:'予約分を先に確保し、追加分は注文を見て焼くと、食品ロスを抑えられます。'},
 {id:'park1',name:'警固公園の受付配置',skill:'チーム運営',gift:'空色',color:'#4bb9ff',x:495,
 intro:'スタッフは4人。1人が10分で10人を案内できます。東口に30人、西口に10人が到着。各回10分以内に全員を案内しましょう。',
 q:'東口に何人置く？ 残りは西口へ。',a:[1,2,3],unit:'人',
 news:'次の10分は東口に10人、西口に30人が到着します。',q2:'東口から西口へ何人移す？',b:[0,1,2],
 result:(a,b)=>[Math.abs(a-3)*10,'最初の回の待ち人数',Math.abs(a-b-1)*10,'次の回の待ち人数'],
 lesson:'混む入口に合わせてスタッフを移すと、人数を増やさずに待ち時間を減らせます。'},
 {"id": "hotel1", "area": "博多区・博多駅前", "name": "ホテルの客室準備", "skill": "工程管理", "gift": "若草", "color": "#80be73", "intro": "チェックインまでに24室の清掃が必要です。1人が3室ずつ担当します。", "q": "必要な清掃スタッフは最少で何人？", "a": [6, 8, 10], "news": "団体客が早く到着。残る12室を、1人2室ずつで仕上げます。", "q2": "残りの清掃に最低何人必要？", "b": [4, 6, 8], "unit": "人", "lesson": "締め切りが変わったら、残りの仕事量と時間から配置を計算し直します。", "place": 1,
 result:(a,b)=>[Math.abs(a-8),'最初の計画との差',Math.abs(b-6),'変更後の計画との差']},
 {"id": "cargo1", "area": "東区・香椎", "name": "青果の共同配送", "skill": "物流", "gift": "みかん", "color": "#fa9134", "intro": "1便に8箱積めます。朝の注文は34箱です。", "q": "最少で何便必要？", "a": [4, 5, 6], "news": "午後は18箱。冷蔵車に変更し、1便6箱まで積めます。", "q2": "午後の最少便数は？", "b": [2, 3, 4], "unit": "便", "lesson": "荷物が少しでも残ればもう1便必要です。車種ごとに積載量も確認します。", "place": 2,
 result:(a,b)=>[Math.abs(a-5),'最初の計画との差',Math.abs(b-3),'変更後の計画との差']},
 {"id": "bus1", "area": "南区・大橋", "name": "駅前の送迎計画", "skill": "交通計画", "gift": "藤", "color": "#a792e5", "intro": "1台に乗れるのは20人。朝の利用者は60人です。", "q": "全員が一度に乗れる最少台数は？", "a": [2, 3, 4], "news": "帰りは15人が電車に変更。送迎には25人乗りを使えます。", "q2": "帰りは最少で何台？", "b": [1, 2, 3], "unit": "台", "lesson": "時間帯ごとの人数と車両の定員を合わせて、乗り残しを防ぎます。", "place": 3,
 result:(a,b)=>[Math.abs(a-3),'最初の計画との差',Math.abs(b-2),'変更後の計画との差']},
 {"id": "fish1", "area": "西区・姪浜", "name": "鮮魚の仕入れ", "skill": "在庫管理", "gift": "青緑", "color": "#269997", "intro": "予約は刺身定食30食。魚1尾で3食作れます。在庫は4尾です。", "q": "ぴったり何尾買い足す？", "a": [4, 6, 10], "news": "予約分を完売。新たに12食の注文が入りました。", "q2": "残りの在庫を使って、追加発注は最少何尾？", "b": [0, 2, 4], "unit": "尾", "lesson": "予約数を仕入れ単位に換算してから、手元の在庫を差し引きます。", "place": 4,
 result:(a,b)=>[Math.abs(a-6),'朝の仕入れの過不足',Math.abs(b-Math.max(0,4-Math.max(0,a-6))),'追加発注の過不足']},
 {"id": "print1", "area": "城南区・別府", "name": "学生向け冊子の印刷", "skill": "資源管理", "gift": "さくら", "color": "#f2abc7", "intro": "冊子は8ページ。紙1枚の両面に合計2ページ印刷します。", "q": "1部に使う紙は何枚？", "a": [2, 4, 8], "news": "20部の注文です。必要な紙のうち30枚はすでにあります。", "q2": "追加で用意する紙は何枚？", "b": [30, 50, 80], "unit": "枚", "lesson": "ページ数と紙の枚数を区別し、両面印刷で資源を節約します。", "place": 5,
 result:(a,b)=>[Math.abs(a-4),'最初の計画との差',Math.abs(b-50),'変更後の計画との差']},
 {"id": "market1", "area": "早良区・西新", "name": "商店街の出店配置", "skill": "安全設計", "gift": "レモン", "color": "#eed14a", "intro": "通りの長さは30m。避難通路に6mを確保し、幅3mの屋台を一列に並べます。", "q": "最大で何店並ぶ？", "a": [6, 8, 10], "news": "避難通路をさらに6m広げます。", "q2": "変更後の最大店舗数は？", "b": [4, 6, 8], "unit": "店", "lesson": "安全に必要な幅を先に確保してから、利用できる区画を割り当てます。", "place": 6,
 result:(a,b)=>[Math.abs(a-8),'最初の計画との差',Math.abs(b-6),'変更後の計画との差']}
]
const done=new Set(),panel=$('article'), api='/api/phase02/city/fukuoka'
let current,first,selected=-1
function count(){ $('#count').textContent=done.size+' / '+jobs.length+' 達成' }
function show(html){
 panel.innerHTML='<button class="close" aria-label="閉じる" data-action="home">×</button>'+html
 panel.scrollTop=0
}
const back='<button class="back" data-action="home" data-arg="">街に戻る</button>'
function openJobs(){home();document.body.classList.add('jobs')}
function home(){
 document.body.classList.remove('jobs')
 selected=-1
 show('<strong>福岡市 ｜ 全7区</strong><h1>FukuokaCity</h1><p>今日はどこで働く？<br>仕事を選ぶと現地に移動します。</p>'+jobs.map((j,i)=>`<button data-action="visit" data-arg="${i}">${done.has(j.id)?'✓ ':'0'+(i+1)+'　'}${j.name}　›<small>${j.area||'中央区・天神'}　${j.skill}　・　特典　${j.gift}の服</small></button>`).join('')+'<small>各約1分 ｜ 何度でもやり直せます。</small>')
}
function visit(i){
 document.body.classList.add('jobs')
 selected=i;current=jobs[i];const j=current
 ready.then(()=>{if(selected===i)window.town?.visit(i,j.place)})
 show(`<strong>0${i+1}　／　${j.skill}</strong><h2>${j.name}</h2><p>${j.intro}</p><button class="primary" data-action="step" data-arg="">${done.has(j.id)?'もう一度挑戦':'仕事を始める'}</button>${done.has(j.id)?wearButton():''}${back}`)
}
function step(a){
 const j=current,second=a!==undefined;first=a
 show(`<strong>判断　${second?2:1} / 2</strong><p>${second?'最初の判断　'+a+j.unit+'<br>'+j.news:j.intro}</p><h2>${second?j.q2:j.q}</h2>`+(second?j.b:j.a).filter(n=>j.id!=='park1'||!second||n<=a).map(n=>`<button data-action="${second?'finish':'step'}" data-arg="${n}">${n}${j.unit}</button>`).join('')+back)
}
function wearButton(){return `<button data-action="wear" data-arg="">${current.gift}の服に着替える</button>`}
function finish(b){
 const j=current,r=j.result(first,b),win=r.every((n,i)=>i%2||n===0)
 let report=''
 for(let i=0;i<r.length;i+=2)report+=`<div class="row">${r[i+1]}<b>${r[i]}${j.unit}</b></div>`
 if(win){done.add(j.id);count()}
 show(`<strong>${j.name}</strong><h2>${win?'達成！':'計画を見直そう'}</h2>${report}<p>${win?j.lesson:'最初の判断は '+first+j.unit+'、次は '+b+j.unit+'。各回の必要数に合わせてみよう。'}</p>`+(win?wearButton()+`<div id="proof">${location.protocol==="file:"?"体験版では記録は保存されません。":`<button class="primary" data-action="save" data-arg="${b}">パスポートに記録する</button><small>公式パスが必要です。記録は各体験1回まで。</small>`}</div>`:'<button class="primary" data-action="step" data-arg="">最初からやり直す</button>')+back)
}
async function save(b){
 const box=$('#proof')
 box.textContent='記録しています…'
 try{
  const res=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:current.id,plan:[first,b]})})
  if([401,403].includes(res.status)){box.textContent='記録にはログインと公式パスが必要です。今回の特典はこの画面で使えます。';return}
  if(!res.ok)throw Error()
  const {proof}=await res.json()
  if(proof==='pending')box.textContent='実績は保存済み。証明の発行は保留中です。'
  else {box.textContent=proof==='recorded'?'パスポートに完走を記録しました。地球儀の「実績」で体験名を確認できます。':'処理済みです。削除した証明は再発行されません。';return}
 }catch{box.textContent='保存を確認できませんでした。'}
 box.insertAdjacentHTML('beforeend',`<button data-action="save" data-arg="${b}">記録を再試行</button>`)
}
home()
if(location.protocol==="file:")$('#status').textContent='体験版 ｜ この画面のみ'
else fetch(api,{cache:'no-store'}).then(async r=>{
 if(!r.ok)throw Error()
 const data=await r.json()
 data.done.forEach(d=>{if(jobs.some(j=>j.id===d.id))done.add(d.id)})
 count();if(selected<0&&!document.body.classList.contains('jobs'))home()
 $('#status').textContent='公式パス確認済み ｜ 達成後に記録を選べます'
}).catch(()=>$('#status').textContent='体験モード ｜ 保存には公式パスが必要です')

function wear(){const color=current.color
 ready.then(()=>window.town?.wear(color))
 if($('#proof')&&!(location.protocol==="file:")){
  const button=panel.querySelector('[data-action=wear]')
  button.textContent='着替えました';button.disabled=true
 }else home()}
document.addEventListener('click',event=>{
 const button=event.target.closest('button[data-action]')
 if(!button)return
 const actions={openJobs,visit,home,step,finish,save,wear}
 const {action,arg}=button.dataset
 if(Object.hasOwn(actions,action))actions[action](arg===''?undefined:Number(arg))
})
const ready=import('./tenjin.js').then(m=>m.start()).catch(err=>{
 console.error('3D city unavailable',err)
 document.body.classList.add('fallback')
 $('#tip').textContent='静止画表示 ｜ 仕事を選んでください'
})
