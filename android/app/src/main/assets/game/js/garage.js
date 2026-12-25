// Garaj ekranı: araç kartları, döner tablada canlı 3B önizleme, performans değerleri, renk, dişli ve motor.
import * as THREE from 'three';
import { CARS, carOf, PERF } from './cars.js';
import { makeCarView } from './render.js';
import { heightAt } from './world.js';
import { levelAt } from './progress.js';
import { L, dec, nf, pct } from './i18n.js';

const $ = (id) => document.getElementById(id);
const GEARS = ['DENGE', 'TAKLA', 'HIZ'], MOTORS3 = ['strong', 'medium', 'weak'];
const SPOT = { x: -2.1, z: -0.4, az: 2.5 };                      // döner tablanın yeri: meydanın yanındaki cadde; az: kameranın baktığı yön

// ctx: { R, W, S, save, seg, locked(id), total(), paint(el), onCar(), onDrive(id), canDrive() }
export function createGarage(ctx) {
  const { R, W, S } = ctx, cam = R.camera;
  let see = S.car, view = null, table = null, yaw = 0, spin = 0.5, tilt = 0.3, y0 = 0, size = 0.2, drag = null;

  function stage(on) {
    if (on && !table) {
      table = new THREE.Group(); y0 = heightAt(W, SPOT.x, SPOT.z);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.149, 0.01, 56), new THREE.MeshStandardMaterial({ color: '#23272d', roughness: 0.55 }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.136, 0.0019, 8, 72), new THREE.MeshStandardMaterial({ color: '#b9cf1f', emissive: '#6f7d10', roughness: 0.5 }));
      disc.position.y = 0.005; disc.receiveShadow = true; ring.rotation.x = Math.PI / 2; ring.position.y = 0.0102; table.add(disc, ring);
      table.position.set(SPOT.x, y0, SPOT.z); R.scene.add(table);
    }
    if (table) table.visible = on;
  }
  function load() {
    unload(); const def = carOf(see); view = makeCarView(R.Q.player, S.color, def.id);
    R.scene.add(view.root); R.scene.add(view.blob); size = 0.55 * Math.hypot(def.len, def.wid) + 0.45 * 0.25;     // küçük araç küçük, büyük araç büyük görünsün
  }
  function unload() { if (!view) return; R.scene.remove(view.root); R.scene.remove(view.blob); view.dispose(); view = null; }

  function cards() {
    const box = $('gCars'); box.innerHTML = '';
    for (const c of CARS) {
      const b = document.createElement('button'), lock = ctx.locked(c.id), on = !lock && c.id === S.car;
      b.className = 'car' + (on ? ' on' : '') + (c.id === see ? ' see' : '') + (lock ? ' lock' : ''); b.setAttribute('aria-pressed', String(on));
      b.innerHTML = `<img src="img/${c.id}.webp" alt="" draggable="false"><b></b>` + (lock ? '<span class="lk"></span>' : on ? '<span class="ok">✓</span>' : '');
      b.querySelector('b').textContent = L(c.name); if (lock) b.querySelector('.lk').textContent = L('Seviye {0}', c.lvl);
      b.onclick = () => pick(c.id); box.appendChild(b);
    }
  }
  function pick(id) {
    if (id !== see) { see = id; load(); }
    if (!ctx.locked(id) && S.car !== id) { S.car = id; ctx.save(); ctx.onCar(); }
    cards(); info(); parts();
  }
  function info() {
    const c = carOf(see), lock = ctx.locked(c.id), num = (v, n = 1) => v.toFixed(n).replace('.', dec());
    $('gName').textContent = L(c.name); $('gDesc').textContent = L(c.desc);
    $('gLock').hidden = !lock; if (lock) $('gLock').textContent = L('{0}. seviyede açılır', c.lvl) + ' · ' + L('{0} puan kaldı', nf(Math.max(0, levelAt(c.lvl) - ctx.total())));
    $('gDrive').hidden = !ctx.canDrive(); $('gDrive').textContent = lock ? L('Deneme sürüşü') : L('Serbest sürüş'); $('gDrive').classList.toggle('pri', !lock);
    const [top, t5] = PERF[c.id][GEARS.indexOf(S.gear) * 3 + MOTORS3.indexOf(S.motor)], easy = c.hop || S.motor !== 'weak';
    const grass = Math.round(Math.min(1, 0.62 / 0.9 * c.grip * c.gripOff) * 100), turn = Math.round(c.turn);
    const rows = [[L('Tepe hız'), top / 16.5, num(top) + ' km/h'], ['<bdi dir="ltr">0–5 km/h</bdi>', t5 ? 0.17 / t5 : 0.04, t5 ? num(t5, 2) + ' s' : L('ulaşamaz')], [L('Dönüş yarıçapı'), 40 / turn, turn + ' cm'],
      [L('Çimde tutunma'), grass / 100, pct(grass)], [L('Ağırlık'), c.cp.mass / 0.32, Math.round(c.cp.mass * 1000) + ' g'], [L('Takla'), easy ? 1 : 0.4, easy ? L('kolay') : L('zor')]];
    $('gStats').innerHTML = rows.map(([n, v, t]) => `<div><span><bdi>${n}</bdi></span><b><bdi dir="ltr">${t}</bdi></b><i class="bar"><i style="width:${Math.max(4, Math.min(100, v * 100)).toFixed(0)}%"></i></i></div>`).join('');
    $('gFlip').textContent = c.hop ? L('TAKLA düğmesi aracı yayla zıplatıp havada tam tur attırır. Ters kalırsa kendi düzelir.') : L('Hızlanırken TAKLA düğmesine bas: motorlar geri vurur, araç takla atar. Ters dönse de gider.');
  }
  function parts() {
    const ratio = (g) => num1(carOf(see).cp.gears[g].ratio), num1 = (v) => v.toFixed(1).replace('.', dec());
    const GN = { DENGE: L('Denge'), TAKLA: L('Takla'), HIZ: L('Hız') }, MN = { strong: L('3V tipi'), medium: L('Standart'), weak: L('6V tipi') };
    ctx.seg($('gGear'), GEARS.map(g => [g, `${GN[g]} ${ratio(g)}:1`]), S.gear, v => { S.gear = v; ctx.save(); info(); });
    ctx.seg($('gMotor'), MOTORS3.map(m => [m, MN[m]]), S.motor, v => { S.motor = v; ctx.save(); info(); });
    $('gGearNote').textContent = L('Takla daha çok tork, Hız daha çok tepe hız verir.');
  }

  const el = $('gView');
  el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY }; try { el.setPointerCapture(e.pointerId); } catch (x) { } });
  el.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; yaw += dx * 0.012; spin = 0; tilt = Math.max(0.06, Math.min(1.1, tilt + dy * 0.006)); });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { drag = null; });
  $('gDrive').onclick = () => ctx.onDrive(see);

  return {
    get see() { return see; },
    open(id) { see = id || (ctx.locked(S.car) ? 'takla' : S.car); stage(true); load(); yaw = 0.75 - SPOT.az; tilt = 0.3;            // önden çapraz görünerek başla
      spin = 0.5; cards(); info(); parts(); ctx.paint($('gColors')); $('gLeft').scrollTop = 0; },
    refresh() { cards(); info(); parts(); },
    color(c) { if (view) view.setColor(c); },
    close() { unload(); stage(false); cam.clearViewOffset(); },
    // her karede: araç döner, kamera sağ paneldeki boş alana ortalanır
    frame(dt) {
      if (!view) return;
      if (!drag) { spin += (0.5 - spin) * Math.min(1, dt * 0.6); yaw += spin * dt; }
      const def = view.def, q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], p = [SPOT.x, y0 + 0.01 + def.cp.R, SPOT.z];
      view.setPose(p, q, [0, 0], 0.32 * (def.steer ? 1 : 0)); view.setBlob(p[0], y0 + 0.0105, p[2], 0.34, yaw);
      const w = window.innerWidth, h = window.innerHeight, r = el.getBoundingClientRect(), a = $('gInfo').getBoundingClientRect(), b = $('gAct').getBoundingClientRect();
      const cx = r.left + r.width / 2, top = a.bottom, bot = b.top, cy = (top + bot) / 2, availH = Math.max(80, bot - top), availW = Math.max(120, r.width);
      cam.fov = 30; const t = 2 * Math.tan(cam.fov * Math.PI / 360), needV = (size * 0.62 + size * Math.sin(tilt) * 0.9) * h / availH, needH = size * 1.32 * h / availW, dist = Math.max(needV, needH) / t;
      const ty = p[1] + (def.hgt / 2 - def.cp.R) * 0.75, ce = Math.cos(tilt) * dist;
      cam.position.set(SPOT.x + Math.cos(SPOT.az) * ce, ty + Math.sin(tilt) * dist, SPOT.z + Math.sin(SPOT.az) * ce); cam.lookAt(SPOT.x, ty, SPOT.z);
      cam.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h); R.followSun(SPOT.x, SPOT.z);
    },
  };
}
