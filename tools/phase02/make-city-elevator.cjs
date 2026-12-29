'use strict';
// Copies the elevator sounds, announcements and intercom talk of the existing Emu
// (frontend/public/schoolpark/south-elevator.html) word for word into web/hud/city-elevator-emu.js.
// The Emu file is only read. Run again whenever the Emu elevator changes:
//   node tools/phase02/make-city-elevator.cjs
const fs = require('node:fs'), path = require('node:path');
const SRC = path.join(__dirname, '../../frontend/public/schoolpark/south-elevator.html');
const OUT = path.join(__dirname, 'web/hud/city-elevator-emu.js');
const NAMES = ['_bestVoice', '_pickBestVoice', '_bestVoiceEN', '_pickBestVoiceEN', '_utter', '_utterEN', '_operatorUtter', '_operatorUtterEN',
  '_callerUtter', '_callerUtterEN', '_chime', 'playButtonBeep', 'playDoorSound', 'playRevealChime', 'playEarthquakeAlarm', 'playFireAlarm',
  'playRingTone', '_bgmCtx', '_startBgmLoop', 'elevSpeak', 'elevArriveAnnounce', 'FLOOR_NAMES', 'FLOOR_NAMES_EN', 'stripEmoji',
  'speakOperator', 'speakCaller', 'CALL_TOPICS', 'CALL_EMERGENCY_FLOW'];

// End of one top-level statement starting at i: skips strings, template literals, regex-free comments, and nested brackets.
function statementEnd(s, i) {
  let depth = 0, seen = false;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === '/' && s[i + 1] === '/') { i = s.indexOf('\n', i); continue; }
    if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { for (i++; s[i] !== c; i++) if (s[i] === '\\') i++; continue; }
    if ('{[('.includes(c)) { depth++; seen = true; } else if ('}])'.includes(c)) { depth--; if (depth === 0 && c === '}' && /^\s*\n/.test(s.slice(i + 1, i + 3)) && s.slice(0, i).lastIndexOf('function', i) >= 0 && !/[=]\s*$/.test(s.slice(Math.max(0, i - 2), i))) { const rest = s.slice(i + 1).match(/^\s*;?/)[0]; return i + 1 + rest.length; } }
    else if (c === ';' && depth === 0) return i + 1;
    else if (c === '\n' && depth === 0 && seen) return i;
  }
  throw Error('UNTERMINATED');
}
function take(s, name) {
  const re = new RegExp(`^(?:function ${name}\\(|(?:const|let|var) ${name}\\b)`, 'm'), m = re.exec(s);
  if (!m) throw Error('EMU_ELEVATOR_CHANGED: ' + name);
  let i = m.index;
  if (s.startsWith('function', i)) {   // body ends at the brace that closes the first one
    let depth = 0;
    for (let j = s.indexOf('{', i); j < s.length; j++) {
      const c = s[j];
      if (c === '/' && s[j + 1] === '/') { j = s.indexOf('\n', j); continue; }
      if (c === '"' || c === "'" || c === '`') { for (j++; s[j] !== c; j++) if (s[j] === '\\') j++; continue; }
      if (c === '{') depth++; else if (c === '}' && --depth === 0) return s.slice(i, j + 1);
    }
    throw Error('UNTERMINATED ' + name);
  }
  // let x = null, y = null; on one line, or const X = { ... }; / [ ... ];
  const first = s.indexOf('\n', i), line = s.slice(i, first);
  if (/;\s*(\/\/.*)?$/.test(line) && !/[{[]\s*$/.test(line.replace(/;.*$/, ''))) return line.replace(/\s*\/\/.*$/, '');
  return s.slice(i, statementEnd(s, i)).trim();
}
const html = fs.readFileSync(SRC, 'utf8');
const parts = [], done = new Set();
for (const n of NAMES) { const p = take(html, n); if (!done.has(p)) { done.add(p); parts.push(p); } }
const out = `/* 自動生成: tools/phase02/make-city-elevator.cjs。元は今の Emu の frontend/public/schoolpark/south-elevator.html（エレベーター）。
   音・読み上げ・インターホンの会話を一字一句そのまま写している。ここは直接書き換えない。 */
(function () {
'use strict';
${parts.join('\n')}
window.CityElevatorEmu = { _pickBestVoice, _pickBestVoiceEN, _chime, playButtonBeep, playDoorSound, playRevealChime, playEarthquakeAlarm, playFireAlarm, playRingTone,
  elevSpeak, elevArriveAnnounce, speakOperator, speakCaller, FLOOR_NAMES, FLOOR_NAMES_EN, CALL_TOPICS, CALL_EMERGENCY_FLOW,
  bgm: function (on) { _bgmOn = on; if (on) _startBgmLoop(); else clearTimeout(_bgmTimer); } };
if (window.speechSynthesis) { _pickBestVoice(); _pickBestVoiceEN(); window.speechSynthesis.addEventListener('voiceschanged', function () { _pickBestVoice(); _pickBestVoiceEN(); }); }
})();
`;
fs.writeFileSync(OUT, out);
const SAMPLE='/home/aa/SchoolPark3D/claude/CentralHub/web/walkthrough/hud/city-elevator-emu.js';   // the City sample copies its HUD from here, and the 3443 HUD is copied from it
if (fs.existsSync(path.dirname(SAMPLE))) fs.writeFileSync(SAMPLE, out);
console.log('CITY_ELEVATOR_OK', parts.length, 'parts', out.length, 'bytes');
