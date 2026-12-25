// Çalıştır: node android/test/cars.test.mjs
// Araç kataloğunu, fiziği ve oyun kurallarını ekransız sınar. three.js gerekmez: görüntü modülünün yerine boş bir taklit yüklenir.
import assert from 'node:assert';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const DIR = new URL('../app/src/main/assets/game/', import.meta.url);
registerHooks({ load(url, ctx, next) {
  if (!url.endsWith('/js/render.js')) return next(url, ctx);
  return { format: 'module', shortCircuit: true, source: "import { carOf } from './cars.js';\nexport const makeCarView = (kind, color, id) => ({ def: carOf(id), root: {}, blob: {}, setPose() {}, setBlob() {}, setColor() {}, dispose() {} });" };
} });
let seed = 1; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // her çalıştırmada aynı sonuç
const { CARS, CAR, PERF, carOf, botCar, botPace, startFlip, startRight, stepStunt } = await import(new URL('js/cars.js', DIR));
const { createCar, MOTORS, halfSpace, boxPoly } = await import(new URL('js/physics.js', DIR));
const { Game } = await import(new URL('js/game.js', DIR));
const { buildWorld } = await import(new URL('js/world.js', DIR));
const T = 1 / 120, FLAT = [halfSpace([0, 1, 0], 0, 0.9)], ids = CARS.map(c => c.id), t0 = performance.now();
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a.toFixed(3)}, beklenen ${b} ± ${tol}`);
const part = (name) => console.log(`✓ ${name} (${((performance.now() - t0) / 1000).toFixed(1)} s)`);

// ------------------------------------------------------------------ katalog
assert.equal(CARS.length, 6); assert.equal(new Set(ids).size, 6); assert.equal(CARS[0].id, 'takla');
assert.ok(CARS.filter(c => c.lvl === 1).length >= 2, 'baştan en az iki araç açık');
for (let i = 1; i < 6; i++) assert.ok(CARS[i].lvl >= CARS[i - 1].lvl, 'seviyeler artan sırada');
assert.equal(carOf('yok').id, 'takla'); assert.equal(carOf(undefined).id, 'takla');            // eski sürümden gelen oyuncu
for (const c of CARS) {
  assert.ok(fs.statSync(new URL(`img/${c.id}.webp`, DIR)).size > 2000, c.id + ' kart görseli');
  assert.equal(PERF[c.id].length, 9);
}
for (const l of ['en', 'es', 'pt', 'fr', 'de', 'ru', 'ar', 'hi', 'zh', 'ja', 'id']) {
  const d = (await import(new URL(`js/lang/${l}.js`, DIR))).default;
  for (const c of CARS) { assert.ok(d[c.desc], `${l}: ${c.id} açıklaması çevrilmemiş`); if (c.id !== 'takla') assert.ok(d[c.name], `${l}: ${c.id} adı çevrilmemiş`); }
}
for (let t = 0; t < 6; t++) assert.equal(new Set([0, 1, 2, 3, 4].map(k => botCar(k, t))).size, 5, 'bir yarışta aynı bot aracı iki kez olmasın');
for (const a of CARS) for (const b of CARS) { const k = botPace(a, b); assert.ok(k > 0.6 && k <= 1.15, `${a.id}/${b.id} bot temposu ${k}`); }
// açıklamalardaki iddialar
const max = (f) => CARS.reduce((a, b) => f(b) > f(a) ? b : a).id;
for (let i = 0; i < 9; i++) assert.equal(max(c => PERF[c.id][i][0]), 'yaris', 'en hızlısı Yarışçı');
assert.equal(max(c => -c.turn), 'retro', 'virajı en dar Retro alır');
assert.deepEqual(CARS.slice().sort((a, b) => b.cp.mass - a.cp.mass).slice(0, 2).map(c => c.id), ['dozer', 'canavar'], 'en ağırlar');
assert.ok(CAR.yaris.grip * CAR.yaris.gripOff < 0.9 && CAR.buggy.grip * CAR.buggy.gripOff > 1.1, 'çimde tutunma');
part('katalog');

// ------------------------------------------------------------------ fizik
const mk = (c, gear = 'DENGE', motor = 'medium') => { const k = createCar(c.cp, { motor: MOTORS[motor], G: c.cp.gears[gear].ratio, mu: 0.9, Imax: 2.5, zB: 0.45, h: 1 / 1600, kT: c.kT, zT: c.zT, grip: c.grip }); k.setWorld(FLAT); return k; };
const speed = (k) => Math.hypot(k.S.v[0], k.S.v[2]);
const fwd = (q) => { const [x, y, z, w] = q, a = [1 - 2 * (y * y + z * z), 2 * (x * z - w * y)], l = Math.hypot(...a); return [a[0] / l, a[1] / l]; };
const rise = {};
for (const c of CARS) {
  // kendi halinde bırakılınca oturur, kaymaz
  const k = mk(c); for (let i = 0; i < 120; i++) k.step(T, 0, 0);
  assert.ok(speed(k) < 0.02 && k.S.upY > 0.99 && Math.hypot(k.S.p[0], k.S.p[2]) < 0.01, c.id + ' yerinde durmuyor');
  // garajdaki değerler fizikle aynı mı
  const row = [];
  for (const g of ['DENGE', 'TAKLA', 'HIZ']) for (const m of ['strong', 'medium', 'weak']) {
    const k = mk(c, g, m); for (let i = 0; i < 60; i++) k.step(T, 0, 0);
    let t5 = 0, v = 0; for (let i = 0; i < 1200; i++) { k.step(T, 1, 1); const n = speed(k) * 3.6; if (!t5 && n >= 5) t5 = (i + 1) / 120; if (i > 360 && n - v < 0.0004) { v = n; break; } v = n; }
    row.push([+v.toFixed(1), +t5.toFixed(2)]);
  }
  const bad = row.findIndex(([v, t], i) => Math.abs(v - PERF[c.id][i][0]) > 0.11 || Math.abs(t - PERF[c.id][i][1]) > 0.021);
  assert.equal(bad, -1, `PERF tablosu eski; cars.js içine yaz →  ${c.id}: ${JSON.stringify(row)},`);
  if (!c.hop) continue;
  // yaylı takla: tam bir tur, aynı yöne iner, tekerlerin üstünde kalır (dururken, giderken, geri takla)
  for (const [cmd, yaw, back] of [[0, 0, false], [0, 1, true], [1, 2, false], [1, 4, false], [1, 0.5, true]]) {
    const k = mk(c); k.reset([0, 0.002, 0], yaw); for (let i = 0; i < 180; i++) k.step(T, cmd, cmd);
    const h = fwd(k.S.q), y0 = k.S.p[1]; let st = startFlip(k, c, h, back), top = 0;
    for (let i = 0; i < 120; i++) { if (st) st = stepStunt(k, st, T); k.step(T, cmd, cmd); top = Math.max(top, k.S.p[1] - y0); }
    const f = fwd(k.S.q), what = `${c.id} takla (gaz ${cmd}, yön ${yaw}${back ? ', geri' : ''})`;
    assert.equal(k.S.flips, 1, what + ' sayısı'); assert.ok(k.S.upY > 0.98, what + ' ters kaldı'); assert.ok(f[0] * h[0] + f[1] * h[1] > 0.98, what + ' yön değiştirdi');
    rise[c.id] = Math.max(rise[c.id] || 0, top);
  }
  // sırt üstü ya da yan kalınca kendi düzelir ve bu takla sayılmaz
  for (const [ax, ang] of [[[1, 0, 0], Math.PI], [[0, 0, 1], Math.PI], [[1, 0, 0], Math.PI / 2], [[1, 0, 0], -Math.PI / 2]]) {
    const k = mk(c), s = Math.sin(ang / 2); k.S.q = [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; k.S.p[1] = 0.13; k.S.upSign = Math.abs(ang) > 2 ? -1 : 1;
    for (let i = 0; i < 120; i++) k.step(T, 0, 0); k.S.flips = 0;
    let st = startRight(k, c, [1, 0]); for (let i = 0; i < 180; i++) { if (st) st = stepStunt(k, st, T); k.step(T, 0, 0); }
    assert.ok(k.S.upY > 0.98, c.id + ' kendini düzeltemedi'); assert.equal(k.S.flips, 0, c.id + ' düzelmesi takla sayıldı');
  }
}
assert.equal(Object.entries(rise).sort((a, b) => b[1] - a[1])[0][0], 'buggy', 'taklada en yükseğe Buggy zıplar ' + JSON.stringify(rise));
part('fizik');

// ------------------------------------------------------------------ oyun
const W = buildWorld(), OPEN = { ...W, spawns: [{ x: 0, z: 0, yaw: 0 }], query: (x, z, r, o) => { o.length = 0; return o; }, surfaceMu: () => 0.9 };   // OPEN: engelsiz düz zemin
function game(car, world = W, set = {}) {
  const g = new Game({ R: { scene: { add() {}, remove() {} }, Q: { player: 'proc', others: 'proc' }, camera: {} }, W: world, net: null, settings: { name: 'P', color: '#fff', motor: 'medium', gear: 'DENGE', assist: 'normal', autoReset: true, ...set },
    hud: { toast() {}, lap() {}, wrong() {}, finished() {}, results() {} }, audio: { finish() {} }, buildDecor: () => ({}), myCar: () => car, onKnock() {}, onImpact() {} });
  const r = g.respawn.bind(g); g.saved = 0; g.respawn = (d) => { g.saved++; r(d); }; return g;
}
for (const c of CARS) {
  // tam gaz, tam direksiyon: dönüş yarıçapı garajda yazan kadar
  const g = game(c.id, OPEN); g.startFree(); const S = g.player.car.S, run = (n, thr, st) => { for (let i = 0; i < n; i++) g.tick(T, { thr, st }); };
  run(144, 1, 0); run(240, 1, 1); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < 240; i++) { g.tick(T, { thr: 1, st: 1 }); x0 = Math.min(x0, S.p[0]); x1 = Math.max(x1, S.p[0]); z0 = Math.min(z0, S.p[2]); z1 = Math.max(z1, S.p[2]); }
  near((x1 - x0 + z1 - z0) * 25, c.turn, 2, `${c.id} dönüş yarıçapı (cm)`); assert.ok(S.upY > 0.9, c.id + ' virajda devrildi');
}
{ // Dozer olduğu yerde döner: 2 saniyede bir tur atarken 3 cm'den fazla kaymaz
  const g = game('dozer', OPEN); g.startFree(); const S = g.player.car.S; let far = 0, turned = 0;
  for (let i = 0; i < 240; i++) { g.tick(T, { thr: 0, st: 1 }); far = Math.max(far, Math.hypot(S.p[0], S.p[2])); turned += Math.abs(S.w[1]) * T; }
  assert.ok(far < 0.03 && turned > 5.5, `Dozer yerinde dönemiyor (${(far * 100).toFixed(0)} cm kaydı, ${turned.toFixed(1)} rad döndü)`);
}
part('dönüşler');

// botlar: her araç pisti takılmadan bitirir, tempo katsayısı (pace) ölçülen tur süresine uyar
const lap = {};
for (const c of CARS) {
  const g = game('takla'); g.startRace({ track: 0, laps: 2, bots: 1, diff: 'zor', online: false, same: true, car: c.id, startLocal: performance.now() - 1 });
  const P = g.player, B = g.drivers[1]; g.humanBest = () => null; P.r.fin = 1e-9; g.drivers = [B]; Object.defineProperty(g, 'player', { value: P });
  assert.equal(B.def.id, c.id); for (let n = 0; n < 120 * 90 && !B.r.fin; n++) g.tick(T, { thr: 0, st: 0 });
  assert.ok(B.r.fin, c.id + ' botu yarışı bitiremedi'); assert.equal(g.saved, 0, c.id + ' botu takıldı'); lap[c.id] = B.r.fin / 2;
}
for (const c of CARS) near(lap[c.id] / lap.takla, c.pace, 0.05, c.id + ' temposu');
console.log('  tur süreleri:', Object.entries(lap).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); part('botlar');

// çarpışma: burun buruna itişmede ağır araç hafifi iter
const push = (a, b) => {
  const g = game(a, OPEN, { assist: 'kapali' }); g.startFree(); const A = g.player, B = g.makeDriver({ id: 'b', name: 'B', color: '#fff', isBot: true, motor: 'medium', gear: 'DENGE', view: 'proc', model: b });
  g.drivers.push(B); g.botDrive = () => [1, 0]; g.watchdog = () => {}; g.place(A, -0.12, 0, 0); g.place(B, 0.12, 0, Math.PI);
  for (let i = 0; i < 300; i++) g.tick(T, { thr: 1, st: 0 }); return (A.car.S.p[0] + B.car.S.p[0]) / 2;
};
for (const big of ['dozer', 'canavar']) for (const small of ['takla', 'buggy', 'retro', 'yaris']) { const d = push(big, small), e = push(small, big); assert.ok(d > 0.05 && e < -0.05, `${big} ${small} aracını itemedi (${d.toFixed(2)} / ${e.toFixed(2)})`); }
part('çarpışma');

// kaldırım: her araç duruştan çıkar. Duvar: burnu dayalıyken direksiyonla kurtulur
const solid = (c, h, kind) => { const b = boxPoly(c, h, 0, kind === 'curb' ? 0.9 : 0.4, kind); return { ...OPEN, query: (x, z, r, o) => { o.length = 0; o.push(b); return o; } }; };
for (const c of CARS) {
  for (const deg of [0, 30, 60]) {
    const g = game(c.id, solid([1, 0.01, 0], [0.8, 0.01, 3], 'curb')); g.startFree(); const S = g.player.car.S; g.place(g.player, 0.19 - c.far, 0, deg * Math.PI / 180);
    let t = 0; for (; t < 3 && S.p[0] < 0.2 + c.far; t += T) g.tick(T, { thr: 1, st: 0 }); assert.ok(t < 1.5, `${c.id} ${deg}° ile kaldırıma çıkamadı (${t.toFixed(1)} s)`);
  }
  const g = game(c.id, solid([1.5, 0.5, 0], [0.5, 0.5, 6], 'building')); g.startFree(); const S = g.player.car.S; g.place(g.player, 0.95 - c.far, 0, 0);
  for (let i = 0; i < 90; i++) g.tick(T, { thr: 1, st: 0 }); const x = S.p[0], z = S.p[2]; let t = 0; for (; t < 4 && Math.hypot(S.p[0] - x, S.p[2] - z) < 0.4; t += T) g.tick(T, { thr: 1, st: 1 });
  assert.ok(t < 2.5, `${c.id} duvardan dönemedi (${t.toFixed(1)} s)`);
}
part('kaldırım ve duvar');

// şehirde rastgele sürüş ve sık takla: sayılar bozulmaz, araç hiçbir yerde uzun süre sıkışmaz ya da ters kalmaz (sürücü takılınca geri alır)
for (const c of CARS) {
  const g = game(c.id); g.startFree(); const S = g.player.car.S; let thr = 1, st = 0, rev = 0, down = 0, worst = 0, dist = 0, px = 0, pz = 0, ax = 0, az = 0, still = 0, stuck = 0;
  for (let i = 0; i < 120 * 40; i++) {
    if (i % 90 === 0 && rev <= 0) { thr = 0.7 + Math.random() * 0.3; st = Math.random() < 0.45 ? 0 : Math.random() * 2 - 1; }
    if (i % 72 === 0) { if (i && rev <= 0 && Math.hypot(S.p[0] - px, S.p[2] - pz) < 0.03) { rev = 0.7; thr = -0.9; st = Math.random() < 0.5 ? -1 : 1; } px = S.p[0]; pz = S.p[2]; }
    if (rev > 0 && (rev -= T) <= 0) { thr = 0.9; st = -st; }
    g.tick(T, { thr, st, flip: i % 600 === 300 }); dist += speed({ S }) * T;
    assert.ok([...S.p, ...S.q, ...S.v].every(Number.isFinite), c.id + ' sayılar bozuldu');
    down = S.upY < 0.3 ? down + T : 0; worst = Math.max(worst, down);
    if (Math.hypot(S.p[0] - ax, S.p[2] - az) > 0.15) { ax = S.p[0]; az = S.p[2]; still = 0; } else stuck = Math.max(stuck, still += T);
  }
  assert.ok(dist > 15 && stuck < 12, `${c.id} takılıp kaldı (yol ${dist.toFixed(0)} m, aynı yerde ${stuck.toFixed(1)} s)`); if (c.oneSided) assert.ok(worst < 3, `${c.id} ${worst.toFixed(1)} s ters kaldı`);
}
part('rastgele sürüş');

// araç bir binanın içinde kalırsa ya da sayılar taşarsa oyun durmaz, araç yola geri konur; yanındaki araç etkilenmez
for (const c of CARS) {
  const g = game(c.id); g.startFree(); const S = g.player.car.S, B = g.makeDriver({ id: 'b', name: 'B', color: '#fff', isBot: true, motor: 'medium', gear: 'DENGE', view: 'proc', model: 'buggy' });
  const fine = () => [...S.p, ...S.q, ...S.v, ...S.w, ...B.car.S.p, ...B.car.S.v].every(Number.isFinite) && Math.max(Math.abs(S.p[0]), Math.abs(S.p[2])) < 15 && S.p[1] > -1 && S.p[1] < 7;
  g.drivers.push(B); g.botDrive = () => [0, 0]; const homes = []; W.query(0, 0, 20, homes);
  for (const b of homes.filter(b => b.kind === 'building').slice(0, 12)) for (const f of [0, 0.6, 0.95]) {
    g.place(g.player, b.center[0] + b.half[0] * f, b.center[2], 0.3); for (let i = 0; i < 90; i++) { g.tick(T, { thr: 1, st: 0.2 }); assert.ok(fine(), `${c.id} binanın içinde sayılar bozuldu`); }
  }
  for (const bad of [() => { S.p[0] = NaN; }, () => { S.v[1] = Infinity; }, () => { S.w[2] = 1e200; }, () => { S.q[3] = NaN; }]) {
    g.place(g.player, 0, 0, 0); g.place(B, 0.2, 0, 0); g.tick(T, { thr: 0, st: 0 }); bad(); for (let i = 0; i < 30; i++) g.tick(T, { thr: 1, st: 0 }); assert.ok(fine(), c.id + ' bozuk sayıdan kurtulamadı');
  }
}
part('taşma koruması');
console.log('TÜM ARAÇ TESTLERİ GEÇTİ');
