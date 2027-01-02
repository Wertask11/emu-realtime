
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
 lesson:'混む入口に合わせてスタッフを移すと、人数を増やさずに待ち時間を減らせます。'}
]
const done=new Set(),panel=$('article'), api='/api/phase02/city/fukuoka'
let current,first,selected=-1
function count(){ $('#count').textContent=done.size+' / 2 達成' }
function show(html){
 panel.innerHTML='<button class="close" aria-label="閉じる" data-action="home">×</button>'+html
 panel.scrollTop=0
}
const back='<button class="back" data-action="home" data-arg="">街に戻る</button>'
function openJobs(){home();document.body.classList.add('jobs')}
function home(){
 document.body.classList.remove('jobs')
 selected=-1
 show('<strong>福岡 ｜ 天神エリア　01</strong><h1>FukuokaCity</h1><p>今日はどこで働く？<br>仕事を選ぶと天神に移動します。</p>'+jobs.map((j,i)=>`<button data-action="visit" data-arg="${i}">${done.has(j.id)?'✓ ':'0'+(i+1)+'　'}${j.name}　›<small>${j.skill}　・　特典　${j.gift}の服</small></button>`).join('')+'<small>各約1分 ｜ 何度でもやり直せます。</small>')
}
function visit(i){
 document.body.classList.add('jobs')
 selected=i;current=jobs[i];const j=current
 window.town?.visit(i)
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

function wear(){window.town?.wear(current.color);home()}
document.addEventListener('click',event=>{
 const button=event.target.closest('button[data-action]')
 if(!button)return
 const actions={openJobs,visit,home,step,finish,save,wear}
 const {action,arg}=button.dataset
 if(Object.hasOwn(actions,action))actions[action](arg===''?undefined:Number(arg))
})
import('./tenjin.js').then(m=>m.start()).catch(err=>{
 console.error('3D city unavailable',err)
 document.body.classList.add('fallback')
 $('#tip').textContent='静止画表示 ｜ 仕事を選んでください'
})
