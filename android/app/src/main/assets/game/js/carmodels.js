// Yeni araçların 3B modelleri. Dosya yoktur: gövde, teker ve paletler açılışta koddan üretilir (ölçüler milimetre, +x ileri, +y yukarı, +z sağ).
// Her araç en çok üç gövde parçası (boya, mat, parlak) + tekerlerdir; aynı model bir kez üretilir, bütün araçlar paylaşır.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAR } from './cars.js';

const K = { blk: '#1b1c1f', dk: '#2b2e33', gun: '#565c64', gry: '#8b9299', chr: '#d5dade', wht: '#f3f2ec', red: '#c4231f', amb: '#ff9a1f', yel: '#f2c21b', gls: '#18222e', lens: '#fff4cf', blu: '#2b47c4' };
const P2 = Math.PI / 2, TAU = Math.PI * 2;
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// ------------------------------------------------------------------ çizim takımı
class Kit {
  constructor(lod) { this.lod = lod; this.hi = lod > 1; this.mid = lod > 0; this.b = { paint: [], mat: [], gloss: [] }; }
  // geometriyi renkle birlikte bir parça grubuna ekler; paint grubunda renk, boya rengini koyulaştıran çarpandır
  put(g, col = '#ffffff', kind = 'mat') {
    let n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k);
    const c = new THREE.Color(col), cnt = n.attributes.position.count, a = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.b[kind].push(n); return this;
  }
  box(x, y, z, w, h, d, col, kind, r = [0, 0, 0]) {
    const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().compose(V([x, y, z]), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1))); return this.put(g, col, kind);
  }
  sym(f) { f(1); f(-1); return this; }
  // iki nokta arasında boru ya da kutu kesitli çubuk
  tube(a, b, r, col, kind, seg = this.hi ? 8 : 5, r2 = r) {
    const A = V(a), B = V(b), l = A.distanceTo(B), g = new THREE.CylinderGeometry(r2, r, l, seg, 1, false);
    g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()), new THREE.Vector3(1, 1, 1))); return this.put(g, col, kind);
  }
  bar(a, b, w, d, col, kind) {                         // w: x-y düzleminde kalınlık, d: z kalınlığı
    const A = V(a), B = V(b), dir = B.clone().sub(A), l = dir.length(), g = new THREE.BoxGeometry(w, l, d);
    g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), new THREE.Vector3(1, 1, 1))); return this.put(g, col, kind);
  }
  path(pts, r, col, kind) { for (let i = 1; i < pts.length; i++) { this.tube(pts[i - 1], pts[i], r, col, kind); if (this.hi && i < pts.length - 1) this.ball(pts[i], r, col, kind, 6); } return this; }
  ball(c, r, col, kind, seg = this.hi ? 14 : 8, s = [1, 1, 1]) { const g = new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.6))); g.scale(...s); g.translate(...c); return this.put(g, col, kind); }
  cyl(c, r, h, axis, col, kind, seg = this.hi ? 20 : 10, r2 = r) {   // axis: 'x' | 'y' | 'z'
    const g = new THREE.CylinderGeometry(r2, r, h, seg); if (axis === 'x') g.rotateZ(-P2); else if (axis === 'z') g.rotateX(P2); g.translate(...c); return this.put(g, col, kind);
  }
  ring(c, R, r, axis, col, kind) { const g = new THREE.TorusGeometry(R, r, this.hi ? 8 : 5, this.hi ? 24 : 12); if (axis === 'x') g.rotateY(P2); else if (axis === 'y') g.rotateX(P2); g.translate(...c); return this.put(g, col, kind); }
  // yan görünüşten (x-y) kalınlaştırma: w toplam genişlik, b pah, z orta
  ext(shape, w, b, col, kind, z = 0) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: w - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: this.hi ? 2 : 1, curveSegments: this.hi ? 12 : 6 });
    g.translate(0, 0, z - (w - 2 * b) / 2); return this.put(g, col, kind);
  }
  poly(p) { const s = new THREE.Shape(); p.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; }
  // x boyunca yuvarlatılmış dikdörtgen kesitler: [x, alt y, üst y, alt yarı genişlik, üst yarı genişlik, köşe yarıçapı]
  loft(secs, col, kind, z0 = 0) {
    const n = this.hi ? 4 : this.mid ? 2 : 1, ring = (s) => {
      const [x, y0, y1, w0, w1, r] = s, out = [], R = Math.min(r, (y1 - y0) / 2 - 0.01, w0 - 0.01, w1 - 0.01);
      const c = [[y0 + R, w0 - R, -P2], [y1 - R, w1 - R, 0], [y1 - R, -w1 + R, P2], [y0 + R, -w0 + R, Math.PI]];
      for (const [cy, cz, a] of c) for (let k = 0; k <= n; k++) { const t = a + k / n * P2; out.push([x, cy + R * Math.sin(t), z0 + cz + R * Math.cos(t)]); }
      return out;
    };
    const R = secs.map(ring), m = R[0].length, pos = [];
    const tri = (a, b, c) => pos.push(...a, ...b, ...c);
    for (let i = 1; i < R.length; i++) for (let k = 0; k < m; k++) { const a = R[i - 1][k], b = R[i - 1][(k + 1) % m], c = R[i][(k + 1) % m], d = R[i][k]; tri(a, b, c); tri(a, c, d); }
    const cap = (r, flip) => { const c = [0, 1, 2].map(q => r.reduce((s, p) => s + p[q], 0) / m); for (let k = 0; k < m; k++) { const a = r[k], b = r[(k + 1) % m]; flip ? tri(c, b, a) : tri(c, a, b); } };
    cap(R[0], true); cap(R[R.length - 1], false);
    return this.put(this.solid(pos), col, kind);
  }
  // sekiz köşeli gövde: alt dört nokta, üst dört nokta (aynı sırada)
  hexa(lo, up, col, kind) {
    const pos = [], q = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    q(...lo); q(up[3], up[2], up[1], up[0]); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; q(lo[k], up[k], up[j], lo[j]); }
    return this.put(this.solid(pos), col, kind);
  }
  // önden arkaya x0..x1 taban, x2..x3 tavan, yarı genişlik w0 / w1
  cabin(x0, x1, y0, w0, x2, x3, y1, w1, col, kind) { return this.hexa([[x0, y0, -w0], [x1, y0, -w0], [x1, y0, w0], [x0, y0, w0]], [[x2, y1, -w1], [x3, y1, -w1], [x3, y1, w1], [x2, y1, w1]], col, kind); }
  solid(pos) {                                         // kapalı yüzey: hacim eksi çıkarsa üçgenleri ters çevir
    let v = 0; for (let i = 0; i < pos.length; i += 9) { const [a, b, c, d, e, f, g, h, k] = pos.slice(i, i + 9); v += a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g); }
    if (v < 0) for (let i = 0; i < pos.length; i += 9) for (let q = 0; q < 3; q++) { const t = pos[i + 3 + q]; pos[i + 3 + q] = pos[i + 6 + q]; pos[i + 6 + q] = t; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
  }
  bake(crease = 0.62) {
    const out = {};
    for (const [k, l] of Object.entries(this.b)) if (l.length) { const g = toCreasedNormals(mergeGeometries(l), crease); g.scale(0.001, 0.001, 0.001); out[k] = g; }
    return out;
  }
}
// yay parçası: (x0,y0)'dan (x1,y1)'e, merkez (cx,cy)
const arc = (s, cx, cy, r, x0, y0, x1, y1, cw = true) => s.absarc(cx, cy, r, Math.atan2(y0 - cy, x0 - cx), Math.atan2(y1 - cy, x1 - cx), cw);
const onArc = (cx, r, x) => Math.sqrt(r * r - (x - cx) ** 2);
// çamurluk kenarı: yarım halka
function flare(k, cx, r0, r1, a0, a1, w, b, z, col, kind) {
  const s = new THREE.Shape(); s.absarc(cx, 0, r1, a0, a1, false); s.absarc(cx, 0, r0, a1, a0, true); s.closePath(); k.ext(s, w, b, col, kind, z);
}

// ------------------------------------------------------------------ teker: lastik + jant (dış yüz +z)
function wheel(lod, { R, hw, rim, tread, rimCol = K.gry, side = null, spokes = 5, dish = 0.35, lugs = 16, lugH = 4 }) {
  const k = new Kit(lod), seg = k.hi ? 32 : k.mid ? 20 : 12, base = tread === 'duz' ? R : R - lugH;
  const lathe = (pts, col) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.rotateX(P2); k.put(g, col); };
  const sh = Math.min(3, hw * 0.3);
  lathe([[rim, -hw * 0.9], [rim + 1.5, -hw], [base - sh, -hw], [base, -hw + sh], [base, hw - sh], [base - sh, hw], [rim + 1.5, hw], [rim, hw * 0.9]], K.blk);
  if (side) lathe([[base - sh - 0.6, hw + 0.15], [rim + (base - rim) * 0.45, hw + 0.15]].reverse().map(([r, y]) => [r, y]).reverse(), side);
  const zd = hw * (1 - dish);
  lathe([[rim, hw * 0.92], [rim - 1.6, hw * 0.92], [rim - 2.6, zd], [0.01, zd]], rimCol);                       // çukur jant
  lathe([[0.01, -hw * 0.7], [rim, -hw * 0.7]], K.dk);                                                           // iç yüz
  if (k.mid) {
    if (spokes) for (let i = 0; i < spokes; i++) {                                                             // kolların arasındaki koyu boşluklar
      const a = (i + 0.5) / spokes * TAU, r = rim * 0.62, w = TAU * r / spokes * 0.58, g = new THREE.CylinderGeometry(w * 0.62, w * 0.62, 0.5, k.hi ? 12 : 7); g.rotateX(P2); g.scale(0.85, 1, 1); g.rotateZ(a); g.translate(Math.cos(a) * r, Math.sin(a) * r, zd + 0.1); k.put(g, K.blk);
    }
    k.cyl([0, 0, zd + 1.2], rim * 0.24, 2.6, 'z', K.gun, 'mat', k.hi ? 12 : 7); k.cyl([0, 0, zd + 3], rim * 0.12, 1.6, 'z', K.chr, 'mat', 6);
  } else k.cyl([0, 0, zd + 1], rim * 0.3, 2, 'z', K.gun, 'mat', 6);
  const lug = (a, z, len, w, tw) => { const g = new THREE.BoxGeometry(lugH * 1.7, len, w); g.rotateX(tw); g.translate(R - lugH * 0.85, 0, z); g.rotateZ(a); k.put(g, '#222326'); };
  if (tread === 'canavar') { const n = k.hi ? lugs : k.mid ? 12 : 9; for (let i = 0; i < n; i++) for (const s of [-1, 1]) lug((i + (s > 0 ? 0.5 : 0)) / n * TAU, s * hw * 0.5, TAU * R / n * 0.42, hw * 1.12, s * 0.38); }
  if (tread === 'diken') { const n = k.hi ? lugs : k.mid ? 12 : 8; for (let i = 0; i < n; i++) for (const [z, o, w] of k.hi ? [[-0.72, 0, 0.42], [0, 0.5, 0.56], [0.72, 0, 0.42]] : [[-0.5, 0, 0.85], [0.5, 0.5, 0.85]]) lug((i + o) / n * TAU, z * hw, TAU * R / n * 0.44, hw * w, 0); }
  return k.bake(0.7).mat;
}

// ------------------------------------------------------------------ Canavar: yükseltilmiş kamyonet
function canavar(k) {
  const s = new THREE.Shape(), r = 47;
  s.moveTo(-84, 57); s.lineTo(-84, onArc(-58, r, -84)); arc(s, -58, 0, r, -84, onArc(-58, r, -84), -21.8, 30); s.lineTo(21.8, 30); arc(s, 58, 0, r, 21.8, 30, 86, onArc(58, r, 86));
  s.lineTo(87, 47); s.lineTo(83, 56); s.lineTo(34, 61); s.lineTo(28, 60); s.lineTo(-30, 60); s.lineTo(-30, 57); s.closePath();
  k.ext(s, 90, 2.5, '#ffffff', 'paint');
  k.sym(z => { flare(k, -58, 46.4, 50.5, 0.7, 2.3, 4, 0.8, z * 46, K.blk); flare(k, 58, 46.4, 50.5, 0.9, 2.45, 4, 0.8, z * 46, K.blk); });
  // kabin: camlar koyu, tavan ve direkler boyalı
  k.cabin(-28, 31, 59, 39.5, -22, 11, 83, 34, K.gls, 'gloss');
  k.sym(z => { k.bar([32, 59, z * 39.5], [11.5, 84, z * 34], 4, 3.4, '#ffffff', 'paint'); k.bar([-29, 58, z * 39.5], [-22.5, 84, z * 34], 5, 3.4, '#ffffff', 'paint'); k.bar([-3, 58, z * 40], [-3, 84, z * 34.2], 4, 2.6, '#ffffff', 'paint'); });
  k.loft([[-26, 82, 86, 33, 32, 1.5], [-22, 81.5, 88, 35.5, 33.5, 2.5], [9, 81.5, 88, 35.5, 33.5, 2.5], [14, 82, 86, 33.5, 32, 1.5]], '#ffffff', 'paint');
  // kasa içi ve takla barı
  k.box(-56, 57.6, 0, 48, 1.4, 78, K.blk);
  k.sym(z => k.path([[-52, 57, z * 33], [-38, 85, z * 30]], 2.4, K.chr)); k.tube([-38, 85, -31], [-38, 85, 31], 2.4, K.chr);
  if (k.mid) for (const z of [-22, -8, 8, 22]) { k.cyl([-37, 91, z], 5, 5, 'x', K.blk, 'mat', k.hi ? 14 : 8); k.cyl([-34.2, 91, z], 4.2, 0.8, 'x', K.lens, 'gloss', k.hi ? 14 : 8); }
  // ön yüz: dişli ızgara, kızgın farlar, tampon
  k.box(86.4, 46, 0, 2, 11, 50, K.blk);
  if (k.mid) for (let i = 0; i < 9; i++) { const z = -20 + i * 5, g = new THREE.ConeGeometry(2.2, 6, 4); g.rotateX(Math.PI); g.translate(87.6, 48.4, z); k.put(g, K.wht); if (i < 8) { const h = new THREE.ConeGeometry(2.2, 5, 4); h.translate(87.6, 42.8, z + 2.5); k.put(h, K.wht); } }
  k.sym(z => k.box(85.6, 52.6, z * 33, 4, 6, 15, K.lens, 'gloss', [z * 0.35, 0, 0]));
  k.box(88, 37, 0, 5, 5, 62, K.dk); k.sym(z => k.tube([88, 38, z * 18], [90, 50, z * 14], 1.8, K.chr)); k.tube([90, 50, -14], [90, 50, 14], 1.8, K.chr);
  k.box(-86, 42, 0, 4, 5, 70, K.dk); k.sym(z => k.box(-84.6, 51, z * 38, 2, 8, 8, K.red, 'gloss'));
  // kaput hava girişi
  k.loft([[40, 60, 63, 11, 10, 1.5], [46, 60, 68, 12, 11, 2], [62, 57, 68, 12, 11, 2]], '#cfcfcf', 'paint'); k.box(62.4, 63.5, 0, 1, 6.4, 19, K.blk);
  // kapıda pençe izi
  if (k.mid) k.sym(z => { for (let i = 0; i < 3; i++) { const x = -16 + i * 12, g = new THREE.ExtrudeGeometry(k.poly([[x, 33 + i], [x + 3.4, 33 + i], [x + 11, 56], [x + 9.6, 56]]), { depth: 0.7, bevelEnabled: false }); g.translate(0, 0, z > 0 ? 44.9 : -45.6); k.put(g, K.wht); } });
  // şasi: dingiller, amortisörler
  k.box(0, 16, 0, 128, 7, 30, K.dk); k.box(0, 24, 0, 60, 12, 46, K.blk);
  for (const x of [-58, 58]) { k.cyl([x, 0, 0], 5, 98, 'z', K.gun, 'mat', 8); k.ball([x, 0, 0], 11, K.gun, 'mat', k.hi ? 12 : 7, [1, 1, 0.9]); const q = Math.sign(x);
    k.sym(z => { k.tube([x, 3, z * 38], [x - q * 16, 34, z * 33], 3.8, K.yel); k.tube([x, -3, z * 34], [0, 12, z * 14], 2, K.chr); }); }
  if (k.hi) k.sym(z => k.path([[-31, 58, z * 41.5], [-31, 92, z * 41.5], [-36, 97, z * 41.5]], 2.6, K.chr));
}

// ------------------------------------------------------------------ Buggy: boru kafesli çöl arabası
function buggy(k) {
  k.loft([[78, -8, -1, 9, 7, 2], [72, -10, 6, 13, 10, 3], [52, -13, 13, 18, 14, 4], [34, -13, 17, 22, 18, 5], [19, -13, 18, 24, 21, 4], [15, -13, 9, 24, 23, 2], [-19, -13, 9, 25, 24, 2], [-23, -13, 18, 25, 22, 4], [-44, -12, 21, 22, 17, 5], [-60, -8, 14, 16, 12, 4], [-64, -4, 9, 12, 9, 3]], '#ffffff', 'paint');
  k.box(-2, 9.2, 0, 32, 1.2, 40, K.blk);
  const cg = K.wht;                                                                       // kafes
  k.sym(z => {
    k.path([[24, 16, z * 21], [9, 51, z * 15], [-16, 55, z * 16], [-22, 16, z * 22]], 2.1, cg); k.path([[-16, 55, z * 16], [-50, 22, z * 16]], 2, cg);
    if (k.mid) k.tube([9, 51, z * 15], [-22, 16, z * 22], 1.5, cg);
    k.path([[38, -6, z * 21], [28, -6, z * 35], [-26, -6, z * 35], [-38, -6, z * 21]], 2.4, K.dk); if (k.mid) k.tube([0, -6, z * 35], [0, -4, z * 23], 1.8, K.dk);
    k.loft([[20, -9, 5, 5, 4, 2], [12, -11, 8, 6, 5, 2.5], [-14, -11, 8, 6, 5, 2.5], [-22, -9, 4, 5, 4, 2]], '#b8b8b8', 'paint', z * 27.5);
  });
  k.tube([9, 51, -15], [9, 51, 15], 2.1, cg); k.tube([-16, 55, -16], [-16, 55, 16], 2.1, cg); if (k.mid) k.tube([-22, 16, -22], [-16, 55, 16], 1.5, cg);
  if (k.mid) for (const z of [-9, 0, 9]) { k.cyl([10, 57, z], 3.6, 4, 'x', K.blk, 'mat', 10); k.cyl([12.2, 57, z], 3, 0.7, 'x', K.lens, 'gloss', 10); }
  // sürücü
  k.box(-13, 20, 0, 6, 24, 18, K.dk, 'mat', [0, 0, 0.18]); k.box(-6, 19, 0, 10, 15, 15, K.blu); k.ball([-3, 34, 0], 7.6, K.wht, 'gloss', k.hi ? 16 : 8);
  k.box(2.6, 34.4, 0, 5, 4.4, 11, K.blk, 'gloss'); if (k.mid) { k.ring([12, 20, 0], 5.5, 0.9, 'x', K.blk); k.sym(z => k.tube([-4, 24, z * 8], [11, 20, z * 5], 2, K.blu)); }
  // motor ve egzoz
  k.box(-42, 27, 0, 20, 12, 22, K.gun); if (k.mid) for (let i = 0; i < 4; i++) k.sym(z => k.box(-48 + i * 4.2, 31, z * 12, 2, 12, 8, K.gry, 'mat', [z * 0.5, 0, 0]));
  k.sym(z => k.path([[-48, 24, z * 13], [-62, 22, z * 14], [-74, 34, z * 11]], 2.6, K.chr));
  // arka kanat
  k.box(-66, 53, 0, 22, 2, 70, '#ffffff', 'paint', [0, 0, -0.2]); k.sym(z => { k.box(-66, 52, z * 35.5, 26, 11, 1.8, K.blk); k.tube([-52, 20, z * 12], [-64, 52, z * 14], 1.5, K.dk); });
  // farlar, ön tampon, askı kolları
  k.sym(z => { k.cyl([55, 17, z * 11], 5.2, 8, 'x', K.blk, 'mat', k.hi ? 14 : 8); k.cyl([59.4, 17, z * 11], 4.4, 0.8, 'x', K.lens, 'gloss', k.hi ? 14 : 8); k.path([[74, -9, z * 9], [87, -4, z * 13], [81, 10, z * 11]], 1.8, K.dk); k.path([[-58, -8, z * 11], [-87, -3, z * 15], [-72, 8, z * 9]], 1.8, K.dk); });
  k.tube([87, -4, -13], [87, -4, 13], 1.8, K.dk); k.tube([81, 10, -11], [81, 10, 11], 1.8, K.dk); k.tube([-87, -3, -15], [-87, -3, 15], 1.8, K.dk);   // tamponlar: duvara önce onlar değer, teker tırmanmaz
  for (const x of [-52, 52]) k.sym(z => { k.tube([x + 11, -5, z * 15], [x, -2, z * 42], 1.7, K.dk); k.tube([x - 11, -5, z * 15], [x, -2, z * 42], 1.7, K.dk); k.tube([x, 0, z * 34], [x - Math.sign(x) * 3, 25, z * 16], 3.1, K.red); });
  if (k.hi) { k.tube([-26, 18, 19], [-34, 88, 19], 0.7, K.blk, 'mat', 4); k.ext(k.poly([[-34, 88], [-33, 78], [-52, 80]]), 0.8, 0, K.amb, 'mat', 19); k.sym(z => k.box(-63.5, 6, z * 9, 2, 4, 5, K.red, 'gloss')); }
}

// ------------------------------------------------------------------ Retro: yuvarlak hatlı küçük şehir arabası
function retro(k) {
  k.loft([[-69, -7, 19, 29, 27, 4], [-66, -9, 24, 33, 31, 5], [-46, -10, 27, 35, 32, 5], [-26, -10, 28, 36, 32.5, 5], [22, -10, 28, 36, 32.5, 5], [48, -10, 26, 35, 32, 5], [63, -9, 23, 33, 31, 5], [67, -7, 18, 29, 27, 4]], '#ffffff', 'paint');
  k.sym(z => k.box(0, 9, z * 35.4, 136, 1.4, 1.6, K.chr, 'gloss'));                          // yan krom çıta
  // tavan iki renkli: cam kuşağı + krem tavan
  k.cabin(-40, 25, 26, 30, -35, 11, 48, 25, K.gls, 'gloss');
  k.loft([[-40, 47, 50.5, 24, 22, 1.5], [-36, 46.5, 53, 27, 24, 3], [-12, 46.5, 54.5, 27.6, 24, 4], [11, 46.5, 53, 27, 24, 3], [16, 47, 50.5, 24, 22, 1.5]], K.wht, 'gloss');
  k.sym(z => { k.bar([25.6, 26, z * 30], [11.4, 48.5, z * 25], 2.8, 2.6, K.wht, 'gloss'); k.bar([-39, 26, z * 30], [-34.4, 48.5, z * 25], 5.4, 2.6, K.wht, 'gloss'); k.bar([-9, 26, z * 30.4], [-9, 48, z * 25.4], 2.6, 2, K.wht, 'gloss'); });
  // çamurluklar tekerin üstünü örter
  for (const x of [-42, 42]) k.sym(z => { const s = new THREE.Shape(); s.absarc(x, 0, 33, 0.06, Math.PI - 0.06, false); s.absarc(x, 0, 29.6, Math.PI - 0.06, 0.06, true); s.closePath(); k.ext(s, 19, 1.6, '#ffffff', 'paint', z * 41.5); k.cyl([x, 0, z * 35.2], 28.6, 2.4, 'z', K.blk, 'mat', k.hi ? 28 : 14); });
  k.sym(z => k.box(0, -9, z * 38, 26, 3, 12, K.blk));                                       // marşpiyel
  // yüz: yuvarlak farlar, gülen ızgara, krom tampon
  k.sym(z => { k.cyl([66, 12, z * 19], 7.2, 5, 'x', K.chr, 'gloss', k.hi ? 20 : 10); k.ball([68, 12, z * 19], 6, K.lens, 'gloss', k.hi ? 18 : 9, [0.5, 1, 1]); k.cyl([66.6, 1, z * 21], 2.6, 3, 'x', K.amb, 'gloss', 10); k.box(-68.4, 12, z * 21, 2.4, 9, 5, K.red, 'gloss'); });
  const n = k.hi ? 8 : 4, smile = Array.from({ length: n + 1 }, (_, i) => { const t = i / n * 2 - 1; return [68.2 - 0.8 * t * t, 1.5 + 5 * t * t, t * 11]; }); k.path(smile, 1.4, K.chr, 'gloss');
  k.box(68, 13, 0, 1.6, 2.6, 18, K.chr, 'gloss');
  k.sym(q => { const x = q * 72.5; k.tube([x, -5, -28], [x, -5, 28], 2.5, K.chr, 'gloss'); k.sym(z => { k.tube([x, -5, z * 28], [x - q * 7, -4, z * 34], 2.5, K.chr, 'gloss'); k.tube([x + q * 0.8, -9, z * 14], [x + q * 0.8, 1, z * 14], 2, K.chr, 'gloss'); }); });
  if (k.mid) { k.sym(z => { k.box(-4, 17, z * 34.6, 6, 1.6, 1.8, K.chr, 'gloss'); k.box(-9, 12, z * 35.3, 0.7, 30, 0.7, K.blk); k.tube([20, 27, z * 31], [18, 32, z * 36], 0.9, K.chr, 'gloss'); k.ball([18, 33, z * 37], 3, K.chr, 'gloss', 8, [0.6, 1, 1]); }); k.tube([30, 28, 0], [62, 24, 0], 0.8, K.chr, 'gloss'); }
  // portbagaj ve sörf tahtası
  k.sym(z => { k.tube([-26, 58, z * 16], [2, 58, z * 16], 1.1, K.chr); for (const x of [-22, -2]) k.tube([x, 51, z * 17], [x, 58, z * 16], 1.1, K.chr); }); for (const x of [-22, -2]) k.tube([x, 58, -16], [x, 58, 16], 1.1, K.chr);
  const b = new THREE.Shape(); b.moveTo(46, 0); b.quadraticCurveTo(28, 10, -14, 10); b.quadraticCurveTo(-46, 9, -56, 0); b.quadraticCurveTo(-46, -9, -14, -10); b.quadraticCurveTo(28, -10, 46, 0);
  const slab = (sh, d, col, y) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: k.hi ? 14 : 6 }); g.rotateX(-P2); g.translate(-4, y, 0); k.put(g, col, 'gloss'); };
  slab(b, 3, K.yel, 59.4); slab(k.poly([[42, 1.6], [42, -1.6], [-52, -1.6], [-52, 1.6]]), 0.6, K.red, 62.2);
}

// ------------------------------------------------------------------ Yarışçı: açık tekerli yarış arabası
function yaris(k) {
  k.loft([[100, -9, -4, 5, 4, 2], [94, -11, -1, 8, 6, 3], [80, -12.5, 3, 10, 8, 4]], K.wht, 'gloss');
  k.loft([[80, -12.5, 3, 10, 8, 4], [56, -14, 8, 12.5, 10.5, 5], [36, -14, 13, 16, 13, 5], [24, -14, 16, 18, 15, 5], [-4, -14, 17, 19, 16, 5], [-10, -14, 22, 19, 12, 6], [-14, -14, 32, 18.5, 8, 6], [-24, -14, 33, 18, 7, 6], [-46, -14, 24, 15, 5, 5], [-68, -12, 13, 10, 4, 4], [-86, -8, 6, 6, 3, 2]], '#ffffff', 'paint');
  // kokpit, sürücü, koruma çemberi
  k.loft([[26, 15, 16.6, 5, 5, 0.6], [20, 15, 17.2, 11, 11, 0.6], [2, 15, 18, 12.5, 12.5, 0.6], [-6, 15, 18, 10, 10, 0.6]], K.blk);
  k.ball([4, 22, 0], 8, K.yel, 'gloss', k.hi ? 18 : 9); k.box(9.4, 23, 0, 5, 4.6, 11.6, K.blk, 'gloss');
  k.path([[27, 15, 0], [23, 27.5, 0]], 1.8, K.dk); const n = k.hi ? 7 : 4; for (const z of [-1, 1]) k.path(Array.from({ length: n + 1 }, (_, i) => { const t = i / n * P2; return [23 - 34 * Math.sin(t) ** 1.3, 27.5 + 1.5 * Math.sin(t), z * 15 * Math.sin(Math.min(P2, t * 1.7))]; }), 1.8, K.dk); 
  k.box(-13.2, 26.5, 0, 1.6, 8, 9, K.blk); k.box(-20, 35.4, 0, 9, 3, 4, K.amb); k.box(-47, 21, 0, 44, 15, 1.4, '#d0d0d0', 'paint');
  // yan gövdeler ve taban
  k.sym(z => { k.loft([[26, -10, 9, 9, 8, 3], [16, -13, 11, 11, 9.5, 4], [-12, -13, 10, 11.5, 9, 4], [-44, -13, 2, 8, 5, 3], [-62, -13, -7, 4, 3, 2]], '#ffffff', 'paint', z * 27); k.box(26.4, -0.4, z * 27, 1, 14, 13, K.blk);
    if (k.mid) { k.box(-4, 11, z * 30, 26, 0.8, 8, K.wht); k.path([[17, 14, z * 17], [19, 20, z * 25]], 0.8, K.dk); k.box(18, 21, z * 27, 3, 4, 7, K.dk); } });
  k.box(-14, -15, 0, 116, 1.8, 78, K.dk);
  // ön kanat
  k.box(97, -13.5, 0, 20, 1.8, 98, K.wht, 'mat', [0, 0, -0.1]); k.sym(z => { k.box(88, -9, z * 31, 11, 1.4, 36, '#ffffff', 'paint', [0, 0, -0.35]); k.box(95, -9, z * 49.5, 26, 11, 1.6, '#ffffff', 'paint'); });
  // arka kanat
  k.box(-88, 35, 0, 18, 2.2, 66, '#ffffff', 'paint', [0, 0, -0.16]); if (k.mid) k.box(-97, 40, 0, 8, 1.6, 66, K.wht, 'mat', [0, 0, -0.7]); k.box(-86, 6, 0, 14, 1.6, 50, K.dk);
  k.sym(z => k.ext(k.poly([[-104, 42], [-76, 40], [-76, 14], [-82, 2], [-98, 2], [-104, 16]]), 1.8, 0, K.dk, 'mat', z * 33.4)); k.bar([-70, 11, 0], [-86, 34, 0], 6, 3, K.dk);
  k.box(-91, 3, 0, 3, 7, 5, K.red, 'gloss');
  // askı kolları
  for (const [x, w] of [[62, 11], [-62, 10]]) k.sym(z => { for (const y of [5, -7]) { k.tube([x + 12, y + 1, z * w], [x, y, z * 41], 1.3, K.dk, 'mat', 5); k.tube([x - 12, y + 1, z * w], [x, y, z * 41], 1.3, K.dk, 'mat', 5); } });
}

// ------------------------------------------------------------------ Dozer: paletli iş makinesi
function dozer(k) {
  k.box(0, 3, 0, 104, 22, 62, K.dk);                                                        // alt gövde
  k.ext(k.poly([[2, 13], [60, 13], [62, 17], [62, 36], [56, 42], [2, 45]]), 44, 3, '#ffffff', 'paint');
  k.box(62.4, 27, 0, 1.6, 18, 34, K.blk); if (k.mid) for (let i = 0; i < 6; i++) k.box(63.2, 19.5 + i * 3, 0, 1.4, 1.2, 34, K.gry);
  if (k.mid) k.sym(z => { for (let i = 0; i < 5; i++) k.box(18 + i * 8, 27, z * 22.1, 4, 14, 0.8, K.blk, 'mat', [0, 0, -0.2]); });
  // palet üstü çamurluklar
  k.sym(z => { k.box(-14, 31, z * 44, 74, 2.4, 29, '#ffffff', 'paint'); k.bar([22, 31, z * 44], [36, 24, z * 44], 2.4, 29, '#ffffff', 'paint'); });
  // kabin
  k.box(-24, 25, 0, 52, 20, 50, '#ffffff', 'paint'); k.cabin(-47, 1, 34, 23.5, -44, -3, 69, 21.5, K.gls, 'gloss');
  k.sym(z => { for (const [a, b] of [[-48, -45], [2, -2], [-21, -21]]) k.bar([a, 33, z * 24], [b, 70, z * 22], 3.4, 3, '#ffffff', 'paint'); });
  k.loft([[-54, 69, 73, 25, 24, 1.5], [-50, 68.5, 76, 28, 26, 2.5], [4, 68.5, 76, 28, 26, 2.5], [9, 69, 73, 25, 24, 1.5]], '#ffffff', 'paint');
  k.cyl([-34, 80, 12], 5, 7, 'y', K.amb, 'gloss', k.hi ? 14 : 8, 4); k.cyl([-34, 77, 12], 6, 2, 'y', K.blk, 'mat', k.hi ? 14 : 8);
  if (k.mid) k.sym(z => { k.box(8, 72, z * 18, 4, 5, 8, K.blk); k.box(10.2, 72, z * 18, 0.8, 4, 7, K.lens, 'gloss'); });
  // egzoz ve hava filtresi
  k.cyl([40, 54, -11], 3, 26, 'y', K.blk, 'mat', 10); k.cyl([40, 69, -11], 2.2, 8, 'y', K.chr, 'mat', 10); k.cyl([24, 48, 11], 4.4, 10, 'y', K.dk, 'mat', 12); k.cyl([24, 54, 11], 5.4, 3, 'y', K.blk, 'mat', 12);
  // bıçak: kavisli profil, çelik ağız, ikaz şeridi
  const s = new THREE.Shape(); s.moveTo(93, -4); s.quadraticCurveTo(82, 16, 92, 40); s.lineTo(88, 41); s.quadraticCurveTo(77, 16, 89, -4); s.closePath();
  k.ext(s, 118, 0.8, '#ffffff', 'paint'); k.box(92, -3.4, 0, 5, 3.4, 118, K.gry); k.sym(z => k.ext(k.poly([[93, -4], [96, 14], [93, 40], [84, 40], [81, 14], [88, -4]]), 2.4, 0, '#c8c8c8', 'paint', z * 59));
  if (k.mid) for (let i = 0; i < 9; i++) k.box(91.6, 36.6, -52 + i * 13, 1.6, 6.4, 6.4, K.blk, 'mat', [0.6, 0, 0]);
  k.sym(z => { k.bar([44, 2, z * 27], [86, 6, z * 27], 7, 6, '#c8c8c8', 'paint'); k.tube([52, 34, z * 23], [70, 30, z * 24], 3.4, K.dk); k.tube([68, 30.4, z * 24], [86, 27, z * 25], 1.9, K.chr); });
  // palet kasnakları arası gövde ve makaralar
  k.sym(z => { k.box(0, 0, z * 45, 86, 20, 15, K.dk); for (const x of [-24, -8, 8, 24]) k.cyl([x, -17, z * 45], 6.4, 20, 'z', K.gun, 'mat', k.hi ? 14 : 8); if (k.mid) k.box(0, 2, z * 53.4, 60, 9, 2, '#ffffff', 'paint'); });
  // arkada riper
  k.box(-58, 14, 0, 14, 10, 30, '#c8c8c8', 'paint'); k.sym(z => k.bar([-62, 14, z * 9], [-68, -8, z * 9], 5, 4, K.gun)); k.sym(z => k.box(-51, 26, z * 20, 2, 5, 6, K.red, 'gloss'));
}
const sprocket = (lod) => { const k = new Kit(lod); k.cyl([0, 0, 0], 20.5, 13, 'z', K.gun, 'mat', k.hi ? 24 : 12); k.cyl([0, 0, 0], 13, 17, 'z', K.dk, 'mat', k.hi ? 20 : 10); k.cyl([0, 0, 0], 5, 21, 'z', K.yel, 'mat', 10);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.sym(z => k.cyl([Math.cos(a) * 16.6, Math.sin(a) * 16.6, z * 6.6], 2.4, 0.8, 'z', K.blk, 'mat', 8)); } return k.bake().mat; };
const trackLink = () => { const k = new Kit(0); k.box(0, -1.4, 0, 9.6, 2.6, 25, '#26282c'); k.box(2.2, 0.4, 0, 2.4, 2.4, 25, '#3a3d42'); return k.bake().mat; };

// ------------------------------------------------------------------ araç başına gövde ve teker tanımı
const W = (x, z, side, geo, steer) => ({ x, z, side, geo, steer });
const BUILD = {
  canavar: { body: canavar, travel: 0.014, wheels: (l) => { const g = wheel(l, { R: 44, hw: 13.5, rim: 23, tread: 'canavar', rimCol: K.chr, side: null, spokes: 6, dish: 0.55, lugs: 15, lugH: 5 }); return four(0.058, 0.06, g, g); } },
  buggy: { body: buggy, travel: 0.009, wheels: (l) => { const f = wheel(l, { R: 33, hw: 9, rim: 18, tread: 'diken', rimCol: K.wht, spokes: 6, dish: 0.3, lugs: 18, lugH: 3 }), r = wheel(l, { R: 33, hw: 12, rim: 18, tread: 'diken', rimCol: K.wht, spokes: 6, dish: 0.45, lugs: 18, lugH: 3 }); return four(0.052, 0.052, f, r); } },
  retro: { body: retro, travel: 0.003, wheels: (l) => { const g = wheel(l, { R: 26, hw: 8.5, rim: 14.5, tread: 'duz', rimCol: K.chr, side: K.wht, spokes: 0, dish: 0.15 }); return four(0.042, 0.041, g, g); } },
  yaris: { body: yaris, travel: 0.002, wheels: (l) => { const f = wheel(l, { R: 29, hw: 9.5, rim: 17, tread: 'duz', rimCol: K.dk, side: K.yel, spokes: 7, dish: 0.2 }), r = wheel(l, { R: 29, hw: 12.5, rim: 17, tread: 'duz', rimCol: K.dk, side: K.yel, spokes: 7, dish: 0.25 }); return four(0.062, 0.049, f, r); } },
  dozer: { body: dozer, travel: 0, track: { x: 0.046, R: 0.0258, z: 0.045, n: 32 }, wheels: (l) => { const g = sprocket(l); return [W(0.046, -0.045, 0, g), W(-0.046, -0.045, 0, g), W(0.046, 0.045, 1, g), W(-0.046, 0.045, 1, g)]; } },
};
const four = (x, z, f, r) => [W(x, -z, 0, f, true), W(-x, -z, 0, r), W(x, z, 1, f, true), W(-x, z, 1, r)];
export const hasModel = (id) => !!BUILD[id];

const CACHE = new Map(), MAT = {};
function model(id, lod) {
  const key = id + lod; let m = CACHE.get(key);
  if (!m) { const k = new Kit(lod); BUILD[id].body(k); m = { geo: k.bake(), wheels: BUILD[id].wheels(lod), link: BUILD[id].track ? trackLink() : null }; CACHE.set(key, m); }
  return m;
}
function mats() {
  if (!MAT.mat) { const st = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }); MAT.mat = st({ roughness: 0.78 }); MAT.gloss = st({ roughness: 0.22, metalness: 0.05 }); MAT.wheel = st({ roughness: 0.85 }); }
  return MAT;
}

// lod: 2 ayrıntılı, 1 orta, 0 sade. Dönüş: kök grup, boya malzemesi, tekerler ve palet güncelleyici
export function buildCarModel(id, lod, color, shadows) {
  const B = BUILD[id], m = model(id, lod), M = mats(), root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.42 });
  const mesh = (g, mt, parent) => { const x = new THREE.Mesh(g, mt); x.castShadow = !!shadows; parent.add(x); return x; };
  if (m.geo.paint) mesh(m.geo.paint, paint, root); if (m.geo.mat) mesh(m.geo.mat, M.mat, root); if (m.geo.gloss) mesh(m.geo.gloss, M.gloss, root);
  const wheels = m.wheels.map(w => {
    const g = new THREE.Group(); g.position.set(w.x, 0, w.z); g.rotation.order = 'YXZ'; root.add(g);
    const x = mesh(w.geo, M.wheel, g); if (w.z < 0) x.rotation.y = Math.PI;                 // sol tekerin dış yüzü sola baksın
    return { g, side: w.side, steer: !!w.steer, travel: B.travel };
  });
  let track = null;
  if (B.track) {
    const T = B.track, n = T.n, im = new THREE.InstancedMesh(m.link, M.mat, 2 * n), o = new THREE.Object3D(), Lp = 4 * T.x + TAU * T.R; im.frustumCulled = false; im.castShadow = !!shadows; root.add(im);
    // s: palet boyunca konum; üstte ileri, önde aşağı, altta geri, arkada yukarı
    const put = (i, s, z) => {
      s = ((s % Lp) + Lp) % Lp; const h = Math.PI * T.R;
      if (s < 2 * T.x) { o.position.set(-T.x + s, T.R, z); o.rotation.z = 0; }
      else if (s < 2 * T.x + h) { const a = (s - 2 * T.x) / T.R; o.position.set(T.x + T.R * Math.sin(a), T.R * Math.cos(a), z); o.rotation.z = -a; }
      else if (s < 4 * T.x + h) { o.position.set(T.x - (s - 2 * T.x - h), -T.R, z); o.rotation.z = Math.PI; }
      else { const a = (s - 4 * T.x - h) / T.R; o.position.set(-T.x - T.R * Math.sin(a), -T.R * Math.cos(a), z); o.rotation.z = Math.PI - a; }
      o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    };
    let last = [NaN, NaN];
    track = (th) => { for (let sd = 0; sd < 2; sd++) { if (th[sd] === last[sd]) continue; last[sd] = th[sd]; const off = -th[sd] * T.R; for (let i = 0; i < n; i++) put(sd * n + i, off + i * Lp / n, sd ? T.z : -T.z); im.instanceMatrix.needsUpdate = true; } };
    track([0, 0]);
  }
  return { root, paint, wheels, track, def: CAR[id] };
}
