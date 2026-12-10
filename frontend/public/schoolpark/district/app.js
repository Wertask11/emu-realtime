/* SchoolParkCity 中央地区 — 描画・歩行・操作・Emu との接続。
   モデル（形・寸法）は model.js（Claude Design の 3D Master Model v1.0 が正本）。

   守っていること
   ・3D 側に独自の投稿データ・残高・報酬を持たない。知識・クエスト・ギルド・Passport・EMUER は、
     Emu の既存の画面（親の画面）をそのまま開く。表示に使うデータは、公開の読み取りだけ。
   ・読めなかったデータは「読めませんでした」と書く。数字や題名を作らない。
   ・ほかの利用者の姿・声は出さない（マルチプレイヤー・近接音声は、費用とプライバシーの承認が要るため未実装）。 */
import * as THREE from '../vendor/district-three.min.js';
import { buildModel } from './model.js';

const $ = (id) => document.getElementById(id);
const V3 = THREE.Vector3, D = Math.PI / 180;
const QS = new URLSearchParams(location.search);
const HP = new URLSearchParams(location.hash.slice(1));
const touch = matchMedia('(pointer:coarse)').matches;
if (touch) document.body.classList.add('touch');
const API = 'https://emu-realtime.onrender.com';

/* ───── 親（Emu）への橋。Emu の小部屋の中で開いたときだけ使える ───── */
const P = (() => { try { return (window.parent && window.parent !== window && window.parent.document) ? window.parent : null; } catch (e) { return null; } })();
function toast(t, ms = 3200) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), ms); }
function leave(run) {
  if (!P) { toast('Emu for SchoolPark の中で開くと、この画面へ移れます。'); return; }
  try { P.closeSpRoom && P.closeSpRoom({ room: true }); } catch (e) {}
  setTimeout(() => { try { run(P); } catch (e) { toast('画面を開けませんでした。もう一度お試しください。'); } }, 0);
}
function track(name, values) { try { P && P.EmuAnalytics && P.EmuAnalytics.track(name, values); } catch (e) {} }
const LEGACY_WING_GUILD = { LEARN: 'learn', WORK: 'work', PLAY: 'play', CONNECT: 'connect' };
function guildIdFor(wingName) {
  const legacy = LEGACY_WING_GUILD[wingName];
  try { if (P && P.SpGuildStore && P.SpGuildStore.isThree()) return P.SpGuildStore.LEGACY_TO_NEXT[legacy]; } catch (e) {}
  return legacy;
}
const EMU = {
  knowledgeLab: () => leave(p => p.openEmuKnowledgeLab()),
  knowledgeText: () => { if (!P) return toast('Emu の中で開くと、Knowledge Text を読めます。'); P.openSpRoom('/admin/room1/index.html', 'Knowledge Text'); },
  wisdom: () => leave(p => p.showEmuWisdom()),
  quests: () => leave(p => p.EmuNavigation.existing('experiments')),
  quest: (id) => leave(p => Promise.resolve(p.EmuNavigation.existing('experiments')).then(ok => {
    if (!ok) return; let app = null; try { app = p.document.getElementById('spDaoFrame').contentWindow.app; } catch (e) {}
    if (app && p.spQuestOpen) p.spQuestOpen(app, id);
  })),
  guild: (id) => leave(p => Promise.resolve(p.EmuNavigation.existing('logs')).then(ok => {
    if (!ok || !id) return; let app = null; try { app = p.document.getElementById('spDaoFrame').contentWindow.app; } catch (e) {}
    if (app && p.spGuildOpen) p.spGuildOpen(id, app);
  })),
  guildHall: () => leave(p => p.EmuNavigation.existing('logs')),
  city: () => leave(p => p.showEmuCity()),
  calendar: () => leave(p => p.spCalendarOpen()),
  passport: () => leave(p => p.openSpPassport()),
  wallet: () => leave(p => { const b = p.document.getElementById('myWalletButton'); if (b) b.click(); else p.showEmuValueProfile(); }),
  reizo: () => leave(p => { if (p.ReizoMode && p.ReizoMode.open) p.ReizoMode.open('district'); else p.spReizoOpen(); }),
  services: (biz) => { if (!P || !P.openSpServices) return toast('Emu の中で開くと、事業とサービスの画面を開けます。'); P.openSpServices('direct', biz); }
};

/* ───── 公開の読み取り（失敗したら null。作らない） ───── */
async function getJSON(url) { try { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) return null; return await r.json(); } catch (e) { return null; } }
const DATA = { fields: null, names: {}, discoveries: null, texts: null, events: null, quests: null };
async function loadData() {
  const [fc, tax, disc, texts, ev] = await Promise.all([
    getJSON('/api/knowledge-lab/field-counts'), getJSON('/api/knowledge-lab/taxonomy'),
    getJSON('/api/knowledge-lab/discoveries'), getJSON('/api/knowledge-lab/texts'),
    getJSON(API + '/api/schoolpark/quest-events/')
  ]);
  if (fc && fc.counts) DATA.fields = fc.counts;
  const walkTax = (node) => { if (!node || typeof node !== 'object') return; if (Array.isArray(node)) return node.forEach(walkTax);
    if (typeof node.id === 'string' && /^field-/.test(node.id) && (node.label || node.name || node.title)) DATA.names[node.id] = String(node.label || node.name || node.title);
    Object.values(node).forEach(v => { if (v && typeof v === 'object') walkTax(v); }); };
  walkTax(tax);
  if (disc && Array.isArray(disc.items)) DATA.discoveries = disc.items.slice(0, 40);
  if (Array.isArray(texts)) DATA.texts = texts.slice(0, 30);
  if (ev) DATA.events = ev;
  /* クエストは Emu の中で開いたときだけ（親の共有の読み口。ログインと権限は Emu のまま） */
  try { if (P && typeof P._spAllQuests === 'function') { const q = await P._spAllQuests(); if (Array.isArray(q)) DATA.quests = q; } } catch (e) {}
  return DATA;
}
const fieldName = (id) => DATA.names[id] || id.replace(/^field-/, '');

/* ───── 描画 ───── */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: QS.has('shot') });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.info.autoReset = false; // 計測：後処理を含めた1フレーム分を数える
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.3, 5000); camera.rotation.order = 'YXZ';
const controls = new THREE.OrbitControls(camera, canvas); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.97; controls.enabled = false;

/* 品質：Low / Medium / High / Auto（スマホ・タッチ端末は Low から） */
const QUALITY = {
  low: { dpr: 1, shadow: 0, bloom: false, people: false },
  medium: { dpr: 1.25, shadow: 2048, bloom: true, people: true },
  high: { dpr: 2, shadow: 4096, bloom: true, people: true }
};
let qualityPref = (() => { try { return localStorage.getItem('spc.quality') || 'auto'; } catch (e) { return 'auto'; } })();
let quality = qualityPref === 'auto' ? (touch || innerWidth < 760 ? 'low' : 'medium') : qualityPref;

await Promise.all(['700 80px "Zen Kaku Gothic New"', '500 80px "Zen Kaku Gothic New"'].map(f => document.fonts.load(f))).catch(() => {});
const t0 = performance.now();
const W = buildModel(scene, { lite: quality === 'low' });
const { WALK, COLL, WATER, pods, leaves, starCol, M, PAL, NX, FA, pol } = W;
const buildMs = Math.round(performance.now() - t0);

/* 同じ材質の動かない形を1つにまとめて、描画の呼び出し回数を減らす。
   当たり判定（歩ける床・壁・水）は元の形のまま残す（画面には出さない）。 */
const podSet = new Set(); pods.forEach(p => p.o.traverse(o => podSet.add(o)));
const people = [];
function optimize() {
  scene.updateMatrixWorld(true);
  const groups = new Map(), drop = [];
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || podSet.has(o) || !o.geometry || o.userData.keep) return;
    if (Array.isArray(o.material)) return;
    const k = o.material.uuid + (o.castShadow ? 's' : 'n');
    if (!groups.has(k)) groups.set(k, { mat: o.material, cast: o.castShadow, geos: [] });
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    groups.get(k).geos.push(g); drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  let merged = 0;
  for (const { mat, cast, geos } of groups.values()) {
    for (let i = 0; i < geos.length; i += 400) {
      const g = THREE.mergeGeometries(geos.slice(i, i + 400), false); if (!g) continue;
      const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); merged++;
    }
  }
  return { before: drop.length, after: merged };
}
const merge = optimize();
scene.traverse(o => { if (o.isInstancedMesh && o.geometry.type === 'CapsuleGeometry') people.push(o); if (o.isInstancedMesh && o.geometry.type === 'SphereGeometry' && o.count > 400 && o.geometry.parameters.radius < .2) people.push(o); });

/* 光（Design Book No.41 の値） */
const hemi = new THREE.HemisphereLight(); const amb = new THREE.AmbientLight(0xF4F0E8, .5); scene.add(hemi, amb);
const sun = new THREE.DirectionalLight(); sun.castShadow = true; const SC = sun.shadow.camera; Object.assign(SC, { left: -330, right: 330, top: 330, bottom: -330, near: 1, far: 2000 });
sun.shadow.bias = -.0003; sun.shadow.normalBias = .5; sun.target.position.set(110, 0, 130); scene.add(sun, sun.target);
const pA = new THREE.PointLight(PAL.amber, 1, 70, 0); pA.position.set(0, 11, 0); const pF = new THREE.PointLight(PAL.amber, 1, 45, 0); pF.position.set(FA.x, 7, FA.z); scene.add(pA, pF);
const composer = new THREE.EffectComposer(renderer); composer.addPass(new THREE.RenderPass(scene, camera));
/* 陰影の深み（GTAO：柱の根元・書架の奥・軒下の暗がり）。画質「中」以上だけ */
const gtao = new THREE.GTAOPass(scene, camera, 16, 9); gtao.blendIntensity = .85;
try { gtao.updateGtaoMaterial({ radius: 1.2, distanceExponent: 1.4, thickness: 1.5, scale: 1, samples: 12 }); gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); } catch (e) {}
composer.addPass(gtao);
const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(16, 9), .3, .6, .82); composer.addPass(bloom); composer.addPass(new THREE.OutputPass());
const sky = new THREE.Sky(); sky.scale.setScalar(4800); scene.add(sky);
/* three r186 の Sky は深度を書かないまま不透明の列に並ぶので、建物の後に描かれると上に重なる。いちばん先に描く */
sky.renderOrder = -1000; sky.frustumCulled = false; const sky2 = new THREE.Sky(); sky2.scale.setScalar(1000); const envScene = new THREE.Scene(); envScene.add(sky2);
const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null; const nightScene = new THREE.Scene(); nightScene.background = new THREE.Color(0x22385E); const nightEnv = pmrem.fromScene(nightScene);
const starsG = (() => { const sp = []; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 2400; i++) { const u = r() * 2 - 1, a = r() * Math.PI * 2, R = 2400, q = Math.sqrt(1 - u * u); if (u < .05) continue; sp.push(R * q * Math.cos(a), R * u, R * q * Math.sin(a)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); return g; })();
const stars = new THREE.Points(starsG, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false })); scene.add(stars);
const SKYP = { morning: [13, 95, 5, 2.2], day: [52, 40, 3, 1.1], golden: [4.5, 300, 9, 3.2] };
const MODES = {
  morning: { bg: 0xDCE6E6, fog: 0xE4E4DA, hemi: [0xF4F0E8, 0x8C7B5E, 1.05], sun: [0xFFE2BE, 2.2, [-260, 170, 140]], glow: .3, win: .1, dome: .5, bloom: .15, pt: .8, exp: 1.0 },
  day: { bg: 0xC9DFEA, fog: 0xD9E5E8, hemi: [0xF6F8F8, 0x8C7B5E, 1.15], sun: [0xFFF6E8, 2.7, [200, 330, 170]], glow: .25, win: .05, dome: .45, bloom: .1, pt: .7, exp: 1.0 },
  golden: { bg: 0xE9C29C, fog: 0xE8C39C, hemi: [0xF2CE91, 0x6E5A44, .85], sun: [0xFFB36A, 2.6, [-330, 95, 240]], glow: 1.1, win: .6, dome: .7, bloom: .38, pt: 1.4, exp: 1.05 },
  night: { bg: 0x0B1730, fog: 0x0E1C38, hemi: [0x34507E, 0x1A120C, .4], sun: [0x9DB4E0, .35, [160, 300, -120]], glow: 2.4, win: 1.15, dome: 1.35, bloom: .7, pt: 2.6, exp: 1.1 }
};
/* 時間帯の初期値は夕（参考画像と同じ金色の光）。選んだものは覚えておく */
let mode = 'golden', modePref = (() => { try { return localStorage.getItem('spc.mode') || 'golden'; } catch (e) { return 'golden'; } })();
const ENV_I = Number(QS.get('env')) || .28;
/* 時間帯の自動（日本時間）：朝 5–9時・昼 9–16時・夕 16–18時・夜 */
function autoMode() { const h = (new Date().getUTCHours() + 9) % 24; return h >= 5 && h < 9 ? 'morning' : h >= 9 && h < 16 ? 'day' : h >= 16 && h < 18 ? 'golden' : 'night'; }
function setMode(m) {
  mode = m; const c = MODES[m]; scene.fog = new THREE.Fog(c.fog, 600, 3200);
  hemi.color.set(c.hemi[0]); hemi.groundColor.set(c.hemi[1]); hemi.intensity = c.hemi[2] * .6; sun.color.set(c.sun[0]); sun.intensity = c.sun[1];
  const sp = SKYP[m];
  if (sp) { const dir = new V3().setFromSphericalCoords(1, (90 - sp[0]) * D, sp[1] * D);
    for (const s of [sky, sky2]) { const u = s.material.uniforms; u.turbidity.value = sp[2]; u.rayleigh.value = sp[3]; u.mieCoefficient.value = .005; u.mieDirectionalG.value = .82; u.sunPosition.value.copy(dir);
      /* three r186 の Sky は雲を描く（設計の r160 には無い）。環境光の空は雲なし、見える空は薄い雲だけ */
      if (u.cloudCoverage) u.cloudCoverage.value = s === sky ? .12 : 0; if (u.cloudDensity) u.cloudDensity.value = .25;
      /* 環境光を作る空は太陽の円盤を消す（r186 の説明どおり。入れたままだと環境光が白く飛ぶ） */
      if (u.showSunDisc) u.showSunDisc.value = s === sky; }
    sky.visible = true; scene.background = null; if (envRT) envRT.dispose(); envRT = pmrem.fromScene(envScene); scene.environment = envRT.texture;
    /* r186 の空は r160 より明るい。設計の描画（view-16 など）に合わせて環境光を絞る */
    scene.environmentIntensity = ENV_I * ({ morning: 1.5, day: 1, golden: 2.6 }[m] || 1); sun.position.copy(sun.target.position).addScaledVector(dir, 700);
  } else { sky.visible = false; scene.background = new THREE.Color(c.bg); scene.environment = nightEnv.texture; scene.environmentIntensity = 1; sun.position.copy(sun.target.position).add(new V3(...c.sun[2])); }
  M.glass.emissiveIntensity = c.win; M.glow.emissiveIntensity = c.glow; M.dome.emissiveIntensity = c.dome; M.beam.emissiveIntensity = c.glow * .6;
  /* r186 の Bloom は昼の明るさで全体ににじむので、朝・昼は使わない（夕・夜の灯りだけ） */
  bloom.strength = QUALITY[quality].bloom && !sp ? c.bloom : QUALITY[quality].bloom && m === 'golden' ? .18 : 0; bloom.threshold = .9; bloom.enabled = bloom.strength > 0; pA.intensity = pF.intensity = c.pt; amb.intensity = m === 'night' ? .12 : m === 'golden' ? .22 : .25;
  stars.visible = m === 'night'; renderer.toneMappingExposure = c.exp * (sp ? .6 : 1); sun.intensity = c.sun[1] * (sp ? 1.55 : 1);
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === modePref)));
  seasonLights.visible = (m === 'night' || m === 'golden') && SEASON === 'winter';
}
function setQuality(q, remember = true) {
  qualityPref = q; quality = q === 'auto' ? quality : q; const Q = QUALITY[quality];
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.dpr)); composer.setPixelRatio(renderer.getPixelRatio());
  renderer.shadowMap.enabled = !!Q.shadow; sun.castShadow = !!Q.shadow;
  if (Q.shadow) sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  people.forEach(o => (o.visible = Q.people)); gtao.enabled = quality !== 'low';
  scene.traverse(o => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });
  setMode(mode); fit();
  if (remember) try { localStorage.setItem('spc.quality', q); } catch (e) {}
  document.querySelectorAll('[data-quality]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.quality === qualityPref)));
}

/* ───── 季節（Living Garden）：月で植栽の色と冬の灯りを変える ───── */
const MONTH = new Date(Date.now() + 9 * 3600e3).getUTCMonth() + 1;
const SEASON = [12, 1, 2].includes(MONTH) ? 'winter' : [3, 4, 5].includes(MONTH) ? 'spring' : [6, 7, 8].includes(MONTH) ? 'summer' : 'autumn';
({ winter: () => { M.grass.color.set(0x9AA97E); M.green.color.set(0x6A8460); }, autumn: () => { M.grass.color.set(0xC8B887); }, spring: () => {}, summer: () => { M.grass.color.set(0x8FB06A); } })[SEASON]();
const seasonLights = (() => { const pts = []; for (let z = 100; z <= 450; z += 6) for (const x of [-12, 12, -18.5, 18.5]) for (let k = 0; k < 6; k++) pts.push(x + Math.cos(k) * 2.2, 5.2 + Math.sin(k * 2) * 1.2, z + Math.sin(k) * 2.2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: PAL.amber, size: .35 })); p.visible = false; scene.add(p); return p; })();

/* ───── 知恵の樹（Tree of Wisdom）：公開された知識の数だけ、光の葉を強く灯す ───── */
function applyTreeOfWisdom() {
  const n = DATA.fields ? Object.values(DATA.fields).reduce((a, b) => a + (Number(b) || 0), 0) : null;
  const total = leaves.geometry.attributes.position.count;
  const col = []; for (let i = 0; i < total; i++) { const lit = n != null && i < Math.min(total, n * 8); col.push(lit ? 1 : .55, lit ? .86 : .62, lit ? .57 : .5); }
  leaves.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); leaves.material.vertexColors = true; leaves.material.color.set(0xffffff); leaves.material.needsUpdate = true;
  return n;
}

/* ───── 知識の星座（Knowledge Constellation）：掛け合わせの発見と、その元の知識を星座にする ───── */
let constellation = null;
function buildConstellation() {
  if (!DATA.discoveries || !DATA.discoveries.length) return null;
  const R = 25.6, C = 5.833, pts = [], lines = [], index = new Map();
  const hash = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
  const place = (key) => { if (index.has(key)) return index.get(key); const a = hash(key + 'a') * 360, e = 30 + hash(key + 'e') * 50, r = R * Math.cos(e * D);
    const [x, z] = pol(r, a); const p = new V3(x, C + R * Math.sin(e * D), z); if (p.y < 20.5) p.y = 20.5 + hash(key) * 10; index.set(key, p); pts.push(p); return p; };
  for (const d of DATA.discoveries) { const a = place('d:' + d.id); for (const s of (d.sources || []).slice(0, 4)) { const b = place('s:' + (s.id || s.title)); lines.push(a, b); } }
  const g = new THREE.Group();
  const pg = new THREE.BufferGeometry().setFromPoints(pts); g.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xFFF3D6, size: .55, transparent: true, opacity: .95 })));
  if (lines.length) { const lg = new THREE.BufferGeometry().setFromPoints(lines); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: PAL.amber, transparent: true, opacity: .55 }))); }
  scene.add(g); return g;
}

/* ───── 多目的大階段のイベントスクリーン：公開の予定（カレンダーと同じ記録） ───── */
const stage = (() => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.75), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  const [x, z] = pol(19.2, 45); m.position.set(x, 6.2, z); m.rotation.y = -45 * D; /* 中央（大階段の側）を向く */ m.userData.keep = true; scene.add(m);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(12.6, 7.3, .3), M.cedar); frame.position.copy(m.position); frame.rotation.copy(m.rotation); frame.translateZ(-.2); frame.userData.keep = true; scene.add(frame);
  return { c, tex };
})();
function drawStage() {
  const x = stage.c.getContext('2d'), W2 = 1024, H2 = 576;
  x.fillStyle = '#142D54'; x.fillRect(0, 0, W2, H2); x.fillStyle = '#F2CE91'; x.font = '700 40px "Zen Kaku Gothic New"'; x.fillText('これからの予定', 56, 86);
  x.font = '500 22px "Zen Kaku Gothic New"'; x.fillStyle = 'rgba(244,240,232,.7)'; x.fillText('Emu for SchoolPark のカレンダーと同じ記録', 56, 124);
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), items = [];
  if (DATA.events) {
    (DATA.events.siteEvents || []).forEach(e => { const end = e.end || e.date; if (e.date && end >= today && e.kind !== 'bonus') items.push({ d: e.date < today ? today : e.date, t: String(e.title || '') }); });
    (DATA.events.quests || []).forEach(q => (q.sessions || []).forEach(s => { if (s.date && !s.canceled && s.date >= today) items.push({ d: s.date, t: String(q.title || '') + ' の会 ' + (s.start || '') }); }));
    items.sort((a, b) => a.d.localeCompare(b.d));
  }
  x.font = '500 34px "Zen Kaku Gothic New"';
  if (!DATA.events) { x.fillStyle = '#F4F0E8'; x.fillText('予定を読み込めませんでした。', 56, 230); }
  else if (!items.length) { x.fillStyle = '#F4F0E8'; x.fillText('いま公開されている予定はありません。', 56, 230); }
  items.slice(0, 5).forEach((it, i) => { x.fillStyle = '#F2CE91'; x.fillText(Number(it.d.slice(5, 7)) + '/' + Number(it.d.slice(8, 10)), 56, 210 + i * 70); x.fillStyle = '#F4F0E8'; x.fillText(it.t.slice(0, 22), 190, 210 + i * 70); });
  stage.tex.needsUpdate = true;
}

/* ───── City Portal（西の学びの通りの端）：既存の City（公式店舗・広場・屋台）へ ───── */
const PORTAL = { x: -104, z: 0 };
(() => {
  const g = new THREE.Group(); g.position.set(PORTAL.x, 0, PORTAL.z); scene.add(g);
  const ringG = new THREE.TorusGeometry(5.2, .45, 16, 96); const ring = new THREE.Mesh(ringG, M.cedar); ring.position.y = 5.6; ring.rotation.y = Math.PI / 2; g.add(ring);
  const glow = new THREE.Mesh(new THREE.TorusGeometry(4.6, .12, 8, 96), M.glow); glow.position.y = 5.6; glow.rotation.y = Math.PI / 2; g.add(glow);
  const disk = new THREE.Mesh(new THREE.CircleGeometry(4.4, 64), M.beam); disk.position.y = 5.6; disk.rotation.y = Math.PI / 2; g.add(disk);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.4, .4, 64), M.stone); base.position.y = .2; g.add(base); WALK.push(base);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshStandardMaterial({ map: W.textTex('City Portal', '公式店舗・広場・夜の屋台へ', { bg: '#142D54' }), roughness: .6 }));
  sign.position.set(0, 12.2, 0); sign.rotation.y = Math.PI / 2; g.add(sign);
  g.traverse(o => (o.userData.keep = true));
})();

/* ───── 歩くところ（設計の検証済みの歩行スポット＋Emu の行き先） ───── */
const SPOTS = [
  /* はじめの場所：Nexus の正面広場（12/10 オーナー：Gate からは遠すぎる）。中央の水路（x=0）を避けて少し西に立つ */
  { id: 'front', t: 'Nexus 正面広場（はじめの場所）', p: [-3, 0, 112], l: [0, 0] },
  { id: 'gate', t: 'City Gate（並木道の入口）', p: [0, 0, 500], l: [0, 0] },
  { id: 'nx1', t: 'Nexus 1F 中央広場・知恵の樹', p: [0, .1, 30], l: [0, 0] },
  { id: 'nx2', t: 'Nexus 2F 知識と探究の回廊', p: [-27.3, 5, -10], l: [0, 0] },
  { id: 'nx4', t: 'Nexus 4F 社会と未来の展望', p: [5.73, 15, 32.5], l: [0, 0] },
  { id: 'roof', t: '環状屋上庭園', p: [62, 15.2, 0], l: [62, -40] },
  { id: 'deck', t: '都市展望デッキ（北）', p: [0, 15.1, -71], l: [0, -200] },
  { id: 'sky', t: '星空デッキ SKY（+24m）', p: [0, 24, -11], l: [0, 0] },
  { id: 'learn', t: 'LEARN 棟（SCHOOL）', p: [-57.2, 0, -33], l: [-34, -49] },
  { id: 'folia', t: '建築A Folia 杜の中庭', p: [220, .1, 240], l: [220, 230] },
  { id: 'compass', t: 'Folia コンパス広場（水辺）', p: [220, .5, 300], l: [220, 230] },
  { id: 'portal', t: 'City Portal（商店街への入口）', p: [-92, 0, 0], l: [-104, 0] }
];

/* ───── 操作できるところ（近づくとボタンが出る） ───── */
const HOT = [];
const hot = (o) => HOT.push(Object.assign({ r: 3, dy: 3 }, o));
hot({ id: 'tree', x: 0, y: 0, z: 6.5, r: 5, t: '知恵の樹', s: () => { const n = DATA.fields ? Object.values(DATA.fields).reduce((a, b) => a + b, 0) : null; return n == null ? '知恵ライブラリを開く（知識の数は読めませんでした）' : '公開された知識 ' + n + '件 ・ 知恵ライブラリを開く'; }, act: () => EMU.wisdom() });
hot({ id: 'info', x: -6, y: 0, z: 33, t: '総合案内・City マップ', s: () => '行きたい場所を選んで移動できます', act: () => openMap() });
hot({ id: 'quests', x: 6, y: 0, z: 33, t: '今日のクエスト・クエストの光路', s: () => DATA.quests ? '受けられるクエストを選ぶと、光の道が案内します' : 'クエストボードを開く', act: () => openQuestTrail() });
{ const [x, z] = pol(30.5, 252); hot({ id: 'portal1f', x, y: 0, z, t: 'City Portal（館内）', s: () => '公式店舗・広場・夜の屋台へ', act: () => EMU.city() }); }
hot({ id: 'portal', x: PORTAL.x, y: 0, z: PORTAL.z, r: 6, t: 'City Portal', s: () => 'SchoolPark City の商店街（公式店舗・広場・屋台）へ', act: () => EMU.city() });
{ const [x, z] = pol(16, 225); hot({ id: 'stair', x, y: 2.5, z, r: 6, dy: 4, t: '多目的大階段', s: () => '座る／イベントの予定（カレンダー）', act: () => openList('大階段', [['ここに座る', () => sit(true)], ['イベントの予定（カレンダー）', () => EMU.calendar()]]) }); }
/* 2F 生きた書架：16ベイに Knowledge Lab の分野を割り当てる（件数は公開の数え） */
for (let i = 0; i < 16; i++) { const b = i * 22.5 + 11.25, [x, z] = pol(27.4, b);
  hot({ id: 'shelf' + i, x, y: 5, z, r: 2.6, dy: 2.5, t: '生きた書架', s: () => { const f = DATA.fields ? Object.keys(DATA.fields).sort()[i] : null; return f ? fieldName(f) + '（' + DATA.fields[f] + '件）・Knowledge Lab で読む' : 'Knowledge Lab の知識を読む'; }, act: () => EMU.knowledgeLab() }); }
for (const b of [60, 150, 300]) { const [x, z] = pol(34.5, b + 7.5); hot({ id: 'desk' + b, x, y: 5, z, r: 2.4, dy: 2.5, t: 'Knowledge Text の閲覧席', s: () => DATA.texts ? DATA.texts.length + '本のテキストから読む' : 'Knowledge Text を開く', act: () => EMU.knowledgeText() }); }
{ const [x, z] = pol(33, 0); hot({ id: 'guildhub', x, y: 10, z, r: 3, t: 'ギルド活動拠点（3F CREATION）', s: () => 'ギルドホールを開く', act: () => EMU.guildHall() }); }
{ const [x, z] = pol(33, 90); hot({ id: 'wil', x, y: 10, z, r: 3, t: 'WIL・職業体験の案内', s: () => 'SchoolPark の事業とサービス（SCHOOL）', act: () => EMU.services('school') }); }
{ const [x, z] = pol(33, 270); hot({ id: 'board3', x, y: 10, z, r: 3, t: 'クエストボード', s: () => 'クエストを探す', act: () => EMU.quests() }); }
{ const [x, z] = pol(33, 60); hot({ id: 'passport', x, y: 15, z, r: 3, t: 'Passport（4F HORIZON）', s: () => 'あなたの経験と信用の記録', act: () => EMU.passport() }); }
{ const [x, z] = pol(33, 120); hot({ id: 'emuer', x, y: 15, z, r: 3, t: 'EMUER', s: () => '残高と履歴は Emu の EMUER 欄で（3D 側には持たない）', act: () => EMU.wallet() }); }
{ const [x, z] = pol(33, 300); hot({ id: 'dao', x, y: 15, z, r: 3, t: 'DAO・ガバナンスの案内', s: () => 'ギルドの議題と投票', act: () => EMU.guildHall() }); }
{ const [x, z] = pol(33, 330); hot({ id: 'society', x, y: 15, z, r: 3, t: 'SOCIETY（社会と未来）', s: () => '新しい社会の仕組み：事業とサービス', act: () => EMU.services('society') }); }
for (const w of NX.wings) { const [x, z] = pol(62, w.b); hot({ id: 'wing-' + w.n, x, y: 0, z, r: 4, t: w.n + ' 棟（' + w.g + ' Guild）', s: () => w.j + ' ・ ' + w.g + ' Guild を開く', act: () => EMU.guild(guildIdFor(w.n)) }); }
for (const [b, y] of [[30, 17.5], [90, 20], [140, 18.2], [260, 21], [315, 18.6], [350, 22]]) { const [x, z] = pol(27.2, b); hot({ id: 'pod' + b, x, y: 15, z, r: 2.4, dy: 2.5, t: '浮遊読書ポッド', s: () => 'ポッドに乗って読む', act: () => enterPod(b, y) }); }
hot({ id: 'stars', x: 0, y: 24, z: -11, r: 4, t: '知識の星座', s: () => DATA.discoveries ? '掛け合わせの発見 ' + DATA.discoveries.length + '件を星座に' : '星座の元（発見）を読めませんでした', act: () => openConstellation() });
hot({ id: 'folia-tree', x: FA.x, y: 0, z: FA.z + 6, r: 6, t: 'Folia 杜の中庭', s: () => 'Knowledge Lab で知識を探す', act: () => EMU.knowledgeLab() });
{ const [x, z] = pol(25, 30); hot({ id: 'folia-shelf', x: FA.x + x, y: 0, z: FA.z + z, r: 4, t: '年輪の書院', s: () => 'Knowledge Text を読む', act: () => EMU.knowledgeText() }); }
{ const [x, z] = pol(39, 160); hot({ id: 'folia-hall', x: FA.x + x, y: 0, z: FA.z + z, r: 5, t: '頁の大屋根ホール', s: () => 'イベントの予定（カレンダー）', act: () => EMU.calendar() }); }
{ const [x, z] = pol(45, 280); hot({ id: 'folia-cafe', x: FA.x + x, y: 5.2, z: FA.z + z, r: 4, t: 'テラスカフェ', s: () => '冷蔵庫くんに聞く', act: () => EMU.reizo() }); }

/* ───── 歩行（アバター 身長1.70・目線1.60・半径0.35・段差0.60・歩行4.5/走行9.0 m/s・重力20） ───── */
const av = { p: new V3(0, 0, 500), yaw: 0, pitch: 0, vy: 0 }, keys = {}, ray = new THREE.Raycaster();
let joyV = { x: 0, y: 0 }, lookDrag = null, lift = 0, seated = false, inPod = null, lastSafe = new V3(0, 0, 500), airTime = 0, tour = false;
const DOWN = new V3(0, -1, 0), _o = new V3();
function groundAt(x, z, y) { ray.set(_o.set(x, y + 1.0, z), DOWN); ray.far = 60; const h = ray.intersectObjects(WALK.concat(WATER), false)[0]; if (!h) return null; if (WATER.includes(h.object)) return 'water'; return h.point.y; }
function blocked(from, dir, len) { for (const hy of [.55, 1.35]) { ray.set(_o.set(from.x, from.y + hy, from.z), dir); ray.far = len + .35; if (ray.intersectObjects(COLL, false).length) return true; } return false; }
function walkStep(dt) {
  if (seated || inPod) { camera.position.set(av.p.x, av.p.y + (seated ? 1.05 : 1.2), av.p.z); camera.rotation.set(av.pitch, av.yaw, 0, 'YXZ'); return; }
  const run = keys.ShiftLeft || keys.ShiftRight || Math.hypot(joyV.x, joyV.y) > .95;
  const sp = (run ? 9 : 4.5) * dt;
  const fx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joyV.x, fz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + joyV.y;
  const fw = new V3(-Math.sin(av.yaw), 0, -Math.cos(av.yaw)), rt = new V3(Math.cos(av.yaw), 0, -Math.sin(av.yaw)); const mv = fw.multiplyScalar(fz).add(rt.multiplyScalar(fx));
  if (mv.lengthSq() > 0) { mv.normalize().multiplyScalar(sp);
    for (const ax of ['x', 'z']) { const d = new V3(ax === 'x' ? mv.x : 0, 0, ax === 'z' ? mv.z : 0); const L = d.length(); if (L < 1e-5) continue;
      if (blocked(av.p, d.clone().normalize(), L)) continue; const nx = av.p.x + d.x, nz = av.p.z + d.z, g = groundAt(nx, nz, av.p.y); if (g === null || g === 'water' || g - av.p.y > .6) continue; av.p.x = nx; av.p.z = nz; } }
  const g = groundAt(av.p.x, av.p.z, av.p.y);
  if (typeof g === 'number') { if (g >= av.p.y - .8) { av.p.y = g; av.vy = 0; airTime = 0; lastSafe.copy(av.p); } else { av.vy -= 20 * dt; av.p.y = Math.max(g, av.p.y + av.vy * dt); airTime += dt; } }
  else { airTime += dt; }
  /* 落下・はまり込みの復帰：床が見つからない・落ち続けるときは、最後に立っていた場所へ */
  if (airTime > 2.5 || av.p.y < -5) { av.p.copy(lastSafe); av.vy = 0; airTime = 0; toast('安全な場所に戻りました'); }
  lift = Math.max(0, lift - dt);
  if (starCol && !lift && Math.hypot(av.p.x - starCol.x, av.p.z - starCol.z) < 1.3) { lift = 1.5;
    if (Math.abs(av.p.y - 15) < 1) { av.p.set(starCol.x * .8, 24, starCol.z * .8); toast('光の柱：星空デッキ（+24m）'); } else if (Math.abs(av.p.y - 24) < 1) { av.p.set(starCol.x * 1.35, 15, starCol.z * 1.35); toast('光の柱：4F へ'); } }
  camera.position.set(av.p.x, av.p.y + 1.6, av.p.z); camera.rotation.set(av.pitch, av.yaw, 0, 'YXZ');
}
function teleport(s) { if (inPod) exitPod(); sit(false); av.p.set(...s.p); av.vy = 0; airTime = 0; lastSafe.copy(av.p); av.yaw = Math.atan2(-(s.l[0] - s.p[0]), -(s.l[1] - s.p[2])); av.pitch = 0; setTour(false); toast(s.t); track('city_district_teleport', {}); }
function sit(on) {
  if (on && !(Math.hypot(av.p.x, av.p.z) < 23 && av.p.y > .3 && av.p.y < 5.2)) { toast('大階段の段の上で座れます'); return; }
  seated = !!on; $('sit').hidden = !seated; if (on) toast('座りました。「立つ」で戻ります');
}
let podReturn = null;
function enterPod(b, y) { const [x, z] = pol(16, b); podReturn = av.p.clone(); inPod = { b, y }; av.p.set(x, y - .9, z); av.yaw = Math.atan2(-(0 - x), -(0 - z)); av.pitch = .05; $('pod').hidden = false;
  const box = $('podList'); box.textContent = '';
  if (!DATA.texts) { box.textContent = 'Knowledge Text の一覧を読み込めませんでした。'; }
  else DATA.texts.slice(0, 8).forEach(t => { const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = String(t.title || '').slice(0, 40); bt.onclick = () => EMU.knowledgeText(); box.appendChild(bt); }); }
function exitPod() { if (!inPod) return; inPod = null; av.p.copy(podReturn || new V3(0, 15, 30)); $('pod').hidden = true; }

/* ───── 画面のパネル ───── */
function openList(title, rows, note) {
  $('listTitle').textContent = title; const ul = $('listBody'); ul.textContent = '';
  if (note) { const p = document.createElement('p'); p.className = 'note'; p.textContent = note; ul.appendChild(p); }
  rows.forEach(([label, fn, sub]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'row'; b.innerHTML = '<span></span><small></small>'; b.firstChild.textContent = label; b.lastChild.textContent = sub || ''; b.onclick = () => { closeList(); fn(); }; ul.appendChild(b); });
  $('list').hidden = false; ul.querySelector('button')?.focus();
}
function closeList() { $('list').hidden = true; }
function openMap() { openList('City マップ — 移動する', SPOTS.map(s => [s.t, () => teleport(s)]), '2D の地図から、そのまま移動できます（3D 酔い対策）。'); }
function openConstellation() {
  if (!DATA.discoveries) return openList('知識の星座', [['Knowledge Lab を開く', () => EMU.knowledgeLab()]], '発見の一覧を読み込めませんでした。');
  openList('知識の星座 — 掛け合わせの発見', DATA.discoveries.slice(0, 12).map(d => [String(d.title || '').slice(0, 48), () => EMU.knowledgeLab(), (d.sources || []).length + 'つの知識から']), '星と星を結ぶ線は、発見とその元になった知識のつながりです。');
}
/* クエストの光路：選んだクエストのギルドの棟（または 4F）まで、床に光の道を出す */
const trail = new THREE.Group(); scene.add(trail); let trailTarget = null;
const WING_OF = { learn: 'LEARN', work: 'WORK', play: 'PLAY', connect: 'CONNECT', school: 'LEARN', park: 'PLAY' };
function questTarget(q) { const w = WING_OF[String(q.guildId || '')]; if (w) { const wing = NX.wings.find(x => x.n === w); const [x, z] = pol(62, wing.b); return { x, y: 0, z, label: w + ' 棟' }; } return { x: 0, y: 15, z: -33, label: '4F HORIZON（SOCIETY）' }; }
function openQuestTrail() {
  if (!DATA.quests) return openList('クエスト', [['クエストボードを開く', () => EMU.quests()]], 'Emu の中で開くと、受けられるクエストから光の道を出せます。');
  const open = DATA.quests.filter(q => q && q.id !== 'founder-quest-000' && q.status !== 'CLOSED').slice(0, 14);
  if (!open.length) return openList('クエスト', [['クエストボードを開く', () => EMU.quests()]], 'いま受けられるクエストはありません。');
  openList('クエストの光路 — 行き先を選ぶ', open.map(q => [String(q.title || '').slice(0, 40), () => showTrail(q), questTarget(q).label]));
}
function showTrail(q) {
  trail.clear(); const tgt = questTarget(q); trailTarget = { ...tgt, q };
  const pts = [], a = av.p.clone(), b = new V3(tgt.x, tgt.y, tgt.z); const n = Math.max(8, Math.ceil(a.distanceTo(b) / 2.5));
  for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); const g = groundAt(p.x, p.z, Math.max(a.y, b.y) + 2); p.y = (typeof g === 'number' ? g : p.y) + .12; pts.push(p); }
  const geo = new THREE.BufferGeometry().setFromPoints(pts); trail.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: PAL.amber })));
  const dots = new THREE.Points(geo, new THREE.PointsMaterial({ color: PAL.amber, size: .6 })); trail.add(dots);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 14, 24, 1, true), M.beam); beacon.position.set(tgt.x, tgt.y + 7, tgt.z); trail.add(beacon);
  toast('光の道：' + tgt.label + ' へ'); track('city_district_trail', {});
}
function arriveTrail() { if (!trailTarget) return; if (Math.hypot(av.p.x - trailTarget.x, av.p.z - trailTarget.z) < 5 && Math.abs(av.p.y - trailTarget.y) < 3) { const q = trailTarget.q; trail.clear(); trailTarget = null;
  openList('到着：' + String(q.title || '').slice(0, 30), [['このクエストを開く', () => EMU.quest(q.id)]], '光は知恵の樹へ戻っていきます。'); } }

/* ───── 入力 ───── */
addEventListener('keydown', e => { if (e.target.closest && e.target.closest('input,textarea')) return; keys[e.code] = true;
  if (e.code === 'KeyE' && near) near.act(); if (e.code === 'Escape') { if (!$('list').hidden) closeList(); else if (inPod) exitPod(); else if (seated) sit(false); } if (e.code === 'KeyM') openMap(); });
addEventListener('keyup', e => (keys[e.code] = false));
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
canvas.addEventListener('pointerdown', e => { if (tour) return; lookDrag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
addEventListener('pointermove', e => { if (!lookDrag || e.pointerId !== lookDrag.id) return; av.yaw -= (e.clientX - lookDrag.x) * .004; av.pitch = Math.max(-1.2, Math.min(1.2, av.pitch - (e.clientY - lookDrag.y) * .004)); lookDrag.x = e.clientX; lookDrag.y = e.clientY; });
addEventListener('pointerup', e => { if (lookDrag && e.pointerId === lookDrag.id) lookDrag = null; });
const joy = $('joy'), knob = joy.querySelector('i'); let joyId = null;
joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); e.stopPropagation(); });
joy.addEventListener('pointermove', e => { if (e.pointerId !== joyId) return; const r = joy.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width * .42), y = (e.clientY - r.top - r.height / 2) / (r.height * .42); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joyV = { x, y: -y }; knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; });
const joyEnd = () => { joyId = null; joyV = { x: 0, y: 0 }; knob.style.transform = ''; }; joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);
let near = null;
$('act').onclick = () => near && near.act();
$('sit').onclick = () => sit(false);
$('podExit').onclick = () => exitPod();
$('listClose').onclick = () => closeList();
$('mapBtn').onclick = () => openMap();
$('backBtn').onclick = () => { if (P) EMU.city(); else location.href = '/'; };
$('unstuck').onclick = () => { const s = SPOTS.reduce((a, b) => (Math.hypot(b.p[0] - av.p.x, b.p[2] - av.p.z) < Math.hypot(a.p[0] - av.p.x, a.p[2] - av.p.z) ? b : a)); teleport(s); };
document.querySelectorAll('[data-mode]').forEach(b => (b.onclick = () => { modePref = b.dataset.mode; try { localStorage.setItem('spc.mode', modePref); } catch (e) {} setMode(modePref === 'auto' ? autoMode() : modePref); }));
document.querySelectorAll('[data-quality]').forEach(b => (b.onclick = () => setQuality(b.dataset.quality)));
$('menuBtn').onclick = () => { const m = $('menu'); m.hidden = !m.hidden; };

/* ───── 眺め（設計のビュー番号。比較用の画面撮影と、上空からの案内） ───── */
const F = (x, y, z) => [FA.x + x, y, FA.z + z];
const VIEWS = {
  '02': [[430, 390, 720], [70, 0, 140], 'day', 45], 'A0': [F(-95, 62, 150), F(8, 8, 22), 'golden', 45], '07': [F(-6, 12, 128), F(0, 9, 18), 'golden', 45],
  '08': [F(125, 13, 48), F(0, 9, 10), 'day', 45], '12': [F(5, 1.7, 14), F(-2, 13, -6), 'day', 72], 'A2': [F(17.04, 6.9, 9.06), F(17.89, 1.5, -7.23), 'day', 74],
  '15': [F(30, 16, 172), F(0, 10, 12), 'night', 45], '16': [[0, 10, 172], [0, 15, 0], 'day', 45], '17': [[172, 13, 34], [0, 14, 0], 'day', 45], '36': [[115, 22, 215], [0, 14, 0], 'night', 45],
  '22': [[-2, 1.7, 19], [0, 17, -12], 'day', 72], '23': [[13, 1.7, 15], [0, 8, 0], 'day', 66], '30': [[0, 1.7, 10], [0, 30, -2], 'day', 82], '27': [[4, 9, 12], [-14, 6, -20], 'day', 60],
  '28': [[1, 28.5, 6], [-3, 0, -14], 'day', 72], '24': [[-26.1, 6.7, -9.5], [8, 9, 6], 'day', 66], '25': [[24.1, 11.7, -13.9], [-12, 11, 10], 'day', 66], '26': [[24.1, 16.7, 13.9], [-12, 19, -8], 'golden', 66],
  '29': [[9, 1.7, -7], [-12, 3.5, 14], 'day', 66], '31': [[63, 16.7, 12], [0, 22, 0], 'golden', 66], '33': [[45.3, 1.7, -8], [33, 15, -33], 'day', 72], '34': [[-4, 25.7, 12.6], [-15.8, 20.5, 2.8], 'night', 66],
  '35': [[0, 25.7, -11.2], [0, 33, 2], 'night', 78], 'DK': [[0, 17.6, -78], [0, 8, -400], 'golden', 60], 'F1': [[0, 1.7, 506], [0, 12, 0], 'morning', 60]
};
function setTour(on) { tour = on; controls.enabled = on; document.body.classList.toggle('tour', on); }
function view(id) { const v = VIEWS[id]; if (!v) return false; setTour(true); modePref = v[2]; setMode(v[2]); camera.position.set(...v[0]); controls.target.set(...v[1]); camera.fov = v[3]; camera.updateProjectionMatrix(); controls.update(); return true; }

function fit() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; if (!w || !h) return; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w, h); gtao.setSize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); }
addEventListener('resize', fit); new ResizeObserver(fit).observe(canvas);

/* ───── 計測（?perf=1）：FPS・描画回数・三角形数 ───── */
const perf = { frames: 0, t: performance.now(), fps: 0, samples: [] };
const clock = new THREE.Clock(); let frameN = 0, autoChecked = false;
function frame() {
  const dt = Math.min(clock.getDelta(), .05), T = clock.elapsedTime; frameN++;
  for (const p of pods) p.o.position.y = p.y + Math.sin(T * .6 + p.ph) * .35;
  if (constellation) constellation.rotation.y = T * .01;
  if (tour) controls.update(); else walkStep(dt);
  if (!tour && T - (frame.nearAt || 0) > .12) { frame.nearAt = T; let best = null, bd = 1e9; for (const h of HOT) { const d = Math.hypot(av.p.x - h.x, av.p.z - h.z); if (d < h.r && Math.abs(av.p.y - h.y) < h.dy && d < bd) { bd = d; best = h; } }
    if (best !== near) { near = best; $('act').hidden = !near; if (near) { $('actT').textContent = near.t; } } if (near) $('actS').textContent = near.s(); arriveTrail(); }
  renderer.info.reset(); composer.render();
  perf.frames++; const now = performance.now(); if (now - perf.t >= 1000) { perf.fps = perf.frames * 1000 / (now - perf.t); perf.samples.push(perf.fps); if (perf.samples.length > 30) perf.samples.shift(); perf.frames = 0; perf.t = now;
    if (QS.has('perf')) $('perf').textContent = `${perf.fps.toFixed(0)} fps · draw ${renderer.info.render.calls} · tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k · ${quality}`;
    /* 自動の品質：4秒たって遅ければ1段下げる（PC 45fps・スマホ 26fps を目安） */
    if (qualityPref === 'auto' && !autoChecked && perf.samples.length >= 4) { autoChecked = true; const avg = perf.samples.slice(-3).reduce((a, b) => a + b, 0) / 3; const goal = touch ? 26 : 45;
      if (avg < goal && quality !== 'low') { quality = quality === 'high' ? 'medium' : 'low'; setQuality('auto', false); toast('動きが重いので、画質を下げました（設定で変えられます）'); } } }
  requestAnimationFrame(frame);
}

/* ───── 起動 ───── */
setQuality(qualityPref, false);
const startSpot = SPOTS.find(s => s.id === (QS.get('spot') || 'front')) || SPOTS[0];
teleport(startSpot); $('toast').hidden = true;
setMode(modePref === 'auto' ? autoMode() : modePref);
if (HP.get('v')) view(HP.get('v'));
if (HP.has('clean')) document.body.classList.add('clean');
fit(); frame();
$('loading').hidden = true;
loadData().then(() => { const n = applyTreeOfWisdom(); constellation = buildConstellation(); drawStage(); $('dataNote').textContent = n == null ? '知識の数を読み込めませんでした' : '公開された知識 ' + n + '件 ・ 発見 ' + (DATA.discoveries ? DATA.discoveries.length : '—') + '件'; });
drawStage();

window.SPCD = { debug: { scene, sky, sky2, renderer, bloom, M }, view, teleport: (id) => teleport(SPOTS.find(s => s.id === id)), setMode: (m) => { modePref = m; setMode(m); }, setQuality, sit, enterPod, exitPod,
  state: () => ({ p: av.p.toArray().map(v => +v.toFixed(2)), yaw: +av.yaw.toFixed(3), seated, inPod: !!inPod, near: near && near.id, quality, mode, fps: +perf.fps.toFixed(1) }),
  info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, buildMs, merge }),
  sim: (sec, code = 'KeyW', yaw) => { setTour(false); if (yaw !== undefined) av.yaw = yaw; keys[code] = true; for (let t = 0; t < sec; t += 1 / 30) walkStep(1 / 30); keys[code] = false; return av.p.toArray().map(v => +v.toFixed(2)); },
  look: (yaw, pitch = 0) => { av.yaw = yaw; av.pitch = pitch; },
  /* 自動テスト：目標の点へ向かって歩く（毎フレーム向きを合わせる）。着いたら止まる */
  walkTo: (pts, maxSec = 60, run = false) => { setTour(false); let t = 0; for (const [x, z] of pts) { while (t < maxSec && Math.hypot(av.p.x - x, av.p.z - z) > .6) { av.yaw = Math.atan2(-(x - av.p.x), -(z - av.p.z)); keys.KeyW = true; if (run) keys.ShiftLeft = true; walkStep(1 / 30); t += 1 / 30; } } keys.KeyW = false; keys.ShiftLeft = false; return { p: av.p.toArray().map(v => +v.toFixed(2)), t: +t.toFixed(1) }; },
  place: (x, y, z) => { setTour(false); av.p.set(x, y, z); av.vy = 0; airTime = 0; lastSafe.set(x, y, z); },
  drop: (x, y, z) => { av.p.set(x, y, z); av.vy = 0; },
  step: (sec) => { for (let t = 0; t < sec; t += 1 / 30) walkStep(1 / 30); return av.p.toArray().map(v => +v.toFixed(2)); }, data: () => DATA, hot: () => HOT.map(h => h.id), act: (id) => HOT.find(h => h.id === id)?.act() };
