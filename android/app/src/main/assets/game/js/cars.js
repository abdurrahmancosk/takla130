// Araç kataloğu: ölçü, kütle, atalet, dişli ve sürüş karakteri. three.js ve arayüzden bağımsızdır.
// Eksenler araç gövdesine göre: +x ileri, +y yukarı, +z sağ. Başlangıç noktası teker mili yüksekliğinde. Birim: metre, kilogram.
import { CP } from './carparams.js';

// kütle, ağırlık merkezi ve atalet tensörü: dolu kutular [kütle, [x,y,z], [yarı ölçüler]] + silindir tekerler
function massProps(parts, wheels, wm, R, hw) {
  const items = parts.map(([m, c, h]) => ({ m, c, I: [m / 3 * (h[1] ** 2 + h[2] ** 2), m / 3 * (h[0] ** 2 + h[2] ** 2), m / 3 * (h[0] ** 2 + h[1] ** 2)] }))
    .concat(wheels.map(c => ({ m: wm, c, I: [wm * (R * R / 4 + hw * hw / 3), wm * (R * R / 4 + hw * hw / 3), wm * R * R / 2] })));
  const mass = items.reduce((s, i) => s + i.m, 0), com = [0, 1, 2].map(k => items.reduce((s, i) => s + i.m * i.c[k], 0) / mass);
  const I = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const it of items) {
    const d = it.c.map((v, k) => v - com[k]), d2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) I[a][b] += (a === b ? it.I[a] + it.m * d2 : 0) - it.m * d[a] * d[b];
  }
  return { mass, com, inertia: I };
}

// ölçülerden fizik parametreleri. x: bir yandaki tekerlerin yerleri (önden arkaya), pts: gövdenin yere değebilecek uç noktaları (|z|, iki yana aynalanır)
function build({ R, hw, x, z, wm, steer, parts, pts, G }) {
  const pos = [-1, 1].flatMap(s => x.map(v => [v, 0, s * z]));
  const m = massProps(parts, pos, wm, R, hw);
  return { ...m, wheelMass: wm, wheelIspin: wm * R * R / 2, axleX: x[0], tireCenterZ: z, tireHalfW: hw, R, oneSided: true,
    wheels: [-1, 1].flatMap(s => x.map((v, i) => [v, s, steer && i === 0 ? 1 : 0])),
    pts: pts.flatMap(([a, b, c]) => c ? [[a, b, -c], [a, b, c]] : [[a, b, 0]]),
    gears: { DENGE: { ratio: G }, TAKLA: { ratio: G * 1.139 }, HIZ: { ratio: G * 0.886 } } };
}

// lvl   : seviye kilidi (1 = baştan açık)
// drive : 'tank' iki yan motorla döner, 'araba' ön tekerler de döner
// hop   : TAKLA düğmesinde yayın verdiği yukarı hız (m/s); yoksa gerçek araç gibi geri darbesiyle takla atar
// hd    : sürüş yardımı çarpanları (R dönüş yarıçapı, rmax en yüksek dönüş hızı, yaw direksiyona tepki çabukluğu, lat yana kaymayı önleme)
// turn  : tam gaz ve tam direksiyonda dönüş yarıçapı (cm, sürüş yardımı Normal; ölçülmüş)
// grip  : asfaltta, gripOff: çimde tutunma çarpanı; kT/zT: lastik/süspansiyon yayı ve sönümü
// pace  : aynı gazla tur süresi (TAKLA-130 = 1); botların temposu buna göre eşitlenir
// cam   : kamera uzaklığı çarpanı, eye: sürücü kamerası [x, y], tag: isim etiketi yüksekliği, pitch: motor sesi perdesi
const DEFS = [
  { id: 'takla', name: 'TAKLA-130', desc: 'Gerçek araç. Çift taraflı: ters dönse de sürmeye devam eder.', lvl: 1, drive: 'tank', pace: 1, cp: CP,
    turn: 56, grip: 1, gripOff: 1, hd: { R: 1, rmax: 1, lat: 1 }, cam: 1, eye: [0.02, 0.05], tag: 0.13, pitch: 1, color: '#b9cf1f' },

  { id: 'buggy', name: 'Buggy', desc: 'Arazi arabası: çimde de tutunur, taklada en yükseğe o zıplar.', lvl: 1, drive: 'araba', steer: 0.5, hop: 2.25, pace: 0.89,
    cp: build({ R: 0.033, hw: 0.0105, x: [0.052, -0.052], z: 0.052, wm: 0.012, steer: true, G: 14.2,
      parts: [[0.075, [-0.004, -0.004, 0], [0.06, 0.012, 0.024]], [0.03, [-0.04, 0.003, 0], [0.016, 0.014, 0.018]], [0.012, [-0.006, 0.03, 0], [0.03, 0.02, 0.02]]],
      pts: [[0.088, -0.004, 0.014], [0.083, 0.01, 0.012], [-0.088, -0.003, 0.016], [-0.06, -0.008, 0.02], [0.012, 0.052, 0.017], [-0.016, 0.054, 0.018], [-0.07, 0.05, 0.034]] }),
    turn: 48, grip: 0.98, gripOff: 1.25, kT: 3200, zT: 0.62, hd: { R: 1, rmax: 1.05, yaw: 0.45, lat: 0.8 }, cam: 1.08, eye: [0.0, 0.062], tag: 0.15, pitch: 1.15, color: '#e2621b' },

  { id: 'canavar', name: 'Canavar', desc: 'Dev tekerler kaldırımı ve rampayı ezip geçer. Ağırdır, rakipleri iter.', lvl: 2, drive: 'araba', steer: 0.48, hop: 2.15, pace: 0.995,
    cp: build({ R: 0.044, hw: 0.0135, x: [0.058, -0.058], z: 0.06, wm: 0.026, steer: true, G: 20.6,
      parts: [[0.13, [0, 0.004, 0], [0.06, 0.01, 0.026]], [0.055, [0, 0.036, 0], [0.08, 0.012, 0.036]], [0.012, [-0.008, 0.07, 0], [0.024, 0.014, 0.032]]],
      pts: [[0.085, 0.032, 0.036], [0.085, 0.056, 0.034], [-0.085, 0.032, 0.036], [-0.085, 0.058, 0.036], [0.01, 0.086, 0.03], [-0.026, 0.086, 0.03]] }),
    turn: 47, grip: 1.02, gripOff: 1.45, kT: 2600, zT: 0.4, hd: { R: 1.08, rmax: 0.95, yaw: 0.28, lat: 0.9 }, cam: 1.32, eye: [0.02, 0.095], tag: 0.19, pitch: 0.62, color: '#7b3fd1' },

  { id: 'retro', name: 'Retro', desc: 'Küçük ve sevimli. Virajı en dar o alır.', lvl: 3, drive: 'araba', steer: 0.58, hop: 2.1, pace: 0.96,
    cp: build({ R: 0.026, hw: 0.0085, x: [0.042, -0.042], z: 0.041, wm: 0.009, steer: true, G: 12.2,
      parts: [[0.09, [0, -0.002, 0], [0.05, 0.01, 0.03]], [0.026, [-0.004, 0.026, 0], [0.034, 0.018, 0.028]]],
      pts: [[0.072, -0.005, 0.03], [0.066, 0.022, 0.03], [-0.072, -0.005, 0.03], [-0.066, 0.023, 0.03], [0.012, 0.053, 0.024], [-0.036, 0.053, 0.024], [0.03, 0.062, 0], [-0.046, 0.062, 0]] }),
    turn: 40, grip: 1, gripOff: 1, kT: 4200, zT: 0.5, hd: { R: 0.84, rmax: 1.15, yaw: 0.8, lat: 1.1 }, cam: 0.98, eye: [0.0, 0.058], tag: 0.14, pitch: 1.05, color: '#18a0a6' },

  { id: 'dozer', name: 'Dozer', desc: 'Paletli ve çok ağır. Olduğu yerde döner, önüne geleni iter.', lvl: 5, drive: 'tank', hop: 1.95, pace: 1.095,
    cp: build({ R: 0.027, hw: 0.0125, x: [0.046, 0, -0.046], z: 0.045, wm: 0.018, G: 13.4,
      parts: [[0.16, [-0.002, 0.004, 0], [0.05, 0.014, 0.03]], [0.03, [-0.02, 0.045, 0], [0.026, 0.026, 0.024]], [0.02, [0.086, 0.016, 0], [0.004, 0.02, 0.056]]],
      pts: [[0.09, -0.002, 0.058], [0.09, 0.036, 0.058], [-0.066, 0.004, 0.02], [0.05, 0.036, 0.02], [0.004, 0.076, 0.024], [-0.046, 0.076, 0.024]] }),
    turn: 56, grip: 1.18, gripOff: 1.5, kT: 4600, zT: 0.7, hd: { R: 0.86, rmax: 1.05, yaw: 1, lat: 1.8 }, cam: 1.22, eye: [0.0, 0.09], tag: 0.18, pitch: 0.5, color: '#f0c419' },

  { id: 'yaris', name: 'Yarışçı', desc: 'En hızlısı. Asfalta yapışır, çimde kayar.', lvl: 7, drive: 'araba', steer: 0.4, hop: 2.1, pace: 0.83,
    cp: build({ R: 0.029, hw: 0.011, x: [0.062, -0.062], z: 0.049, wm: 0.011, steer: true, G: 11.6,
      parts: [[0.11, [-0.006, -0.003, 0], [0.07, 0.01, 0.024]], [0.022, [-0.03, 0.012, 0], [0.03, 0.012, 0.014]]],
      pts: [[0.094, -0.005, 0.034], [0.094, 0.004, 0.01], [-0.085, -0.006, 0.014], [-0.085, 0.034, 0.032], [-0.012, 0.034, 0.006], [0.02, 0.026, 0.01]] }),
    turn: 54, grip: 1.1, gripOff: 0.78, kT: 5600, zT: 0.6, hd: { R: 1.12, rmax: 1, yaw: 0.7, lat: 1.25 }, cam: 1.12, eye: [0.004, 0.045], tag: 0.13, pitch: 1.4, color: '#d6336c' },
];

// türetilmiş ölçüler: çarpışma kutusu, erişim yarıçapı, uzunluk ve genişlik
for (const c of DEFS) {
  const p = c.cp, w = p.wheels || [[p.axleX], [-p.axleX]], z = p.tireCenterZ + p.tireHalfW;
  const xs = [...w.map(v => v[0] + p.R), ...w.map(v => v[0] - p.R), ...(p.pts || []).map(v => v[0])];
  const ys = [p.R, -p.R, ...(p.pts || []).map(v => v[1])], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  c.len = x1 - x0; c.wid = 2 * z; c.hgt = y1 - y0;
  c.half = c.id === 'takla' ? [0.07, 0.034, 0.062] : [(x1 - x0) / 2 - 0.004, (y1 - y0) / 2 - 0.002, z];
  c.mid = c.id === 'takla' ? [0, 0] : [(x0 + x1) / 2, (y0 + y1) / 2];                 // kutunun merkezi (x, y)
  c.reach = c.id === 'takla' ? 0.14 : Math.hypot(Math.max(-x0, x1), Math.max(y1, -y0), z) + 0.045;
  c.far = Math.max(-x0, x1);                                                          // merkezden en uzak uç (ön ya da arka)
  c.steer = c.steer || 0; c.oneSided = !!p.oneSided;
}

// Ölçülen performans (düz yol): dişli DENGE, TAKLA, HIZ x motor 3V tipi, standart, 6V tipi -> [tepe hız km/h, 0–5 km/h s (0: ulaşamaz)].
// android/test/cars.test.mjs bu tabloyu fizikle karşılaştırır; araç değişirse testin verdiği yeni satırı buraya yaz.
export const PERF = {
  takla: [[13,0.22],[10.5,0.27],[5.5,0.85],[11.4,0.21],[9.3,0.27],[4.8,0],[14.6,0.23],[11.8,0.28],[6.1,0.72]],
  buggy: [[13.7,0.19],[11.1,0.23],[5.8,0.63],[12,0.18],[9.8,0.23],[5.1,1.02],[15.4,0.2],[12.4,0.24],[6.5,0.57]],
  canavar: [[12.3,0.31],[9.9,0.39],[5.1,1.68],[10.9,0.29],[8.8,0.38],[4.6,0],[13.8,0.33],[11.1,0.41],[5.7,1.18]],
  retro: [[12.6,0.17],[10.2,0.21],[5.3,0.7],[11.1,0.17],[9,0.21],[4.7,0],[14.2,0.17],[11.5,0.22],[6,0.55]],
  dozer: [[11.6,0.32],[9.4,0.4],[4.8,0],[10.3,0.3],[8.3,0.39],[4.3,0],[13,0.33],[10.5,0.42],[5.4,1.39]],
  yaris: [[14.6,0.2],[11.8,0.25],[6.2,0.62],[12.9,0.19],[10.5,0.23],[5.4,0.74],[16.5,0.22],[13.3,0.26],[6.9,0.58]],
};

export const CARS = DEFS, CAR = Object.fromEntries(DEFS.map(c => [c.id, c]));
export const carOf = (id) => CAR[id] || CAR.takla;
// botların araçları: her pistte başka bir sırayla başlar, aynı yarışta aynı araç tekrarlanmaz
const BOT_CARS = ['buggy', 'canavar', 'retro', 'takla', 'dozer', 'yaris'];
export const botCar = (k, track) => BOT_CARS[(k + track) % BOT_CARS.length];
// Botun gaz çarpanı: farklı araçlar birbirine yakın tempoda gitsin. Oyuncunun aracı hızlıysa botlar da biraz hızlanır (farkın %60'ı kadar).
export const botPace = (bot, player) => Math.min(1.15, bot.pace / (1 + 0.6 * (player.pace - 1)));

// ------------------------------------------------------------------ yaylı takla ve kendini düzeltme
// Tek taraflı araçlar: TAKLA düğmesi yayla zıplatıp havada tam tur döndürür; sırt üstü kalırsa kendi kendine düzelir.
// Dönüş açıyla yönetilir, konum ve düşüş fiziğe bırakılır. Havada bir yere çarparsa denetim bırakılır, fizik sürer.
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qaxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
const ease = (u) => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const touching = (car) => car.S.hit || car.wheelsB.some(w => w.contact);

// head: [x, z] birim vektör (aracın baktığı yön), back: geriye doğru takla
export function startFlip(car, def, head, back) {
  const S = car.S, ground = car.wheelsB.some(w => w.contact), T = ground ? 1.66 * def.hop / 9.81 : 0.36;
  if (ground) S.v[1] = Math.max(S.v[1], 0) * 0.4 + def.hop;
  return { kind: 'flip', t: 0, T, q0: S.q.slice(), ax: [-head[1], head[0]], sg: back ? 1 : -1 };
}
export function startRight(car, def, head) {
  const S = car.S, yaw = Math.atan2(-head[1], head[0]), q1 = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  let d = S.q[0] * q1[0] + S.q[1] * q1[1] + S.q[2] * q1[2] + S.q[3] * q1[3];
  S.mute = true;                                                                         // kendi düzelmesi takla sayılmaz
  S.v[1] = 1.55 + def.len * 2.2;                                          // büyük araç daha yükseğe zıplamalı
  return { kind: 'right', t: 0, T: 1.5 * S.v[1] / 9.81, q0: S.q.slice(), q1: d < 0 ? q1.map(v => -v) : q1 };
}
// her adımda (fizikten önce) çağrılır; bitince null döndürür
export function stepStunt(car, st, h) {
  const S = car.S;
  st.t += h;
  if (st.t > 0.07 && st.t < st.T && touching(car)) return null;                          // bir yere değdi: fiziğe bırak
  if (st.t >= st.T) {
    if (st.kind === 'right') { S.q = st.q1.slice(); S.upSign = 1; }
    S.w = [0, 0, 0]; return null;
  }
  const u = ease(st.t / st.T), du = (ease((st.t + h) / st.T) - u) / h;
  if (st.kind === 'flip') {
    const lv = 1 - ease((st.t / st.T - 0.6) / 0.4);                                      // sonlara doğru yere paralel hale getir
    const a = st.sg * 2 * Math.PI * u, x = st.ax[0], z = st.ax[1], q = qmul(qaxis(x, 0, z, a), st.q0);
    const yaw = Math.atan2(x, z), flat = qmul(qaxis(x, 0, z, a), [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]);
    S.q = slerp(flat, q, lv); S.w = [x * st.sg * 2 * Math.PI * du, 0, z * st.sg * 2 * Math.PI * du];
  } else { S.q = slerp(st.q0, st.q1, u); S.w = [0, 0, 0]; }
  return st;
}
function slerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d *= s;
  let r;
  if (d > 0.9995) r = a.map((x, k) => x + (s * b[k] - x) * t);
  else { const th = Math.acos(d), sa = Math.sin((1 - t) * th) / Math.sin(th), sb = Math.sin(t * th) / Math.sin(th); r = a.map((x, k) => sa * x + sb * s * b[k]); }
  const l = Math.hypot(...r); return r.map(x => x / l);
}
