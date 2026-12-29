'use strict';
/* 本番の Emu に足す 2 枚（frontend/public/city-open.js・city-knowledge.js）を、確認用と同じ元（open.client.js・knowledge.client.js）から作る。
   City（/city）の中の枠で開いたときだけ動く。ふつうに Emu を開いた人（ロゴ画面・時間帯の背景・ログイン）には、最初の 1 行で終わって何もしない。
   先頭に、新しい入口から開いた人を確かめる guard.client.js を付ける（しるしの Cookie が無ければ、これも最初の 1 行で終わる）。
   node tools/phase02/emu-test/build-live.cjs        … 作る
   node tools/phase02/emu-test/build-live.cjs check  … 元と合っているかだけ見る */
const fs=require('node:fs'),path=require('node:path'),PUBLIC=path.resolve(__dirname,'../../../frontend/public');
const cut=(s,from,to,put='')=>{const i=s.indexOf(from);if(i<0||s.indexOf(from,i+1)>=0)throw Error('SOURCE_CHANGED '+from.slice(0,40));const j=s.indexOf(to,i);if(j<0)throw Error('SOURCE_CHANGED '+to);return s.slice(0,i)+put+s.slice(j+to.length);};
const inCity="  try { if (window === parent || !/^\\/city$/.test(%P%.location.pathname)) return; } catch (e) { return; }\n";
function make(){
  const head='/* tools/phase02/emu-test/build-live.cjs が作るファイル。直すときは元（open.client.js・knowledge.client.js）を直す */\n';
  let guard=fs.readFileSync(path.join(__dirname,'guard.client.js'),'utf8'),o=fs.readFileSync(path.join(__dirname,'open.client.js'),'utf8'),k=fs.readFileSync(path.join(__dirname,'knowledge.client.js'),'utf8');
  o=cut(o,"  'use strict';\n",'\n',"  'use strict';\n"+inCity.replace('%P%','parent').replace('^\\/city$','^\\/(city|entry\\/)$')+"  var entry = parent.location.pathname === '/entry/';   // 入口の上では、パスポート（証明）と探究・活動の記録の窓だけを出す\n"+"  if (!sessionStorage.getItem('cityOpen') && !window.name.startsWith('city-emu')) return;\n");
  o=cut(o,"var CITY = '__CITY_ORIGIN__', html = document.documentElement;",'\n',"var CITY = location.origin, html = document.documentElement;\n");
  o=cut(o,'  /* 試験用の画面から、本物のウォレット','set: function () { } }); } catch (e) { }\n');
  o=cut(o,'      /* 冷蔵庫くんに整えてもらう（AI）は、確認用の環境では',"{ 'content-type': 'application/json' } }));\n");
  o=cut(o,'  var PANEL = {','};\n','  var PANEL = { calendar: 1, mission: 1, reward: 1, passport: 1, post: 1, effort: 1 };\n  if (entry) { want = want === \'effort\' ? want : \'passport\'; OPEN = { passport: OPEN.passport, effort: OPEN.effort }; }\n');
  k=cut(k,"  'use strict';\n",'\n',"  'use strict';\n"+inCity.replace('%P%','parent.parent').replace('window === parent','parent === parent.parent'));
  k=cut(k,"    if (m.type === 'emu-knowledge-proofread-result' && !m.ok)",'}, 0);\n');
  k=cut(k,'\n   - 冷蔵庫くんに整えてもらう（AI）は確認用','出す');
  for(const s of [o,k])if(/__CITY|確認用の環境|試験用の画面/.test(s))throw Error('TEST_WORDS_LEFT');
  return {'city-open.js':head+guard+o,'city-knowledge.js':head+k};
}
if(require.main===module){const files=make(),check=process.argv[2]==='check';for(const [f,s] of Object.entries(files)){const p=path.join(PUBLIC,f);if(check){if(fs.readFileSync(p,'utf8')!==s)throw Error('OUT_OF_DATE '+f);}else fs.writeFileSync(p,s);}console.log('CITY_OPEN_OK');}
module.exports={make};
