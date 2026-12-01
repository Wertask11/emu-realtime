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
  /* 広場のもみの木の場所と大きさ（下の xmas()/newyear() より前に決めておく） */
  const TREE = { x: 2.0, z: 11.6, H: 7.6, R: 2.05, foot: .55 };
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
  /* 広場のもみの木（12/1 オーナー：「もっとリアルに大きく」）。高さ7.6m。
     段ごとに枝先がぎざぎざに垂れる円すいを9段重ね、下ほど濃い緑。木の桶に立て、根もとに贈り物の箱。
     置き場所（TREE）：広場とお店の間の右手（2.0, 11.6）。広場の眺めでやぐらの右に大きく見え、通りから広場へ入る道の右わき。
     はじめは広場の左手前（-9.5, 10.5）だったが、広場の眺めではやぐらの真うしろに隠れ、通りからは見えなかった。
     最初の立ち位置（7, 11）から5m、街灯(2.4, 8.4)から3.2m、提灯のひも（やぐら→店先）から3m、年越しの門松(0.6, 9.4)から2.6m。 */
  function treeRadius(y) { return Math.max(0, TREE.R * (TREE.H - .15 - y) / (TREE.H - .15 - TREE.foot)); }
  /* 枝先のぎざぎざ：下の縁の頂点を、角度に合わせて外へ出し・下へ垂らす（同じ角度の頂点は同じだけ動くので割れない） */
  function bough(rTop, rBottom, h, tips, turn) {
    const g = new T.CylinderGeometry(rTop, rBottom, h, tips * 2, 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(x, z);
      if (r < 1e-4) continue;
      const a = Math.atan2(z, x) + turn, k = (y + h / 2) / h;           // k=0 が下の縁
      const tip = .5 + .5 * Math.cos(a * tips), jag = 1 + (1 - k) * (.16 * tip - .05) + .03 * Math.sin(a * 3 + turn * 5);
      pos.setX(i, x * jag); pos.setZ(i, z * jag);
      pos.setY(i, y - (1 - k) * (.22 * tip + .04));
    }
    g.computeVertexNormals();
    return g;
  }
  function plazaTree(withLights) {
    const { x: tx, z: tz, H } = TREE;
    /* 木の桶（金のたが）と幹 */
    add(new T.CylinderGeometry(.62, .54, .5, 10), std('#7a5434', { roughness: .85 }), tx, .25, tz);
    for (const y of [.1, .4]) add(new T.CylinderGeometry(y > .2 ? .625 : .555, y > .2 ? .615 : .545, .05, 10), std('#b48a3c', { roughness: .45, metalness: .5 }), tx, y, tz);
    add(new T.CylinderGeometry(.16, .2, 1.0, 8), std('#5a3c25'), tx, .85, tz);
    /* 葉：9段。下の段ほど広く・濃く。段の上の半径は次の段にもぐる大きさ */
    const greens = ['#1f4634', '#224b37', '#25503a', '#29563e', '#2c5b42', '#2f5d46', '#336349', '#37694d', '#3b6e51'];
    const tiers = 9;
    for (let i = 0; i < tiers; i++) {
      const y0 = TREE.foot + i * (H - TREE.foot - .5) / tiers * .98, h = 1.45 - i * .08;
      const rB = treeRadius(y0) * (1.08 - i * .012), rT = Math.max(.02, treeRadius(y0 + h) * .55);
      add(bough(rT, rB, h, 9 - Math.floor(i / 3), i * .61), std(greens[i], { roughness: .92, flatShading: true }), tx, y0 + h / 2, tz);
    }
    obstacle?.(tx, tz, 2.6, 2.6);
    /* 根もとの贈り物（朱・紺・生成り。ひもは金か朱） */
    [[1.0, .3, .34, C.shu, C.kami, .3], [-.85, .55, .28, C.navy, C.gold, -.5], [.2, -1.05, .4, C.kami, C.shu, .9], [-1.05, -.45, .24, C.shu, C.gold, .2], [.95, -.6, .22, C.navy, C.kami, -.8]]
      .forEach(([dx, dz, s, box, ribbon, rot]) => {
        const g = new T.Group(); g.position.set(tx + dx * 1.35, 0, tz + dz * 1.35); g.rotation.y = rot; root.add(g);
        const m = std(ribbon, { roughness: .5 });
        add(new T.BoxGeometry(s, s * .9, s), std(box, { roughness: .7 }), 0, s * .45, 0, g);
        add(new T.BoxGeometry(s * 1.02, s * .92, s * .16), m, 0, s * .45, 0, g);
        add(new T.BoxGeometry(s * .16, s * .92, s * 1.02), m, 0, s * .45, 0, g);
      });
    /* 金の星（5つの角・厚み4cm）。昼も金色、夜は光る */
    const star = add(starGeometry(.42, .18, .07), night ? basic(C.gold, { toneMapped: false }) : std('#d9b25a', { roughness: .35, metalness: .6 }), tx, H + .2, tz);
    star.rotation.y = .5;
    /* オーナメント（朱・紺、光らない）。葉の表面すこし外 */
    const balls = [[], []];
    for (let i = 0; i < 34; i++) {
      const y = 1.25 + (H - 2.2) * (i + .5) / 34, a = i * 2.39996 + (i % 3) * .7, r = treeRadius(y) * .93 + .05;
      balls[i % 2].push([tx + Math.cos(a) * r, y, tz + Math.sin(a) * r, .085 + ((i * 7) % 3) * .02]);
    }
    balls.forEach((list, k) => {
      const im = noRay(new T.InstancedMesh(keep(new T.SphereGeometry(1, 12, 8)), std(k ? C.navy : C.shu, { roughness: .3, metalness: .35 }), list.length));
      list.forEach(([x, y, z, r], i) => { dummy.position.set(x, y, z); dummy.scale.setScalar(r); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
      dummy.scale.setScalar(1); im.renderOrder = 2; root.add(im);
    });
    if (!withLights) return;
    /* 電球：幹の外（葉の表面＋6cm）に4.5周のらせん。下端は地面から1.2m、上端は星の下30cm。暖白2：金1 */
    const bottom = 1.2, top = H - .3, turns = 4.5, count = 96;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1), y = bottom + (top - bottom) * t, r = treeRadius(y) * .97 + .06;
      const a = t * turns * Math.PI * 2;
      bulb(tx + Math.cos(a) * r, y, tz + Math.sin(a) * r, i % 3 === 2 ? C.gold : C.warm);
    }
    bulb(tx, H + .2, tz, C.gold, 1.5, true);
  }
  /* 星：10角の薄い円柱の頂点を、外・内・外…と出し入れして5つの角にする（軽い版の three.js に BufferGeometry が無いので） */
  function starGeometry(outer, inner, depth) {
    const g = new T.CylinderGeometry(1, 1, depth, 10, 1), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
      if (r < 1e-4) continue;
      const k = Math.round(Math.atan2(x, z) / (Math.PI / 5)), m = ((k % 2) + 2) % 2 ? inner : outer;
      pos.setX(i, x / r * m); pos.setZ(i, z / r * m);
    }
    g.rotateX(Math.PI / 2); g.computeVertexNormals();
    return g;
  }

  /* 冷蔵庫くん：サンタ帽（12/1 オーナー：「帽子へん」）。
     頭は四角い箱（幅.64×奥.52、上面 y=1.30、顔は -z）なので、白い縁も箱に合わせた四角でかぶせる。
     赤い帽子は縁から立ち上がって右へ12°かたむき、先が右へ折れて垂れ、ぽんぽんが肩の上にぶら下がる。
     かぶっているあいだ、つんつん髪はしまう（帽子を突きぬけるので）。朱・縁とぽんぽんは #FFF6E6・光らない */
  function santaHat() {
    if (!avatarBody) return;
    avatarBody.children.forEach(o => {
      const p = o.geometry?.parameters;
      if (p && p.radiusTop === 0 && p.radialSegments === 6 && o.position.y > 1.25) o.visible = false;
    });
    const hat = new T.Group(); hat.position.set(0, 1.30, 0); avatarBody.add(hat);
    const fur = std(C.kami, { roughness: 1 }), red = std(C.shu, { roughness: .75 });
    /* ふわふわの縁：四角い帯＋角の丸み */
    add(new T.BoxGeometry(.6, .12, .6), fur, 0, .035, 0, hat);
    add(new T.BoxGeometry(.72, .12, .48), fur, 0, .035, 0, hat);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new T.CylinderGeometry(.06, .06, .12, 10), fur, sx * .3, .035, sz * .24, hat);
    /* 赤い帽子：1本の円すいを曲げて作る（節を重ねると、つなぎ目がでこぼこに見えた）。
       根もとは縁の内側いっぱい、右へ12°かたむいて立ち上がり、先は右へ折れて垂れる */
    const L = .78, g = new T.CylinderGeometry(.035, .31, L, 20, 18), pos = g.attributes.position;
    const N = 40, cx = [0], cy = [0], th = [12 * Math.PI / 180];
    const bend = t => 12 * Math.PI / 180 + 2.05 * Math.pow(t, 1.7);
    for (let k = 1; k <= N; k++) {
      const t = k / N, a = bend((k - .5) / N);
      cx.push(cx[k - 1] + Math.sin(a) * L / N); cy.push(cy[k - 1] + Math.cos(a) * L / N); th.push(bend(t));
    }
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) + L / 2) / L, k = Math.min(N - 1, Math.floor(t * N)), f = t * N - k;
      const px = cx[k] + (cx[k + 1] - cx[k]) * f, py = cy[k] + (cy[k + 1] - cy[k]) * f, a = th[k] + (th[k + 1] - th[k]) * f;
      const x = pos.getX(i), z = pos.getZ(i) * (.82 + .18 * t);
      pos.setXYZ(i, px + x * Math.cos(a), py - x * Math.sin(a), z);
    }
    g.computeVertexNormals();
    add(g, red, 0, .07, 0, hat);
    add(new T.SphereGeometry(.085, 14, 10), fur, cx[N] + .01, .07 + cy[N] - .03, 0, hat);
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
