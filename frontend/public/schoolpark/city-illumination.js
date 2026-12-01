/* City の three.js は軽くした版で、ConeGeometry・OctahedronGeometry が入っていない（円すいは CylinderGeometry の上の半径0、星は SphereGeometry の4×2）。
   SchoolPark City「12月のイルミネーション」（12/1 オーナー：Claude Design の指定書どおりに）。
   12/1〜12/25 … クリスマス（街灯のガーランド・軒先とドア枠の電球・リース・広場の木・冷蔵庫くんのサンタ帽）
   12/26〜12/31 … 年越し（白ちょうちん・灯籠・門松・しめ縄・しめ飾り・冷蔵庫くんの鉢巻）
   既存の催し（12/22 冬至・12/24/25 雪とツリー・12/31 願いと鐘と花火）には触れない。重ねるだけ。

   今の City との違い（指定書は「街灯」「広場の木」「夕方」がある前提）：
   - 街灯は今の街に無いので、お店の前の通り（z=8.4）に細い街灯を立てて、その間にガーランドを渡す。
     夜祭りの提灯のひもから40cm以上離れる高さ・場所。入口・ベンチ・12/24〜25 のツリーとはぶつからない。
   - 広場の真ん中は時間帯で置物が替わる（噴水・クリスタル・やぐら）ので、広場の左手前（-9.5, 10.5）にもみの木を1本立てる
     （はじめ 5.6, 11.2 に立てたら、City に入った最初の立ち位置の目の前をふさいだ）。
   - 時間帯は朝・昼・夜だけ（夕方が無い）。夜に開いたら、広場から順に灯る（1mにつき0.08秒・最大6秒、1球1.5秒）。
     朝・昼は消灯（形だけ）。
   光源（PointLight）は足さない。電球は InstancedMesh 1つ（MeshBasicMaterial）、にじみはカメラを向く板（加算合成）。
   飾りはどれもタップの当たり判定に入らない（商品・床のタップを邪魔しない）。ぶつかるのは街灯の柱と木の幹だけ。 */
import { PLAZA } from './city-atmosphere.js';

const C = {
  warm: '#FFE7B8', gold: '#F2B84B', shu: '#D9542B', green: '#2F5D46', navy: '#23315A',
  off: '#F4EEE1', wara: '#D8B878', take: '#8DB07A', kami: '#FFF6E6'
};
export const ILLUMINATION_COLORS = C;

/* その日の飾り。日本時間の 12/1〜25 はクリスマス、12/26〜31 は年越し。ほかの日は無し */
export function illuminationPhase(day) {
  const md = String(day || '').slice(5);
  if (!/^12-\d{2}$/.test(md)) return '';
  return md <= '12-25' ? 'xmas' : 'newyear';
}

export function createIllumination(T, kit) {
  const { scene, camera, disposables, obstacle, mode = 'day', day = '', sideX = 0, arcade = null, avatarBody = null, weather = () => 'clear' } = kit;
  const phase = illuminationPhase(day);
  if (!phase) return { phase: '', count: 0, update() {} };
  const night = mode === 'night';
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const light = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;   // 重い端末（スマホ）はにじみを1球おきに
  const root = new T.Group(); root.name = 'illumination'; scene.add(root);
  const keep = x => { disposables.add(x); return x; };
  const noRay = o => { o.raycast = () => {}; o.castShadow = false; o.receiveShadow = false; return o; };
  const std = (color, more = {}) => keep(new T.MeshStandardMaterial({ color, roughness: .8, ...more }));
  const basic = (color, more = {}) => keep(new T.MeshBasicMaterial({ color, ...more }));
  function add(geometry, material, x, y, z, parent = root) { keep(geometry); const o = noRay(new T.Mesh(geometry, material)); o.position.set(x, y, z); o.renderOrder = 2; parent.add(o); return o; }
  const dummy = new T.Object3D(), tint = new T.Color();

  /* ── 電球を集める（あとで1つの InstancedMesh にする） ── */
  const bulbs = [];   // { x, y, z, color, power, twinkle, period, offset, delay }
  const glows = [];   // またたかない光（年越しのちょうちん・灯籠）
  const ropes = new Map();   // ひも（色と太さごと）。下の xmas()/newyear() より前に用意する
  let seed = 20261201;
  const rnd = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  function bulb(x, y, z, color, power = 1, twinkle = true) {
    const dist = Math.hypot(x - PLAZA.x, z - PLAZA.z);
    bulbs.push({ x, y, z, color, power, twinkle, period: 3.4 + rnd() * 1.2, offset: rnd() * Math.PI * 2, delay: Math.min(6, dist * .08) });
  }

  /* ── 街灯（今の街に無いので立てる）。柱は深い色、灯具は夜だけ暖かく光る ── */
  const LAMP_H = 4.2, HEAD_Y = 4.0, HANG_Y = HEAD_Y - .3, LAMP_Z = 8.4;
  const lampXs = [-8.6, -3.6, 2.4, 7.9].concat(sideX ? [sideX - 2.5, sideX + 2.5] : []);
  const lamps = lampXs.map(x => [x, LAMP_Z]);
  const postMat = std('#2b3a33'), headMat = night ? basic('#ffe2a8', { toneMapped: false }) : std('#efe6d2');
  for (const [x, z] of lamps) {
    add(new T.CylinderGeometry(.05, .07, LAMP_H, 8), postMat, x, LAMP_H / 2, z);
    add(new T.CylinderGeometry(.05, .12, .26, 8), postMat, x, HEAD_Y + .2, z);
    add(new T.SphereGeometry(.11, 10, 8), headMat, x, HEAD_Y, z);
    obstacle?.(x, z, .22, .22);
  }
  /* 雪の夜は、街灯の下の雪面に金の円（不透明度0.14） */
  const snowRings = [];
  for (const [x, z] of lamps) {
    const ring = add(new T.CircleGeometry(1.25, 28), basic(C.gold, { transparent: true, opacity: .14, depthWrite: false, blending: 2, toneMapped: false }), x, .02, z);
    ring.rotation.x = -Math.PI / 2; ring.visible = false; snowRings.push(ring);
  }

  if (phase === 'xmas') xmas(); else newyear();
  buildRopes();

  function sag(a, b, n, depth) {
    const out = [];
    for (let i = 0; i <= n; i++) { const t = i / n; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * depth, a[2] + (b[2] - a[2]) * t]); }
    return out;
  }
  /* ひもは細かい区切りに分けて、色と太さごとに1回で描く（区切りごとに描くと、描く回数が数百に増えた） */
  function rope(points, color, thick = .01) {
    const key = color + '|' + thick;
    if (!ropes.has(key)) ropes.set(key, { color, thick, segs: [] });
    for (let i = 0; i < points.length - 1; i++) ropes.get(key).segs.push([points[i], points[i + 1]]);
  }
  function buildRopes() {
    for (const { color, thick, segs } of ropes.values()) {
      const im = noRay(new T.InstancedMesh(keep(new T.BoxGeometry(thick, thick, 1)), basic(color), segs.length));
      im.frustumCulled = false; im.renderOrder = 2; root.add(im);
      segs.forEach(([p, q], i) => {
        dummy.position.set((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); dummy.scale.set(1, 1, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
        dummy.lookAt(q[0], q[1], q[2]); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
      });
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
    }
  }

  function xmas() {
    /* 街灯ガーランド：灯具の下30cm、たるみ＝支間の8%、50cm間隔・1支間最大12球。暖白・暖白・金のくりかえし。ひもは深い緑 */
    for (let i = 0; i < lamps.length - 1; i++) {
      const [ax, az] = lamps[i], [bx, bz] = lamps[i + 1], span = Math.hypot(bx - ax, bz - az);
      if (span > 6.6) continue;
      const pts = sag([ax, HANG_Y, az], [bx, HANG_Y, bz], 24, span * .08);
      rope(pts, C.green);
      const n = Math.min(12, Math.max(2, Math.round(span / .5) - 1));
      for (let k = 1; k <= n; k++) {
        const t = k / (n + 1), y = HANG_Y - Math.sin(Math.PI * t) * span * .08;
        bulb(ax + (bx - ax) * t, y - .05, az + (bz - az) * t, (k % 3 === 0) ? C.gold : C.warm);
      }
    }
    /* お店：軒先の下端から少し下に一列（暖白と金を交互）、ドア枠のコの字（暖白）、リース */
    for (const ox of [0].concat(sideX ? [sideX] : [])) {
      for (let k = 0, x = -5.0; x <= 5.0001; x += .6, k++) bulb(ox + x, 3.04, 4.36, k % 2 ? C.gold : C.warm);
      for (let y = .95; y <= 2.86; y += .3) { bulb(ox - 1.42, y, 4.3, C.warm); bulb(ox + 1.42, y, 4.3, C.warm); }
      for (let x = -1.2; x <= 1.2001; x += .3) bulb(ox + x, 2.92, 4.3, C.warm);
      wreath(ox - 3.1, 2.2, 4.18);
    }
    if (arcade) {
      /* あそび場：前（+x）の軒に一列 */
      for (let k = 0, z = arcade.z - 2.6; z <= arcade.z + 2.6001; z += .6, k++) bulb(arcade.x + 2.22, 3.38, z, k % 2 ? C.gold : C.warm);
    }
    plazaTree(true);
    santaHat();
  }

  function wreath(x, y, z) {
    const ring = add(new T.TorusGeometry(.2, .055, 8, 24), std(C.green), x, y, z);
    ring.scale.set(1, 1, .6);
    add(new T.BoxGeometry(.16, .1, .03), std(C.shu), x, y - .2, z + .04);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; bulb(x + Math.cos(a) * .2, y + Math.sin(a) * .2, z + .05, C.gold); }
  }

  /* 広場の木：幹の外にらせん3.5周（暖白2：金1）、金の星（1.5倍）、朱と紺のオーナメント8個（光らない） */
  function plazaTree(withLights) {
    /* 最初の立ち位置（7, 11）・広場・願いの泉・屋台の眺めをふさがない所。提灯のひもから水平に2m以上 */
    const tx = -9.5, tz = 10.5, H = 3.9;
    add(new T.CylinderGeometry(.13, .17, .7, 8), std('#6b4a2e'), tx, .35, tz);
    const leaf = std('#2f5d46', { roughness: .9 });
    [[1.25, 1.3, 1.25], [1.0, 1.15, 2.05], [.72, 1.0, 2.8], [.42, .85, 3.45]].forEach(([r, h, y]) => add(new T.CylinderGeometry(0, r, h, 10), leaf, tx, y, tz));
    obstacle?.(tx, tz, 1.2, 1.2);
    if (!withLights) return;
    const bottom = 1.2, top = H - .3, turns = 3.5, count = 60;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1), y = bottom + (top - bottom) * t, r = 1.28 * (1 - (y - .6) / (H - .5)) + .05;
      const a = t * turns * Math.PI * 2;
      bulb(tx + Math.cos(a) * r, y, tz + Math.sin(a) * r, i % 3 === 2 ? C.gold : C.warm);
    }
    const star = add(new T.SphereGeometry(.16, 4, 2), basic(night ? C.gold : '#d9b25a', { toneMapped: false }), tx, H + .05, tz);
    star.scale.set(1, 1.25, .5);
    bulb(tx, H + .05, tz, C.gold, 1.5, true);
    for (let i = 0; i < 8; i++) {
      const y = 1.3 + (i % 4) * .55, r = 1.1 * (1 - (y - .6) / (H - .5)) + .02, a = i * 2.4;
      add(new T.SphereGeometry(.07, 10, 8), std(i % 2 ? C.navy : C.shu, { roughness: .4, metalness: .2 }), tx + Math.cos(a) * r, y, tz + Math.sin(a) * r);
    }
  }

  /* 冷蔵庫くん：サンタ帽を右へ12°（朱・縁とぽんぽんは #FFF6E6・光らない） */
  function santaHat() {
    if (!avatarBody) return;
    const hat = new T.Group(); hat.position.set(.02, 1.31, 0); hat.rotation.z = -12 * Math.PI / 180; avatarBody.add(hat);
    add(new T.CylinderGeometry(.33, .33, .08, 20), std(C.kami), 0, 0, 0, hat);
    const cone = add(new T.CylinderGeometry(0, .3, .5, 20), std(C.shu), 0, .29, 0, hat); cone.rotation.z = -.15;
    add(new T.SphereGeometry(.075, 12, 10), std(C.kami), .07, .55, 0, hat);
  }
  /* 年越し：鉢巻（白地・朱の結び目を右） */
  function hachimaki() {
    if (!avatarBody) return;
    add(new T.BoxGeometry(.67, .07, .55), std(C.kami), 0, 1.2, 0, avatarBody);
    add(new T.BoxGeometry(.06, .1, .1), std(C.shu), .35, 1.2, 0, avatarBody);
    for (const tilt of [.5, -.2]) { const tail = add(new T.BoxGeometry(.03, .16, .05), std(C.shu), .37, 1.13, .03, avatarBody); tail.rotation.z = tilt; }
  }

  /* 年越し：白ちょうちん（街灯の下30cm・暖白で光る・上下の枠は紺）、灯籠12基、門松、しめ縄、しめ飾り、鉢巻 */
  function newyear() {
    const paper = night ? basic(C.warm, { toneMapped: false }) : std(C.kami);
    for (const [x, z] of lamps) {
      const cy = HANG_Y - .2;
      const body = add(new T.SphereGeometry(.14, 14, 10), paper, x, cy, z); body.scale.set(1, 1.43, 1);
      for (const dy of [-.2, .2]) add(new T.CylinderGeometry(.09, .09, .04, 14), std(C.navy), x, cy + dy, z);
      add(new T.CylinderGeometry(.006, .006, .12, 4), std('#333333'), x, HANG_Y + .02, z);
      glows.push({ x, y: cy, z, size: .28 * 3.3 });
    }
    /* 灯籠：広場のふちに4m間隔（半径7.6の輪）。道の外側、鐘（広場の真ん中）へ向く */
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, x = PLAZA.x + Math.cos(a) * 7.6, z = PLAZA.z + Math.sin(a) * 7.6;
      if (z < 9.2 && Math.abs(x - PLAZA.x) < 4) continue;   // 通りから広場へ入る道はあける
      const g = new T.Group(); g.position.set(x, 0, z); g.lookAt(PLAZA.x, 0, PLAZA.z); root.add(g);
      add(new T.BoxGeometry(.22, .2, .22), std('#8f8a7c'), 0, .1, 0, g);
      add(new T.BoxGeometry(.24, .2, .24), night ? basic(C.warm, { toneMapped: false }) : std(C.kami), 0, .32, 0, g);
      add(new T.CylinderGeometry(0, .24, .14, 4), std('#5c4938'), 0, .49, 0, g).rotation.y = Math.PI / 4;
      glows.push({ x, y: .32, z, size: .9 });
    }
    /* 門松：お店の入口の両わき（入口の端から40cm以上外）と、広場の入口 */
    const matsu = [];
    for (const ox of [0].concat(sideX ? [sideX] : [])) matsu.push([ox - 1.75, 4.75], [ox + 1.75, 4.75]);
    if (arcade) matsu.push([arcade.x + 2.5, arcade.z - 3.2], [arcade.x + 2.5, arcade.z + 3.2]);
    matsu.push([PLAZA.x - 3.6, 9.4], [PLAZA.x + 3.6, 9.4]);
    for (const [x, z] of matsu) kadomatsu(x, z);
    /* しめ縄（軒先の下に2つの弧・紙垂4枚）としめ飾り（リースの場所） */
    for (const ox of [0].concat(sideX ? [sideX] : [])) {
      rope(sag([ox - 4.8, 3.04, 4.36], [ox, 3.04, 4.36], 16, .22), C.wara, .05);
      rope(sag([ox, 3.04, 4.36], [ox + 4.8, 3.04, 4.36], 16, .22), C.wara, .05);
      for (const sx of [-3.6, -1.2, 1.2, 3.6]) {
        const shide = add(new T.PlaneGeometry(.1, .26), basic(C.kami, { side: 2 }), ox + sx, 2.78, 4.38);
        shide.rotation.z = .12;
      }
      add(new T.TorusGeometry(.13, .035, 8, 20), std(C.wara), ox - 3.1, 2.2, 4.18);
      add(new T.BoxGeometry(.08, .12, .03), std(C.shu), ox - 3.1, 2.05, 4.2);
    }
    plazaTree(false);
    hachimaki();
  }
  function kadomatsu(x, z) {
    add(new T.CylinderGeometry(.3, .34, .45, 14), std(C.wara), x, .22, z);
    [[0, 1.2, 0], [-.11, 1.0, .07], [.11, .85, -.06]].forEach(([dx, h, dz]) => add(new T.CylinderGeometry(.06, .06, h, 10), std(C.take), x + dx, h / 2 + .1, z + dz));
    for (let i = 0; i < 5; i++) { const a = i * 1.26; add(new T.SphereGeometry(.13, 8, 6), std(C.green), x + Math.cos(a) * .22, .55, z + Math.sin(a) * .22); }
  }

  /* ── 電球とにじみを、まとめて描く ── */
  const count = bulbs.length;
  const bulbMesh = noRay(new T.InstancedMesh(keep(new T.SphereGeometry(.04, 8, 6)), basic('#ffffff', { toneMapped: false }), Math.max(1, count)));
  bulbMesh.frustumCulled = false; bulbMesh.renderOrder = 3; root.add(bulbMesh);
  bulbs.forEach((b, i) => { dummy.position.set(b.x, b.y, b.z); dummy.scale.setScalar(b.power > 1 ? 1.4 : 1); dummy.updateMatrix(); bulbMesh.setMatrixAt(i, dummy.matrix); bulbMesh.setColorAt(i, tint.set(night ? b.color : C.off)); });
  bulbMesh.count = count;
  if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;

  // にじみ（夜だけ）：放射グラデーション1枚・加算合成・深度書きこみなし
  let halo = null, haloList = [], glowMesh = null;
  if (night) {
    const map = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return keep(t); })();
    const haloMat = basic('#ffffff', { map, transparent: true, opacity: .5, blending: 2, depthWrite: false, toneMapped: false });
    haloList = bulbs.map((b, i) => i).filter(i => !light || i % 2 === 0 || bulbs[i].power > 1);
    halo = noRay(new T.InstancedMesh(keep(new T.PlaneGeometry(1, 1)), haloMat, Math.max(1, haloList.length)));
    halo.frustumCulled = false; halo.renderOrder = 6; root.add(halo); halo.count = haloList.length;
    if (glows.length) {
      glowMesh = noRay(new T.InstancedMesh(keep(new T.PlaneGeometry(1, 1)), basic('#ffffff', { map, transparent: true, opacity: .55, blending: 2, depthWrite: false, toneMapped: false }), glows.length));
      glowMesh.frustumCulled = false; glowMesh.renderOrder = 6; root.add(glowMesh);
      glows.forEach((g, i) => glowMesh.setColorAt(i, tint.set(C.warm)));
    }
  }

  const start = performance.now() / 1000;
  const cam = () => (typeof camera === 'function' ? camera() : camera);
  function brightness(b, time) {
    if (!night) return 0;
    if (reduced) return 1;
    const since = time - b.delay, ramp = Math.max(0, Math.min(1, since / 1.5));
    const eased = 1 - Math.pow(1 - ramp, 3);
    const tw = b.twinkle ? .91 + .09 * Math.sin(2 * Math.PI * time / b.period + b.offset) : 1;
    return eased * tw;
  }
  return {
    phase, count, lamps: lamps.length,
    update(ms) {
      if (!night) return;
      const kind = weather() || 'clear', snow = kind === 'snow', fog = kind === 'fog';
      for (const r of snowRings) r.visible = snow;
      const time = ms / 1000 - start;
      const size = .08 * (snow ? 3.8 : 3.3) * (fog ? 1.3 : 1);
      if (halo) halo.material.opacity = snow ? .6 : .5;
      const q = cam()?.quaternion;
      bulbs.forEach((b, i) => {
        const v = brightness(b, time) * (snow && b.color === C.warm ? 1.1 : 1);
        bulbMesh.setColorAt(i, tint.set(b.color).multiplyScalar(Math.max(.18, Math.min(1.5, v * b.power))));
      });
      /* 年越しは電球が0個（ちょうちんと灯籠だけ）。そのときは色の入れ物が無い */
      if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;
      if (halo && q) {
        haloList.forEach((i, k) => {
          const b = bulbs[i], v = brightness(b, time) * b.power;
          dummy.position.set(b.x, b.y, b.z); dummy.quaternion.copy(q); dummy.scale.setScalar(size * (b.power > 1 ? 1.6 : 1));
          dummy.updateMatrix(); halo.setMatrixAt(k, dummy.matrix); halo.setColorAt(k, tint.set(b.color).multiplyScalar(v));
        });
        halo.instanceMatrix.needsUpdate = true; if (halo.instanceColor) halo.instanceColor.needsUpdate = true;
      }
      if (glowMesh && q) {
        glows.forEach((g, i) => { dummy.position.set(g.x, g.y, g.z); dummy.quaternion.copy(q); dummy.scale.setScalar(g.size * (fog ? 1.3 : 1)); dummy.updateMatrix(); glowMesh.setMatrixAt(i, dummy.matrix); });
        glowMesh.instanceMatrix.needsUpdate = true;
      }
      dummy.quaternion.identity(); dummy.scale.setScalar(1);
    }
  };
}
