/* 自動生成: tools/phase02/make-city-elevator.cjs。元は今の Emu の frontend/public/schoolpark/south-elevator.html（エレベーター）。
   音・読み上げ・インターホンの会話を一字一句そのまま写している。ここは直接書き換えない。 */
(function () {
'use strict';
let _bestVoice = null;
function _pickBestVoice(){
  const vs = window.speechSynthesis.getVoices();
  if(!vs.length) return;
  // 優先順位：Natural/Neural系 > Google日本語 > Nanami(Win11 Neural) > Haruka(Win) > Kyoko(Mac) > O-ren(Mac) > その他ja-JP
  const checks = [
    v => v.lang.startsWith('ja') && /Natural|Neural|Online/i.test(v.name),
    v => /Google.*日本語|Google.*Japanese/i.test(v.name) && v.lang.startsWith('ja'),
    v => /Nanami/i.test(v.name)  && v.lang.startsWith('ja'),
    v => /Haruka/i.test(v.name)  && v.lang.startsWith('ja'),
    v => v.name === 'Kyoko',
    v => v.name === 'O-ren',
    v => v.lang === 'ja-JP',
    v => v.lang.startsWith('ja'),
  ];
  for(const fn of checks){ const f=vs.find(fn); if(f){ _bestVoice=f; break; } }
}
let _bestVoiceEN = null;
function _pickBestVoiceEN(){
  const vs = window.speechSynthesis.getVoices();
  if(!vs.length) return;
  // なめらかでネイティブに近い女性の声を優先的に選ぶ
  const checks = [
    v => /Aria/i.test(v.name)  && /Natural|Online/i.test(v.name),
    v => /Jenny/i.test(v.name) && /Natural|Online/i.test(v.name),
    v => /Google US English/i.test(v.name),
    v => /Samantha/i.test(v.name),
    v => /Ava|Allison|Susan/i.test(v.name),
    v => /Zira/i.test(v.name),
    v => /Female/i.test(v.name) && v.lang.startsWith('en'),
    v => v.lang === 'en-US',
    v => v.lang === 'en-GB',
    v => v.lang.startsWith('en'),
  ];
  for(const fn of checks){ const f=vs.find(fn); if(f){ _bestVoiceEN=f; break; } }
}
function _utter(text, isAnnounce=false){
  const u = new SpeechSynthesisUtterance(text);
  u.lang    = 'ja-JP';
  u.rate    = 0.98; // 自然な会話のはやさ（不自然にゆっくりにしない）
  u.pitch   = 1.0;  // 声のピッチを人工的に上げず、地声に近いトーンで機械音っぽさを減らす
  u.volume  = 1.0;
  if(_bestVoice) u.voice = _bestVoice;
  return u;
}
function _utterEN(text, isAnnounce=false){
  const u = new SpeechSynthesisUtterance(text);
  u.lang    = 'en-US';
  u.rate    = 0.93; // リスニング練習も兼ねるので、なめらかだが少しゆっくりめ
  u.pitch   = 1.0;  // 自然なトーン（不自然に高くしない）
  u.volume  = 1.0;
  if(_bestVoiceEN) u.voice = _bestVoiceEN;
  return u;
}
function _operatorUtter(text){
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ja-JP'; u.rate = 0.97; u.pitch = 0.92; u.volume = 1.0;
  if(_bestVoice) u.voice = _bestVoice;
  return u;
}
function _operatorUtterEN(text){
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = 0.92; u.pitch = 0.92; u.volume = 1.0;
  if(_bestVoiceEN) u.voice = _bestVoiceEN;
  return u;
}
function _callerUtter(text){
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ja-JP'; u.rate = 1.0; u.pitch = 1.13; u.volume = 1.0;
  if(_bestVoice) u.voice = _bestVoice;
  return u;
}
function _callerUtterEN(text){
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = 0.97; u.pitch = 1.08; u.volume = 1.0;
  if(_bestVoiceEN) u.voice = _bestVoiceEN;
  return u;
}
function _chime(onEnd){
  try{
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    // ソ→ド の2音チャイム
    const notes = [
      { hz:784,  t:0,    d:0.65 },   // G5
      { hz:1046, t:0.32, d:0.75 },   // C6
    ];
    notes.forEach(({hz,t,d})=>{
      const osc=ctx.createOscillator(), g=ctx.createGain();
      osc.connect(g); g.connect(ctx.destination);
      osc.type='sine'; osc.frequency.value=hz;
      const s=ctx.currentTime+t;
      g.gain.setValueAtTime(0,s);
      g.gain.linearRampToValueAtTime(0.20,s+0.03);
      g.gain.exponentialRampToValueAtTime(0.001,s+d);
      osc.start(s); osc.stop(s+d+0.05);
    });
    if(onEnd) setTimeout(onEnd, 1050);
  } catch(e){ if(onEnd) onEnd(); }
}
function playButtonBeep(){
  try{
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    const osc=ctx.createOscillator(), g=ctx.createGain();
    osc.connect(g); g.connect(ctx.destination);
    osc.type='square'; osc.frequency.value=1046;
    const s=ctx.currentTime;
    g.gain.setValueAtTime(0.12,s);
    g.gain.exponentialRampToValueAtTime(0.001,s+0.09);
    osc.start(s); osc.stop(s+0.1);
  }catch(e){}
}
function playDoorSound(closing){
  try{
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    const osc=ctx.createOscillator(), g=ctx.createGain();
    osc.connect(g); g.connect(ctx.destination);
    osc.type='sine';
    const s=ctx.currentTime;
    if(closing){ osc.frequency.setValueAtTime(360,s); osc.frequency.exponentialRampToValueAtTime(180,s+0.35); }
    else{ osc.frequency.setValueAtTime(180,s); osc.frequency.exponentialRampToValueAtTime(360,s+0.35); }
    g.gain.setValueAtTime(0.001,s);
    g.gain.linearRampToValueAtTime(0.09,s+0.08);
    g.gain.exponentialRampToValueAtTime(0.001,s+0.4);
    osc.start(s); osc.stop(s+0.42);
    // 到着の「コトン」というかすかなクランク音
    if(closing){
      const g2=ctx.createGain(), osc2=ctx.createOscillator();
      osc2.connect(g2); g2.connect(ctx.destination);
      osc2.type='triangle'; osc2.frequency.value=90;
      const s2=s+0.36;
      g2.gain.setValueAtTime(0.001,s2);
      g2.gain.linearRampToValueAtTime(0.15,s2+0.02);
      g2.gain.exponentialRampToValueAtTime(0.001,s2+0.18);
      osc2.start(s2); osc2.stop(s2+0.2);
    }
  }catch(e){}
}
function playRevealChime(){
  try{
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    const notes = [659.25, 783.99, 987.77, 1318.51]; // E5-G5-B5-E6 きらきらアルペジオ
    notes.forEach((hz,i)=>{
      const osc=ctx.createOscillator(), g=ctx.createGain();
      osc.connect(g); g.connect(ctx.destination);
      osc.type='triangle'; osc.frequency.value=hz;
      const s=ctx.currentTime+i*0.09;
      g.gain.setValueAtTime(0,s);
      g.gain.linearRampToValueAtTime(0.1,s+0.02);
      g.gain.exponentialRampToValueAtTime(0.001,s+0.35);
      osc.start(s); osc.stop(s+0.37);
    });
  }catch(e){}
}
function playEarthquakeAlarm(){
  try{
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    const notes=[880,660,880,660];
    notes.forEach((hz,i)=>{
      const osc=ctx.createOscillator(), g=ctx.createGain();
      osc.connect(g); g.connect(ctx.destination);
      osc.type='square'; osc.frequency.value=hz;
      const s=ctx.currentTime+i*0.28;
      g.gain.setValueAtTime(0,s);
      g.gain.linearRampToValueAtTime(0.09,s+0.03);
      g.gain.exponentialRampToValueAtTime(0.001,s+0.25);
      osc.start(s); osc.stop(s+0.27);
    });
  }catch(e){}
}
function playFireAlarm(){
  try{
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    for(let i=0;i<3;i++){
      const osc=ctx.createOscillator(), g=ctx.createGain();
      osc.connect(g); g.connect(ctx.destination);
      osc.type='sawtooth';
      const s=ctx.currentTime+i*0.42;
      osc.frequency.setValueAtTime(1200,s);
      osc.frequency.linearRampToValueAtTime(700,s+0.2);
      g.gain.setValueAtTime(0.001,s);
      g.gain.linearRampToValueAtTime(0.07,s+0.05);
      g.gain.exponentialRampToValueAtTime(0.001,s+0.38);
      osc.start(s); osc.stop(s+0.4);
    }
  }catch(e){}
}
function playRingTone(){
  try{
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    for(let i=0;i<2;i++){
      [480,620].forEach(hz=>{
        const osc=ctx.createOscillator(), g=ctx.createGain();
        osc.connect(g); g.connect(ctx.destination);
        osc.type='sine'; osc.frequency.value=hz;
        const s=ctx.currentTime+i*0.9;
        g.gain.setValueAtTime(0,s);
        g.gain.linearRampToValueAtTime(0.05,s+0.05);
        g.gain.setValueAtTime(0.05,s+0.35);
        g.gain.exponentialRampToValueAtTime(0.001,s+0.42);
        osc.start(s); osc.stop(s+0.45);
      });
    }
  }catch(e){}
}
let _bgmCtx=null, _bgmTimer=null, _bgmOn=false;
function _startBgmLoop(){
  if(!_bgmOn) return;
  try{
    if(!_bgmCtx) _bgmCtx = new (window.AudioContext||window.webkitAudioContext)();
    const notes=[523.25,659.25,783.99,659.25,523.25,392.00];
    let i=0;
    const play=()=>{
      if(!_bgmOn) return;
      const osc=_bgmCtx.createOscillator(), g=_bgmCtx.createGain();
      osc.connect(g); g.connect(_bgmCtx.destination);
      osc.type='sine'; osc.frequency.value=notes[i%notes.length];
      const s=_bgmCtx.currentTime;
      g.gain.setValueAtTime(0,s);
      g.gain.linearRampToValueAtTime(0.05,s+0.1);
      g.gain.exponentialRampToValueAtTime(0.001,s+0.7);
      osc.start(s); osc.stop(s+0.75);
      i++;
      _bgmTimer=setTimeout(play,650);
    };
    play();
  }catch(e){}
}
function elevSpeak(text, textEN){
  if(!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  setTimeout(()=>{
    const u = _utter(text, true);
    if(textEN){
      u.onend = ()=>{ setTimeout(()=>window.speechSynthesis.speak(_utterEN(textEN, true)), 250); };
    }
    window.speechSynthesis.speak(u);
  }, 120);
}
function elevArriveAnnounce(floorName, floorNameEN){
  if(!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  _chime(()=>{
    const u1 = _utter(floorName+"です。", true);
    const u2 = _utter("ドアが開きます。", true);
    const u3 = _utter("足元の床段差にご注意ください。", true);
    const u4 = floorNameEN ? _utterEN("Arriving at "+floorNameEN+". The doors are opening. Please mind the step.", true) : null;
    u1.onend = ()=>{ setTimeout(()=>window.speechSynthesis.speak(u2), 350); };
    u2.onend = ()=>{ setTimeout(()=>window.speechSynthesis.speak(u3), 300); };
    if(u4){ u3.onend = ()=>{ setTimeout(()=>window.speechSynthesis.speak(u4), 400); }; }
    setTimeout(()=>window.speechSynthesis.speak(u1), 80);
  });
}
const FLOOR_NAMES = { "RF":"屋上","5F":"ごかい","4F":"よんかい","3F":"さんがい","2F":"にかい","1F":"いっかい" };
const FLOOR_NAMES_EN = { "RF":"the Rooftop","5F":"the 5th floor","4F":"the 4th floor","3F":"the 3rd floor","2F":"the 2nd floor","1F":"the 1st floor" };
function stripEmoji(text){
  return text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2190}-\u{21FF}️]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function speakOperator(textJP, textEN){
  if(!window.speechSynthesis) return;
  const jp = stripEmoji(textJP), en = textEN ? stripEmoji(textEN) : textEN;
  if(!jp) return;
  setTimeout(()=>{
    const u = _operatorUtter(jp);
    if(en){ u.onend = ()=>{ setTimeout(()=>window.speechSynthesis.speak(_operatorUtterEN(en)), 300); }; }
    window.speechSynthesis.speak(u);
  }, 80);
}
function speakCaller(textJP, textEN){
  if(!window.speechSynthesis) return;
  const jp = stripEmoji(textJP), en = textEN ? stripEmoji(textEN) : textEN;
  if(!jp) return;
  setTimeout(()=>{
    const u = _callerUtter(jp);
    if(en){ u.onend = ()=>{ setTimeout(()=>window.speechSynthesis.speak(_callerUtterEN(en)), 300); }; }
    window.speechSynthesis.speak(u);
  }, 60);
}
const CALL_TOPICS = [
  { label:"とじこめられちゃった…", labelEN:"I'm trapped...",
    op:"だいじょうぶですよ。今、係員が向かっています。ケガはしていませんか？",
    opEN:"It's okay. Staff are on their way to you now. Are you hurt?",
    reactions:[
      { label:"😊 ケガはありません", labelEN:"😊 I'm not hurt",
        op:"よかったです！もうすぐ着きますので、ドアの近くに座って待っていてくださいね。",
        opEN:"That's a relief! They'll be there soon, so please sit near the door and wait." },
      { label:"😢 ちょっとこわい", labelEN:"😢 I'm a little scared",
        op:"だいじょうぶ、ひとりじゃないですよ。わたしたちがちゃんと見ていますからね。深呼吸してみましょう、すぅー、はぁー。",
        opEN:"It's okay, you're not alone. We're watching over you carefully. Let's take a deep breath together, in... and out." },
    ]
  },
  { label:"ボタンをまちがえておしちゃった", labelEN:"I pressed the wrong button",
    op:"そうでしたか、大丈夫ですよ！だれでもまちがえることはあります。",
    opEN:"I see, that's totally fine! Everyone makes mistakes sometimes.",
    reactions:[
      { label:"😊 ありがとう！", labelEN:"😊 Thank you!",
        op:"どういたしまして！気をつけて使ってくださいね。",
        opEN:"You're welcome! Just be a little careful next time." },
      { label:"😅 ごめんなさい", labelEN:"😅 I'm sorry",
        op:"あやまらなくて大丈夫ですよ。次から気をつけてくれたらうれしいです！",
        opEN:"No need to apologize. I'd just be happy if you're a bit more careful next time!" },
    ]
  },
  { label:"ちょっとこわい…", labelEN:"I'm a little scared...",
    op:"こわかったですね。エレベーターはとても安全に作られていますよ。",
    opEN:"That must have been scary. Elevators are built to be very safe, you know.",
    reactions:[
      { label:"😊 すこし安心した", labelEN:"😊 I feel a bit better",
        op:"よかったです！もうすぐ到着しますからね。",
        opEN:"I'm glad to hear that! You'll arrive very soon." },
      { label:"😢 まだこわい", labelEN:"😢 I'm still scared",
        op:"手すりをぎゅっと持ってみてください。わたしたちがずっと見ていますから、安心してくださいね。",
        opEN:"Try holding the handrail tightly. We're watching over you the whole time, so please don't worry." },
    ]
  },
  { label:"エレベーターがゆれた気がする", labelEN:"I think the elevator shook",
    op:"教えてくれてありがとうございます。念のため、点検を行いますね。",
    opEN:"Thank you for letting us know. We'll run a check just to be safe.",
    reactions:[
      { label:"😊 わかりました", labelEN:"😊 Okay, understood",
        op:"ありがとうございます。何かあれば、またこのボタンを押してくださいね。",
        opEN:"Thank you. If anything else happens, please press this button again." },
      { label:"😟 すこし心配です", labelEN:"😟 I'm a little worried",
        op:"心配になりますよね。エレベーターには何重もの安全装置がついていますので、安心してくださいね。",
        opEN:"It's natural to feel worried. This elevator has many layers of safety devices, so please rest assured." },
    ]
  },
  { label:"ひとりで乗るのがはじめて", labelEN:"It's my first time riding alone",
    op:"がんばりましたね！エレベーターはとても安全な乗り物ですよ。",
    opEN:"Well done, that's brave! Elevators are a very safe way to travel.",
    reactions:[
      { label:"😊 がんばる！", labelEN:"😊 I'll do my best!",
        op:"その調子です！何かあれば、いつでもこのボタンを押してくださいね。",
        opEN:"That's the spirit! If you ever need help, just press this button anytime." },
      { label:"😳 ちょっと緊張する", labelEN:"😳 I'm a little nervous",
        op:"緊張しますよね、はじめてですもんね。わたしたちがちゃんと見守っていますよ。",
        opEN:"It's natural to feel nervous, since it's your first time. We're watching over you closely." },
    ]
  },
  { label:"だいじょうぶです、テストでおしてみました", labelEN:"I'm okay, I was just testing the button",
    op:"教えてくれてありがとう！押してみたくなる気持ち、わかりますよ。",
    opEN:"Thanks for telling me! I understand the urge to try pressing it.",
    reactions:[
      { label:"😊 えへへ", labelEN:"😊 Hehe",
        op:"ふふ、正直に教えてくれてうれしいです。何かあったら、いつでも押してくださいね。",
        opEN:"Ha ha, I'm glad you were honest with me. Feel free to press it anytime you really need help." },
      { label:"🙏 次から気をつける", labelEN:"🙏 I'll be careful next time",
        op:"ありがとう！本当に困ったときのために、大切に使ってくださいね。",
        opEN:"Thank you! Please save it for when you really need it." },
    ]
  },
];
const CALL_EMERGENCY_FLOW = {
  followUp:"けがはしていませんか？", followUpEN:"Are you hurt?",
  firstReactions:[
    { label:"けがはありません", labelEN:"I'm not hurt",
      op:"よかったです。係員がもうすぐ到着しますので、ドアの近くで安全に待っていてくださいね。",
      opEN:"That's a relief. Staff will arrive shortly, so please wait safely near the door.",
      secondReactions:[
        { label:"はやくきてほしいです", labelEN:"I want them to hurry",
          op:"もうすぐです。あと少しだけ、落ち着いて待っていてくださいね。深呼吸してみましょう、すぅー、はぁー。",
          opEN:"They're almost there. Just a little longer, please stay calm and wait. Let's take a deep breath together, in... and out." },
        { label:"わかりました、まちます", labelEN:"Okay, I'll wait",
          op:"えらいですね。もうすぐ係員が到着しますので、安心して待っていてください。",
          opEN:"Well done. Staff will arrive very soon, so please wait with peace of mind." },
      ]
    },
    { label:"すこしこわいです", labelEN:"I'm a little scared",
      op:"だいじょうぶですよ。ひとりじゃありません。わたしたちがちゃんと見ていますからね。",
      opEN:"It's okay. You're not alone. We're watching over you carefully.",
      secondReactions:[
        { label:"はやくきてほしいです", labelEN:"I want them to hurry",
          op:"もうすぐ到着しますよ。すこしだけ、いっしょに深呼吸しましょうね、すぅー、はぁー。",
          opEN:"They'll be there very soon. Let's take a deep breath together for a moment, in... and out." },
        { label:"わかりました、まちます", labelEN:"Okay, I'll wait",
          op:"えらいですね、その調子です。もうすこしだけ待っていてくださいね。",
          opEN:"Well done, that's the spirit. Please wait just a little longer." },
      ]
    },
    { label:"けがをしました", labelEN:"I got hurt",
      op:"教えてくれてありがとう。むりに動かないで、そのままの姿勢でじっとしていてくださいね。すぐに対応できる係員を向かわせます。",
      opEN:"Thank you for telling me. Please don't force yourself to move, just stay still in the same position. I'm sending staff who can help you right away.",
      secondReactions:[
        { label:"いたいです…", labelEN:"It hurts...",
          op:"つらいですね、よくがまんしていますね。もう少しで係員が到着します。動かずに待っていてくださいね。",
          opEN:"That must be painful, you're being very brave. Staff will arrive very soon. Please stay still and wait." },
        { label:"だいじょうぶ、がまんできます", labelEN:"I'm okay, I can manage",
          op:"えらいですね。無理はしないでくださいね。係員がすぐに向かっていますから、もう少しだけ待っていてください。",
          opEN:"You're very brave. But please don't push yourself. Staff are on their way right now, so just wait a little longer." },
      ]
    },
  ],
};
window.CityElevatorEmu = { _pickBestVoice, _pickBestVoiceEN, _chime, playButtonBeep, playDoorSound, playRevealChime, playEarthquakeAlarm, playFireAlarm, playRingTone,
  elevSpeak, elevArriveAnnounce, speakOperator, speakCaller, FLOOR_NAMES, FLOOR_NAMES_EN, CALL_TOPICS, CALL_EMERGENCY_FLOW,
  bgm: function (on) { _bgmOn = on; if (on) _startBgmLoop(); else clearTimeout(_bgmTimer); } };
if (window.speechSynthesis) { _pickBestVoice(); _pickBestVoiceEN(); window.speechSynthesis.addEventListener('voiceschanged', function () { _pickBestVoice(); _pickBestVoiceEN(); }); }
})();
