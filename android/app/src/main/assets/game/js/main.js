// TAKLA-130 oyunu: menüler, oyun döngüsü, kamera, gösterge, mini harita, ağ olayları.
import * as THREE from 'three';
import { buildWorld, TRACKS, heightAt } from './world.js';
import { createRenderer, buildCity, buildTrackDecor, loadCarModels, makeCarView, autoQuality, QUALITY, knock, updateFlying } from './render.js';
import { Game, DIFF, quatFwd, quatUp } from './game.js';
import { Net } from './net.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { ads } from './ads.js';
import { Score, periods, left } from './score.js';
import { games } from './games.js';
import { CARS, carOf } from './cars.js';
import { level, UNLOCKS, MEDALS, medal, bestMedal, target } from './progress.js';
import { store } from './store.js';
import { createGarage } from './garage.js';
import { L, LANGS, setLang, detect, nf, dec, fmt } from './i18n.js';

const $ = (id) => document.getElementById(id);
const native = window.TaklaLan || null;
const COLORS = ['#b9cf1f', '#2b47c4', '#e2621b', '#d6336c', '#18a0a6', '#7b3fd1', '#f0c419', '#eceff1'];

// ------------------------------------------------------------------ ayarlar (cihazda saklanır)
const DEF = { name: '', color: COLORS[0], quality: 'oto', fps: 60, cam: 'takip', controls: 'iki', assist: 'normal', tiltMax: 24, tiltInvert: false, autoReset: true, steerGain: 0.85, expo: 1.35,
  sound: true, volume: 0.7, vib: true, car: 'takla', gear: 'DENGE', motor: 'medium', rTrack: 0, rLaps: 3, rBots: 3, rDiff: 'orta', oTrack: 0, oLaps: 3, oBots: 2, oDiff: 'orta', best: {} };
const S = (() => { let s = {}; try { s = JSON.parse(localStorage.getItem('takla130') || '{}'); } catch (e) { } return { ...DEF, ...s }; })();
if (!S.name) S.name = 'Pilot' + Math.floor(10 + Math.random() * 89);
const save = () => { try { localStorage.setItem('takla130', JSON.stringify(S)); } catch (e) { } };
save();
const score = new Score();

// ------------------------------------------------------------------ kurulum
const AQ = autoQuality();
// kabuk, çizim süreci bellekten düşünce oyunu ?hafif=1 ile yeniden açar: en düşük grafikle başla
const qk = location.search.includes('hafif=1') ? 'dusuk' : S.quality === 'oto' ? AQ.q : S.quality;
const R = createRenderer($('gl'), qk);
const W = buildWorld();
buildCity(R.scene, W, R.Q);
// seçili araç; kilidi henüz açılmadıysa (ör. veriler silindi) TAKLA-130. trial: garajdaki deneme sürüşü
let trial = null;
const locked = (id) => level(score.view.total).n < carOf(id).lvl;
const myCar = () => trial || (locked(S.car) ? 'takla' : carOf(S.car).id);
const profile = () => ({ name: S.name, color: S.color, car: myCar() });
const net = new Net(profile());
const audio = new Audio(S);
const input = new Input($('ctl'), S);
input.bindButton('bFlip', 'flip'); input.bindButton('bReset', 'reset'); input.bindButton('bCam', 'cam');
const vib = (ms) => { if (!S.vib) return; try { if (native && native.vibrate) native.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } };

let toastT = 0;
const hud = {
  toast(t, ms = 1200) { const el = $('toast'); el.textContent = L(t); el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms); },
  lap(n, of, lt, best) { $('hLast').textContent = fmt(lt); $('hBest').textContent = fmt(best); $('lapInfo').hidden = false; if (n < of) this.toast(n === of - 1 ? 'SON TUR!' : L('TUR {0}', n + 1)); },
  wrong(on) { $('wrongWrap').hidden = !on; },
  finished(t, best) { this.toast(L('BİTTİ! {0}', fmt(t)), 2500); vib(120); lastRecord = saveBest(t, best); },
  results(list) { showResults(list); },
};
const game = new Game({ R, W, net, settings: S, hud, audio, buildDecor: (tr) => buildTrackDecor(R.scene, tr),
  myCar, onHop: () => { audio.spring(); vib(18); },
  onKnock: (c, v, d) => { knock(W, c, v); if (d === game.player) { audio.bump(0.35); vib(15); } },
  onImpact: (d, a, kind) => { if (d === game.player) { audio.bump(Math.min(1, a / 2)); if (a > 1) vib(Math.min(70, 20 + a * 15)); if (kind === 'building' || kind === 'wall') { if (a > 1.1) hud.toast('ÇARPTI!', 700); } } },
});

let lastRecord = null;
function saveBest(t, best) {           // önceki rekor kırıldıysa { key } döndürür (ilk rekor sayılmaz)
  if (!game.race || game.race.online) return null;
  const k = game.race.tr.id + '_' + game.race.laps, b = S.best[k] || {};
  const broke = !!(b.total && t < b.total);
  if (!b.total || t < b.total) b.total = t; if (best && (!b.lap || best < b.lap)) b.lap = best;
  S.best[k] = b; save();
  return broke ? { key: k } : null;
}

// ------------------------------------------------------------------ ekranlar
const screens = ['sMenu', 'sRace', 'sLobby', 'sRoom', 'sGarage', 'sSettings', 'sRank', 'sPause', 'sResults'];
let state = 'menu', returnTo = 'sMenu';
const AD_SCREENS = new Set(['sMenu', 'sRace', 'sLobby', 'sRoom', 'sGarage', 'sSettings', 'sRank']);   // banner yalnızca menülerde
function show(id, arg) { const was = !$('sGarage').hidden; for (const s of screens) $(s).hidden = s !== id; if (was && id !== 'sGarage') garage.close(); if (id) refresh[id]?.(arg); ads.banner(AD_SCREENS.has(id)); }
function playing(on) {
  for (const id of ['hud', 'ctl', 'actions', 'stickL', 'stickR']) $(id).hidden = !on;
  $('hintL').hidden = $('hintR').hidden = !on || S.controls === 'tek';
  $('hintR').textContent = L(S.controls === 'egim' ? 'telefonu sağa / sola yatır' : 'sağ yarı: sağa / sola');
  $('stickR').style.visibility = S.controls === 'egim' ? 'hidden' : '';
  if (!on) { input.releaseAll(); audio.silence(); $('countWrap').hidden = true; $('wrongWrap').hidden = true; }
}
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => show(returnTo)));
const seg = (el, items, cur, onPick) => {
  el.innerHTML = '';
  for (const [v, label] of items) {
    const b = document.createElement('button'); b.textContent = label; b.className = String(v) === String(cur) ? 'on' : '';
    b.onclick = () => { onPick(v); [...el.children].forEach(x => x.classList.toggle('on', x === b)); }; el.appendChild(b);
  }
};

// ana menü
$('pName').value = S.name;
$('pName').addEventListener('input', () => { S.name = $('pName').value.trim().slice(0, 14) || 'Pilot'; net.setProfile(profile()); save(); });
function paintColors(pc = $('pColors')) {
  const lv = level(score.view.total).n; pc.innerHTML = '';
  for (const [c, need] of [...COLORS.map(c => [c, 1]), ...UNLOCKS]) { const b = document.createElement('button'), lock = lv < need && c !== S.color; b.className = 'sw' + (c === S.color ? ' on' : '') + (lock ? ' lock' : ''); b.style.background = c; b.setAttribute('aria-label', L('Renk') + ' ' + c);
  if (lock) b.textContent = need;
  b.onclick = () => { if (lock) { hud.toast(L('Bu renk {0}. seviyede açılır', need), 1500); return; } S.color = c; save(); net.setProfile(profile()); garage.color(c); [...pc.children].forEach(x => x.classList.toggle('on', x === b)); }; pc.appendChild(b); }
}
$('goFree').onclick = () => { trial = null; startFree(); };
$('goRace').onclick = () => { returnTo = 'sMenu'; show('sRace'); };
$('goLobby').onclick = () => { returnTo = 'sMenu'; net.mode = 'menu'; show('sLobby'); };
$('goGarage').onclick = () => openGarage('sMenu');
$('goSettings').onclick = () => { returnTo = 'sMenu'; show('sSettings'); };
$('goRank').onclick = () => { returnTo = 'sMenu'; show('sRank'); };

const refresh = {};
refresh.sMenu = () => { updateStatus(); menuPoints(); paintColors(); $('goNew').hidden = !!S.garSeen; };
const missionText = (m) => L(m.t, ...(m.id === 'track' ? [L(W.tracks.find(t => t.id === m.track).name)] : m.a || []));
function menuProgress() {
  const lv = level(score.view.total);
  $('lvN').textContent = L('Seviye {0}', lv.n); $('lvBar').style.width = Math.round(lv.frac * 100) + '%'; $('lvNeed').textContent = L('{0} puan kaldı', nf(lv.need));
  $('misList').innerHTML = '';
  for (const m of score.missions()) {
    const d = document.createElement('div'); d.className = 'mis' + (m.done ? ' done' : ''); d.innerHTML = '<span></span><b></b><i></i>';
    d.querySelector('span').textContent = missionText(m); d.querySelector('b').textContent = m.done ? '✓' : (m.n > 1 ? `${nf(m.p)}/${nf(m.n)} · ` : '') + '+' + m.v;
    d.querySelector('i').style.width = Math.round(m.p / m.n * 100) + '%'; $('misList').appendChild(d);
  }
}
function menuPoints() { menuProgress(); const v = score.view; $('goRankNote').textContent = v.day ? L('Bugün {0} puan · bu ay {1}', nf(v.day), nf(v.month)) : L('Günlük · haftalık · aylık'); }
function updateStatus() {
  const inf = net.info(), others = [...net.peers.values()].filter(p => !p.bot).length;
  const where = net.tr.kind === 'wifi' ? (inf.ip ? `Wi-Fi: ${inf.ip}` : L('Wi-Fi bağlı değil')) : L('Tarayıcı modu (aynı tarayıcıdaki sekmeler)');
  const txt = L('{0} · ağda <b>{1}</b> oyuncu görünüyor', where, others);
  $('netStatus').innerHTML = txt; $('lobbyStatus').innerHTML = txt + ` · ${L('cihaz GPU')}: ${AQ.gpu.slice(0, 40) || '?'}`;
}

// yarış kurulumu
function trackThumb(cv, tr) {
  const c = cv.getContext('2d'), w = cv.width = 168, h = cv.height = 112; c.clearRect(0, 0, w, h);
  const xs = tr.path.map(p => p[0]), zs = tr.path.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), sc = Math.min((w - 20) / (x1 - x0), (h - 14) / (z1 - z0));
  c.strokeStyle = '#b9cf1f'; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath();
  tr.path.forEach((p, i) => { const X = w / 2 + (p[0] - (x0 + x1) / 2) * sc, Y = h / 2 + (p[1] - (z0 + z1) / 2) * sc; i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.stroke();
}
refresh.sRace = () => {
  carButton($('rCar'), 'sRace');
  const tc = $('trackCards'); tc.innerHTML = '';
  W.tracks.forEach((tr, i) => {
    const b = document.createElement('button'); b.className = 'track' + (i === S.rTrack ? ' on' : '');
    const best = S.best[tr.id + '_' + S.rLaps], md = bestMedal(tr.id, S.best), nx = medal(tr.id, S.rLaps, best && best.total);
    const goal = nx === 0 ? '' : (() => { const k = nx < 0 ? 2 : nx - 1; return `${L(MEDALS[k])}: ${fmt(target(tr.id, S.rLaps, k))}`; })();
    b.innerHTML = `<b>${md >= 0 ? `<i class="md m${md}"></i>` : ''}${L(tr.name)}</b><canvas></canvas><span class="note">${L(tr.desc)} · <bdi dir="ltr">${tr.len.toFixed(0)} m</bdi>${best && best.total ? ' · ' + L('rekor') + ' ' + fmt(best.total) : ''}${goal ? `<br><em>${goal}</em>` : ''}</span>`;
    trackThumb(b.querySelector('canvas'), tr);
    b.onclick = () => { S.rTrack = i; save(); refresh.sRace(); }; tc.appendChild(b);
  });
  seg($('rLaps'), [[1, '1'], [2, '2'], [3, '3'], [5, '5']], S.rLaps, v => { S.rLaps = v; save(); refresh.sRace(); });
  seg($('rBots'), [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']], S.rBots, v => { S.rBots = v; save(); });
  seg($('rDiff'), Object.entries(DIFF).map(([k, d]) => [k, L(d.name)]), S.rDiff, v => { S.rDiff = v; save(); });
};
$('rStart').onclick = () => startRace({ track: S.rTrack, laps: S.rLaps, bots: S.rBots, diff: S.rDiff, online: false, startLocal: performance.now() + 3500 });

// ------------------------------------------------------------------ garaj
const garage = createGarage({ R, W, S, save, seg, locked, total: () => score.view.total, paint: (el) => paintColors(el),
  canDrive: () => state === 'menu' && !net.room,
  onCar: () => { net.setProfile(profile()); if (net.room && net.hosting) { net.room.car = myCar(); net.pushRoom(); } },
  onDrive: (id) => { trial = locked(id) ? id : null; net.setProfile(profile()); startFree(); if (trial) hud.toast(L('Deneme sürüşü: {0}', L(carOf(id).name)), 1800); } });
let garFrom = 'sMenu';
function openGarage(from, id) { garFrom = from; if (!S.garSeen) { S.garSeen = 1; save(); } show('sGarage', id); }
refresh.sGarage = (id) => garage.open(id);
const closeGarage = () => show(garFrom);
$('gBack').onclick = closeGarage;
// kurulum ekranlarındaki "aracım" düğmesi
function carButton(el, from) { const c = carOf(myCar()); el.innerHTML = '<img src="img/' + c.id + '.webp" alt=""><span></span>'; el.querySelector('span').textContent = L(c.name); el.setAttribute('aria-label', L('Araç') + ': ' + L(c.name)); el.onclick = () => openGarage(from); }

// ayarlar
refresh.sSettings = () => {
  seg($('sLang'), LANGS, S.lang, async v => { S.lang = v; save(); await setLang(v); refresh.sSettings(); menuPoints(); updateStatus(); });
  $('sPrivOpt').hidden = !ads.privacyRequired();
  seg($('sQual'), [['oto', L('Otomatik')], ['dusuk', L('Düşük')], ['orta', L('Orta')], ['yuksek', L('Yüksek')]], S.quality, v => { S.quality = v; save(); $('sQualNote').textContent = L('Yeni grafik ayarı için oyun yeniden yükleniyor…'); setTimeout(() => location.reload(), 600); });
  $('sQualNote').textContent = L('Şu an: {0}. Kare hızı düşerse çözünürlük kendiliğinden azalır.', L(QUALITY[qk].label) + (S.quality === 'oto' ? ' (' + L('otomatik') + ')' : ''));
  seg($('sFps'), [[30, '30'], [60, '60']], S.fps, v => { S.fps = v; save(); });
  seg($('sCam'), [['takip', L('Takip')], ['uzak', L('Uzak')], ['ust', L('Üstten')], ['surucu', L('Sürücü')]], S.cam, v => { S.cam = v; save(); });
  seg($('sCtl'), [['iki', L('İki çubuk (kumanda gibi)')], ['tek', L('Tek çubuk')], ['egim', L('Eğerek dön')]], S.controls, v => { S.controls = v; save(); $('tiltBox').hidden = v !== 'egim'; input.calibrate(); });
  $('tiltBox').hidden = S.controls !== 'egim';
  const AN = { kapali: 'Gerçek araç: yüksek hızda dönüş zor.', normal: 'Önerilen: yüksek hızda keskin döner, kaymaz.', guclu: 'En kolay: dar virajlar, en çok tutunma.' };
  seg($('sAssist'), [['kapali', L('Kapalı')], ['normal', L('Normal')], ['guclu', L('Güçlü')]], S.assist, v => { S.assist = v; save(); $('sAssistNote').textContent = L(AN[v]); });
  $('sAssistNote').textContent = L(AN[S.assist] || '');
  $('sTiltInv').checked = !!S.tiltInvert; $('sTiltInv').onchange = () => { S.tiltInvert = $('sTiltInv').checked; save(); };
  $('sTiltMax').value = S.tiltMax; $('sTiltMax').oninput = () => { S.tiltMax = +$('sTiltMax').value; save(); };
  $('sTiltZero').onclick = () => { input.calibrate(); hud.toast('Eğim ortalandı', 900); };
  const ck = (id, k, after) => { const e = $(id); e.checked = !!S[k]; e.onchange = () => { S[k] = e.checked; save(); after && after(); }; };
  ck('sAutoReset', 'autoReset'); ck('sSound', 'sound', () => audio.setEnabled()); ck('sVib', 'vib');
  const rg = (id, k, after) => { const e = $(id); e.value = S[k]; e.oninput = () => { S[k] = +e.value; save(); after && after(); }; };
  rg('sSteer', 'steerGain'); rg('sExpo', 'expo'); rg('sVol', 'volume', () => audio.setEnabled());
};
$('sPrivOpt').onclick = () => ads.privacyOptions();
$('sPrivPol').onclick = () => ads.privacyPolicy();
window.onAdsState = () => { if (!$('sSettings').hidden) refresh.sSettings(); };
$('sDefaults').onclick = () => { const keep = { name: S.name, color: S.color, best: S.best, lang: S.lang, tut: S.tut, car: S.car, garSeen: S.garSeen }; Object.assign(S, DEF, keep); save(); refresh.sSettings(); audio.setEnabled(); };

// ------------------------------------------------------------------ çok oyunculu lobi
refresh.sLobby = () => {
  updateStatus(); carButton($('oCar'), 'sLobby'); $('oSameT').textContent = L('Herkes aynı araç: {0} (DENGE, standart motor)', L(carOf(myCar()).name));
  const peers = [...net.peers.values()].filter(p => !p.bot);
  const MODE = { menu: L('menüde'), free: L('serbest sürüşte'), lobby: L('odada'), race: L('yarışta') };
  $('peerList').innerHTML = peers.length ? '' : '<div class="empty">' + L('Henüz kimse görünmüyor. Diğer cihazlarda oyunu açın.') + '</div>';
  for (const p of peers) { const d = document.createElement('div'); d.className = 'item'; d.innerHTML = `<i class="dot"></i><span class="grow"></span><span class="meta"></span>`;
    d.querySelector('.dot').style.background = p.color; d.querySelector('.grow').textContent = p.name; d.querySelector('.meta').textContent = L(carOf(p.garage).name) + ' · ' + (MODE[p.mode] || ''); $('peerList').appendChild(d); }
  const rooms = peers.filter(p => p.host);
  $('roomList').innerHTML = rooms.length ? '' : '<div class="empty">' + L('Açık oda yok. Sağdan bir oda kurabilirsin.') + '</div>';
  for (const p of rooms) {
    const d = document.createElement('div'); d.className = 'item';
    const tr = W.tracks[p.host.tr] || W.tracks[0], open = p.host.st === 'wait';
    d.innerHTML = `<i class="dot"></i><span class="grow"></span><span class="meta"></span><button class="btn sm pri">${L('Katıl')}</button>`;
    d.querySelector('.dot').style.background = p.color; d.querySelector('.grow').textContent = p.name + ' · ' + L(tr.name);
    d.querySelector('.meta').textContent = L('{0} kişi · {1} tur', p.host.n, p.host.laps) + (open ? '' : ' · ' + L('yarışta'));
    const b = d.querySelector('button'); b.disabled = !open; b.onclick = () => { if (net.joinRoom(p.id)) { show('sRoom'); } };
    $('roomList').appendChild(d);
  }
  seg($('oTrack'), W.tracks.map((t, i) => [i, L(t.name)]), S.oTrack, v => { S.oTrack = v; save(); });
  seg($('oLaps'), [[1, '1'], [2, '2'], [3, '3'], [5, '5']], S.oLaps, v => { S.oLaps = v; save(); });
  seg($('oBots'), [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4']], S.oBots, v => { S.oBots = v; save(); });
  seg($('oDiff'), Object.entries(DIFF).map(([k, d]) => [k, L(d.name)]), S.oDiff, v => { S.oDiff = v; save(); });
};
$('oCreate').onclick = () => { net.createRoom({ track: S.oTrack, laps: S.oLaps, bots: S.oBots, diff: S.oDiff, same: $('oSame').checked, car: myCar() }); show('sRoom'); };
$('freeTogether').onclick = () => startFree();
refresh.sRoom = () => {
  const r = net.room; if (!r) { show('sLobby'); return; }
  const tr = W.tracks[r.track] || W.tracks[0];
  $('roomTitle').textContent = (net.hosting ? L('Odan') : L('{0} odası', r.host)) + ' · ' + L(tr.name);
  $('roomInfo').innerHTML = `<span>${L('Pist')}</span><span>${L(tr.name)} (<bdi dir="ltr">${tr.len.toFixed(0)} m</bdi>)</span><span>${L('Tur')}</span><span>${r.laps}</span><span>${L('Bot')}</span><span>${r.bots} (${L((DIFF[r.diff] || DIFF.orta).name)})</span><span>${L('Araç')}</span><span>${r.same ? L('herkes {0} (DENGE, standart)', L(carOf(r.car).name)) : L('herkes kendi garajı')}</span>`;
  $('roomCar').hidden = !!r.same && !net.hosting; carButton($('roomCar'), 'sRoom');
  $('roomMembers').innerHTML = '';
  for (const m of r.members || []) { const d = document.createElement('div'); d.className = 'item'; d.innerHTML = `<i class="dot"></i><span class="grow"></span><span class="meta"></span>`;
    d.querySelector('.dot').style.background = m.color; d.querySelector('.grow').textContent = m.name; const mc = r.same ? r.car : m.id === net.me.id ? myCar() : (net.peers.get(m.id) || {}).garage;
    d.querySelector('.meta').textContent = L(carOf(mc).name) + (m.id === r.id ? ' · ' + L('ev sahibi') : m.id === net.me.id ? ' · ' + L('sen') : ''); $('roomMembers').appendChild(d); }
  $('roomStart').hidden = !net.hosting;
  $('roomWait').textContent = net.hosting ? L('{0} oyuncu + {1} bot. En fazla 8 oyuncu.', (r.members || []).length, r.bots) : (r.joined ? L('Ev sahibinin yarışı başlatması bekleniyor…') : L('Odaya bağlanılıyor…'));
};
$('roomLeave').onclick = () => { net.leaveRoom(); show('sLobby'); };
$('roomStart').onclick = () => {
  const r = net.room, grid = {}; let k = 0;
  for (const m of r.members) grid[m.id] = k++;
  for (let b = 0; b < r.bots; b++) grid[net.me.id + '-b' + b] = k++;
  r.results = null; net.startRace(grid);
};
net.on('peers', () => { if (!$('sLobby').hidden) refresh.sLobby(); if (!$('sRoom').hidden && net.room) refresh.sRoom(); if (!$('sMenu').hidden) updateStatus(); });
net.on('room', () => { if (!$('sRoom').hidden) refresh.sRoom(); });
net.on('roomClosed', () => { if (state === 'race' && game.race && game.race.online) { endSession(); } hud.toast('Oda kapandı', 2000); show('sLobby'); });
net.on('go', () => {
  const r = net.room; if (!r) return;
  net.mode = 'race';
  startRace({ track: r.track, laps: r.laps, bots: r.bots, diff: r.diff, online: true, grid: r.grid, same: r.same, car: r.car, startLocal: r.startAt - (net.hosting ? 0 : net.offset) });
});
net.on('fin', (id, time, best, bot) => game.hostFin(id, time, best, bot));
net.on('results', (list) => { if (game.race && game.race.online && !game.race.results) { game.race.results = list; showResults(list); } });

// ------------------------------------------------------------------ oturum
function startFree(tut) {
  audio.unlock(); state = 'free'; net.mode = 'free'; input.calibrate();
  game.startFree(); camReset(); show(null); playing(true);
  $('raceInfo').hidden = true; $('lapInfo').hidden = true; $('stand').innerHTML = '';
  drawMiniBase(null); paused = false;
  if (tut === true || (!S.tut && !score.s.races)) coachStart(); else hud.toast('Serbest sürüş', 1000);
}
function startRace(o) {
  audio.unlock(); state = 'race'; if (!o.online) net.mode = 'menu'; input.calibrate();
  coachEnd(false); game.startRace(o); camReset(); show(null); playing(true);
  $('raceInfo').hidden = false; $('lapInfo').hidden = true;
  drawMiniBase(game.race.tr); lastCount = 99; paused = false;
}
function endSession() { coachEnd(false); flushDrive(); pushScore(); game.dispose(); state = 'menu'; playing(false); paused = false; if (net.room && !net.room.status) net.mode = 'menu'; }
function toMenu() {
  if (net.room) net.leaveRoom();
  const id = trial; trial = null; net.setProfile(profile());
  net.mode = 'menu'; endSession(); if (id) openGarage('sMenu', id); else show('sMenu');
}
function showResults(list) {
  const body = $('resBody'); body.innerHTML = '';
  for (const r of list) {
    const tr = document.createElement('tr'); if (r.id === game.player?.id || r.id === net.me.id) tr.className = 'me';
    tr.innerHTML = `<td>${r.dnf ? '–' : Number(r.pos) || '–'}</td><td></td><td>${r.dnf ? L('bitiremedi') : fmt(r.time)}</td><td>${r.best ? fmt(r.best) : '–'}</td>`;
    tr.children[1].textContent = r.name + (r.bot ? ' (' + L('bot') + ')' : ''); body.appendChild(tr);
    if (r.car) { const c = document.createElement('span'); c.className = 'rcar'; c.textContent = L(carOf(r.car).name); tr.children[1].append(' ', c); }
  }
  const me = list.find(r => r.id === game.player?.id || r.id === net.me.id);
  $('resTitle').textContent = me && !me.dnf ? L('{0}. oldun!', me.pos) : L('Sonuçlar');
  const online = game.race && game.race.online;
  $('resMedal').hidden = true; askReview = false;
  awardRace(list, me);
  if (!online) ads.raceFinished();
  $('resAgain').textContent = online ? L('Odaya dön') : L('Tekrar yarış');
  setTimeout(() => { if (state === 'race') { playing(false); show('sResults'); } }, 1800);
}
function awardRace(list, me) {
  const box = $('resPts'), R = game.race; box.hidden = true;
  if (!R || !me) return;
  if (me.dnf) { box.hidden = false; $('resPtsList').innerHTML = '<p class="note">' + L('Yarışı bitiremedin, bu yarıştan puan yok.') + '</p>'; $('resPtsTotal').textContent = ''; $('resPtsNote').textContent = ''; return; }
  flushDrive();
  const humans = list.filter(r => !r.bot).length, rec = lastRecord; lastRecord = null;
  const lv0 = level(score.view.total).n;
  const res = score.race({ pos: me.pos, racers: list.length, diff: R.online ? 'orta' : S.rDiff, track: R.tr.id, len: R.tr.len, laps: R.laps, time: me.time,
    online: R.online, humans, record: !!rec, recKey: rec && rec.key });
  box.hidden = false;
  $('resPtsList').innerHTML = '';
  for (const it of res.items) { const d = document.createElement('div'); d.className = 'gain'; d.innerHTML = '<span></span><b></b>';
    d.querySelector('span').textContent = L(it.t, ...(it.a || [])); if (it.mission) it.note = missionText(it.mission); if (it.note) { const sm = document.createElement('small'); sm.textContent = it.note; d.querySelector('span').appendChild(sm); }
    d.querySelector('b').textContent = '+' + nf(it.v); $('resPtsList').appendChild(d); }
  const v = score.view, lv1 = level(v.total).n;
  if (lv1 > lv0) { const d = document.createElement('div'); d.className = 'gain up'; d.textContent = L('{0}. seviyeye çıktın!', lv1); if (UNLOCKS.some(([, n]) => n > lv0 && n <= lv1)) d.textContent += ' ' + L('Yeni araç rengi açıldı.');
    for (const c of CARS) if (c.lvl > lv0 && c.lvl <= lv1) d.textContent += ' ' + L('Yeni araç: {0}!', L(c.name)); $('resPtsList').prepend(d); }
  const md = R.online ? -1 : medal(R.tr.id, R.laps, me.time); $('resMedal').hidden = md < 0;
  if (md >= 0) { $('resMedal').className = 'md big m' + md; $('resMedal').title = L(MEDALS[md]); $('resTitle').textContent += ' ' + L('{0} madalya', L(MEDALS[md])); }
  askReview = store.wantReview(score.s.races, me.pos === 1 && list.length > 1 && !R.online);
  $('resPtsTotal').textContent = L('+{0} puan', nf(res.total));
  $('resPtsNote').textContent = (res.capped ? L('Günlük {0} puan sınırına ulaştın.', nf(2000)) + ' ' : '') + L('Bugün {0} · bu hafta {1} · bu ay {2}', nf(v.day), nf(v.week), nf(v.month));
  pushScore();
  if (games.state.signedIn) setTimeout(async () => {
    const m = await games.mine('day'), p = periods();
    if (m && Math.floor(m.raw / 1e7) === p.day && m.rank > 0 && !$('sResults').hidden) $('resPtsNote').textContent += ' · ' + L('günlük sıran: {0}.', m.rank);
  }, 2500);
}
let askReview = false;
// takla ve mesafe görevleri: sürerken biriktir, arada bir işle
let dFlip = 0, dDist = 0;
function flushDrive() {
  if (!dFlip && dDist < 1) return;
  const r = score.drive(dFlip, dDist); dFlip = 0; dDist = 0;
  if (r.done.length) { hud.toast(L('Görev tamamlandı') + (r.got ? ' +' + r.got : ''), 2000); vib(40); audio.beep(880, 0.2); }
}
let pushedAt = 0;
function pushScore() { pushedAt = performance.now(); games.submit(score.submission()); }

$('resAgain').onclick = () => {
  const online = game.race && game.race.online, last = game.race;
  endSession();
  if (online) {
    if (net.room) { if (net.hosting) { net.room.status = 'wait'; net.room.results = null; net.pushRoom(); } net.mode = 'lobby'; show('sRoom'); } else show('sLobby');
  } else ads.afterRace(() => startRace({ track: W.tracks.indexOf(last.tr), laps: last.laps, bots: S.rBots, diff: S.rDiff, online: false, startLocal: performance.now() + 3500 }));
};
$('resMenu').onclick = () => { if (askReview) { askReview = false; toMenu(); store.review(); } else if (game.race && game.race.online) toMenu(); else ads.afterRace(toMenu); };

// ------------------------------------------------------------------ sıralama (Google Play Oyunlar)
const TABS = () => [['day', L('Günlük')], ['week', L('Haftalık')], ['month', L('Aylık')], ['total', L('Tüm zamanlar')]];
let rkTab = 'day', rkSeq = 0;
refresh.sRank = () => {
  seg($('rkTab'), TABS(), rkTab, v => { rkTab = v; rankLeft(); loadBoard(); });
  rankMine(); rankLeft(); loadBoard();
};
function rankLeft() {
  if (rkTab === 'total') { $('rkLeft').textContent = L('Hiç sıfırlanmaz'); return; }
  const p = periods(); $('rkLeft').textContent = L('Yenilenmesine {0}', left(p.ends[rkTab] - Date.now()));
}
function rankMine() {
  const v = score.view;
  $('rkMine').innerHTML = `<span>${L('Bugün')}</span><b>${nf(v.day)}</b><span>${L('Bu hafta')}</span><b>${nf(v.week)}</b><span>${L('Bu ay')}</span><b>${nf(v.month)}</b><span>${L('Toplam')}</span><b>${nf(v.total)}</b>`;
  const g = games.state, box = $('rkSign'); box.innerHTML = '';
  $('rkNative').hidden = !g.signedIn;
  if (!games.native) { box.innerHTML = '<p class="note">' + L('Sıralama, oyunun Google Play\'den indirilen Android sürümünde çalışır. Puanların bu cihazda birikiyor.') + '</p>'; return; }
  if (!g.available) { box.innerHTML = '<p class="note">' + L('Sıralama bu sürümde henüz açık değil. Puanların bu cihazda birikiyor, açılınca tabloya aktarılacak.') + '</p>'; return; }
  if (g.signedIn) { const n = document.createElement('p'); n.className = 'note'; n.textContent = L('Play Oyunlar: {0}. Puanların tablolara otomatik gönderiliyor.', g.name || L('giriş yapıldı')); box.appendChild(n); return; }
  box.innerHTML = '<p class="note">' + L('Tablolarda görünmek için Play Oyunlar ile giriş yap. Puanların kaybolmaz: girişten sonra aktarılır.') + '</p>';
  const b = document.createElement('button'); b.className = 'btn sm pri'; b.textContent = L('Play Oyunlar ile giriş yap'); b.onclick = () => games.signIn(); box.appendChild(b);
}
function rkRow(r) {
  const d = document.createElement('div'); d.className = 'rk' + (r.rank <= 3 ? ' g' + r.rank : '') + (r.me ? ' me' : '');
  d.innerHTML = '<span class="n"></span><span class="av"></span><span class="nm"></span><span class="pt"></span>';
  d.querySelector('.n').textContent = r.rank > 0 ? r.rank : '–';
  const av = d.querySelector('.av'), img = r.icon && games.avatar(r.icon);
  if (img) av.style.backgroundImage = `url(${img})`; else av.textContent = (r.name || '?').trim().charAt(0).toLocaleUpperCase('tr-TR');
  if (r.icon) av.dataset.icon = r.icon;
  d.querySelector('.nm').textContent = r.name || L('Oyuncu');
  d.querySelector('.pt').textContent = nf(r.pts);
  return d;
}
games.onAvatar((uri, data) => { document.querySelectorAll('.rk .av').forEach(a => { if (a.dataset.icon === uri) { a.textContent = ''; a.style.backgroundImage = `url(${data})`; } }); });
async function loadBoard(force) {
  const list = $('rkList'), meBox = $('rkMe'), seq = ++rkSeq, tab = rkTab, g = games.state;
  meBox.innerHTML = '';
  const msg = (t) => { list.innerHTML = ''; const e = document.createElement('div'); e.className = 'empty'; e.textContent = L(t); list.appendChild(e); };
  if (!games.native) return msg('Sıralama tabloları yalnızca Android uygulamasında görünür.');
  if (!g.available) return msg('Sıralama yakında açılacak.');
  if (!g.signedIn) return msg('Tabloyu görmek için Play Oyunlar ile giriş yap.');
  msg('Yükleniyor…');
  const { rows, err } = await games.board(tab, force);
  if (seq !== rkSeq) return;
  if (err && !rows.length) return msg(err === 'zaman' || err === 'hata' ? 'Tablo yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.' : 'Tablo şu an kullanılamıyor.');
  list.innerHTML = '';
  if (!rows.length) msg(tab === 'total' ? 'Henüz kimse puan almadı. İlk sen ol!' : 'Bu dönemde henüz kimse puan almadı. İlk sen ol!');
  for (const r of rows) list.appendChild(rkRow(r));
  if (rows.some(r => r.me)) return;
  const m = await games.mine(tab); if (seq !== rkSeq) return;
  const p = periods(), pts = m ? (tab === 'total' ? m.raw : (Math.floor(m.raw / 1e7) === p[tab] ? m.raw % 1e7 : null)) : null;
  const row = pts ? rkRow({ rank: m.rank, name: L('Sen') + (g.name ? ' (' + g.name + ')' : ''), pts, me: true }) : null;
  if (row) { row.classList.add('rkme'); meBox.appendChild(row); }
  else { const e = document.createElement('div'); e.className = 'empty'; e.textContent = L('Bu dönemde henüz puanın yok. Bir yarış bitir ya da takla at!'); meBox.appendChild(e); }
}
$('rkNative').onclick = () => games.showAll();
// giriş durumu değişince: tablodaki puan buradakinden büyükse (başka cihaz / yeniden kurulum) onu al, sonra gönder
let adopted = false;
games.on(async (st) => {
  if (st.signedIn && !adopted) {
    adopted = true;
    for (const k of ['day', 'week', 'month', 'total']) { const m = await games.mine(k); if (m) score.adopt(k, m.raw); }
    pushScore();
  }
  if (!$('sRank').hidden) { rankMine(); loadBoard(); }
  if (!$('sMenu').hidden) menuPoints();
});
games.refresh();
setInterval(() => { if (!$('sRank').hidden) rankLeft(); }, 30000);

// duraklatma
let paused = false;
function pause(on) {
  if (state === 'menu') return;
  const online = game.race && game.race.online;
  paused = on && !online;                // çok oyunculuda zaman durmaz
  if (on) { playing(false); show('sPause'); $('pauseNote').textContent = online ? L('Çok oyunculu yarışta oyun arkada sürüyor.') : ''; $('pRestart').hidden = !!online; audio.pause(true); }
  else { show(null); playing(true); audio.pause(false); }
}
$('bPause').onclick = () => pause(true);
$('pResume').onclick = () => pause(false);
$('pRestart').onclick = () => { if (state === 'free') { pause(false); game.startFree(); camReset(); } else if (game.race) { const r = game.race; startRace({ track: W.tracks.indexOf(r.tr), laps: r.laps, bots: S.rBots, diff: S.rDiff, online: false, startLocal: performance.now() + 3500 }); } };
$('pSettings').onclick = () => { returnTo = 'sPause'; show('sSettings'); };
$('pTilt').onclick = () => { input.calibrate(); hud.toast('Eğim ortalandı', 900); };
$('pMenu').onclick = () => toMenu();

// Android geri tuşu
let backT = 0;
window.onAndroidBack = () => {
  if (state !== 'menu' && $('sPause').hidden && $('sSettings').hidden && $('sResults').hidden) { pause(true); return; }
  if (!$('sPause').hidden) { pause(false); return; }
  if (!$('sSettings').hidden && returnTo === 'sPause') { show('sPause'); return; }
  if (!$('sResults').hidden) { toMenu(); return; }
  if (!$('sGarage').hidden) { closeGarage(); return; }
  if (!$('sRoom').hidden) { net.leaveRoom(); show('sLobby'); return; }
  if (!$('sMenu').hidden) {
    if (performance.now() - backT < 2000) { native && native.exitApp && native.exitApp(); return; }
    backT = performance.now(); hud.toast('Çıkmak için tekrar geri tuşuna bas', 1800); return;
  }
  show('sMenu');
};
window.onAndroidPause = () => { flushDrive(); if (performance.now() - pushedAt > 5000) pushScore(); if (state !== 'menu' && !paused && !(game.race && game.race.online)) pause(true); audio.pause(true); };
window.onAndroidResume = () => { if (state === 'menu' || paused) audio.pause(false); };
window.setSafeArea = (l, t, r, b) => { const st = document.documentElement.style; st.setProperty('--sa-l', l + 'px'); st.setProperty('--sa-t', t + 'px'); st.setProperty('--sa-r', r + 'px'); st.setProperty('--sa-b', b + 'px'); };
document.addEventListener('keydown', (e) => { if (e.code === 'Escape') window.onAndroidBack(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) window.onAndroidPause(); });

// ------------------------------------------------------------------ mini harita
const mini = $('mini'), mc = mini.getContext('2d'), base = document.createElement('canvas'); base.width = base.height = 264;
const MS = 264 / 25.5, mx = (x) => 132 + x * MS, mz = (z) => 132 + z * MS;
function drawMiniBase(tr) {
  const c = base.getContext('2d'); c.clearRect(0, 0, 264, 264);
  c.fillStyle = 'rgba(80,85,92,0.9)'; c.fillRect(mx(-11.6), mz(-11.6), 23.2 * MS, 23.2 * MS);
  for (const b of W.blocks) { c.fillStyle = b.type === 'park' ? '#4f8a3c' : b.type === 'plaza' ? '#a99c86' : '#2b2f35'; c.fillRect(mx(b.x0), mz(b.z0), (b.x1 - b.x0) * MS, (b.z1 - b.z0) * MS); }
  c.fillStyle = '#f1c40f'; for (const r of W.ramps) if (!r.table && !r.barrier) c.fillRect(mx(r.x) - 2, mz(r.z) - 2, 4, 4);
  if (tr) { c.strokeStyle = '#b9cf1f'; c.lineWidth = 3; c.beginPath(); tr.path.forEach((p, i) => i ? c.lineTo(mx(p[0]), mz(p[1])) : c.moveTo(mx(p[0]), mz(p[1]))); c.closePath(); c.stroke();
    c.fillStyle = '#fff'; c.fillRect(mx(tr.path[0][0]) - 3, mz(tr.path[0][1]) - 3, 6, 6); }
}
function drawMini() {
  mc.clearRect(0, 0, 264, 264); mc.drawImage(base, 0, 0);
  const dot = (x, z, col, r = 4) => { mc.fillStyle = col; mc.beginPath(); mc.arc(mx(x), mz(z), r, 0, 7); mc.fill(); };
  for (const d of game.drivers.slice(1)) { const p = d.car.S.p; dot(p[0], p[2], d.color); }
  for (const rv of game.remotes.values()) if (rv.cur) dot(rv.cur.p[0], rv.cur.p[2], rv.p.color);
  const P = game.player; if (!P) return;
  const p = P.car.S.p, a = Math.atan2(P.head[1], P.head[0]);
  mc.save(); mc.translate(mx(p[0]), mz(p[2])); mc.rotate(a); mc.fillStyle = '#fff'; mc.strokeStyle = '#000'; mc.lineWidth = 2;
  mc.beginPath(); mc.moveTo(9, 0); mc.lineTo(-6, 6); mc.lineTo(-3, 0); mc.lineTo(-6, -6); mc.closePath(); mc.stroke(); mc.fill(); mc.restore();
}

// ------------------------------------------------------------------ kamera
const cam = R.camera, camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), head = new THREE.Vector3(1, 0, 0), tmp = new THREE.Vector3(), qbuf = [];
let camMode = S.cam, camInit = false;
function camReset() { const P = game.player; if (P) head.set(P.head[0], 0, P.head[1]); camInit = false; }
const CAMS = ['takip', 'uzak', 'ust', 'surucu'];
function blockedAt(x, y, z) {
  for (const c of W.query(x, z, 0.02, qbuf)) if (c.kind === 'building') {
    if (Math.abs(x - c.center[0]) < c.half[0] + 0.03 && Math.abs(z - c.center[2]) < c.half[2] + 0.03 && y < c.center[1] + c.half[1] + 0.03) return true;
  }
  return false;
}
function updateCamera(dt) {
  const P = game.player; if (!P) return;
  const rp = P.car.refPose(), p = rp.pos, sg = P.inv ? -1 : 1, D = P.def, E = D.eye;
  tmp.set(P.head[0], 0, P.head[1]); head.lerp(tmp, 1 - Math.exp(-dt * 5)).normalize();
  const cfg = { takip: [0.42 * D.cam, 0.17 * D.cam], uzak: [0.9 * D.cam, 0.42 * D.cam] }[camMode];
  let want;
  if (camMode === 'ust') { want = new THREE.Vector3(p[0] - head.x * 0.4, p[1] + 2.0, p[2] - head.z * 0.4); camLook.set(p[0] + head.x * 0.3, p[1], p[2] + head.z * 0.3); }
  else if (camMode === 'surucu') { const u = quatUp(rp.q); want = new THREE.Vector3(p[0] + u[0] * E[1] * sg + head.x * E[0], p[1] + E[1], p[2] + u[2] * E[1] * sg + head.z * E[0]); camLook.set(p[0] + head.x * 1.2, p[1] + 0.02, p[2] + head.z * 1.2); }
  else {
    const gh = heightAt(W, p[0], p[2], qbuf);
    want = new THREE.Vector3(p[0] - head.x * cfg[0], Math.max(p[1], gh + 0.035) + cfg[1], p[2] - head.z * cfg[0]);
    for (let k = 0; k < 6 && blockedAt(want.x, want.y, want.z); k++) want.lerp(new THREE.Vector3(p[0], want.y + 0.05, p[2]), 0.3);   // binaya girme
    camLook.set(p[0] + head.x * 0.28, p[1] + 0.03, p[2] + head.z * 0.28);
  }
  if (!camInit) { camPos.copy(want); camInit = true; } else camPos.lerp(want, camMode === 'surucu' ? 1 : 1 - Math.exp(-dt * 7));
  cam.position.copy(camPos); cam.lookAt(camLook);
  cam.fov = camMode === 'surucu' ? 72 : 62; cam.updateProjectionMatrix();
  R.followSun(p[0], p[2]);
  // kamerayla oyuncunun arasına giren araç (arkadan gelen Canavar gibi) görüşü kapatmasın: o sırada çizilmez, gölgesi kalır
  const hide = camMode === 'takip' || camMode === 'uzak', c = cam.position, sx = p[0] - c.x, sy = p[1] - c.y, sz = p[2] - c.z, ll = sx * sx + sy * sy + sz * sz;
  for (const v of game.others()) {
    const q = v.root.position, ax = q.x - c.x, ay = q.y - c.y, az = q.z - c.z, t = Math.max(0, Math.min(1, (ax * sx + ay * sy + az * sz) / ll));
    const near = Math.hypot(ax - sx * t, ay - sy * t, az - sz * t) - (v.root.visible ? 0 : 0.03);          // pay: sınırda yanıp sönmesin
    v.root.visible = !(hide && t < 0.75 && near < (t ? v.def.wid * 0.5 + 0.03 : v.def.len * 0.5 + 0.05));
  }
}
let orbit = 0;
function menuCamera(dt) {
  orbit += dt * 0.08;
  cam.position.set(Math.cos(orbit) * 9, 4.2, Math.sin(orbit) * 9); cam.lookAt(0, 0.4, 0); cam.fov = 55; cam.updateProjectionMatrix(); R.followSun(0, 0);
}

// ------------------------------------------------------------------ döngü
let last = performance.now(), lastRender = 0, hudT = 0, frames = 0, perfT = 0, slowSecs = 0, fastSecs = 0, lastCount = 99, prevV = null, prevFlips = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  net.update();
  const inp = input.read();
  if (inp.pause) pause(!paused && $('sPause').hidden);
  if (state !== 'menu' && !paused) {
    if (inp.cam) { camMode = CAMS[(CAMS.indexOf(camMode) + 1) % CAMS.length]; S.cam = camMode; save(); hud.toast({ takip: 'Takip kamerası', uzak: 'Uzak kamera', ust: 'Üstten kamera', surucu: 'Sürücü kamerası' }[camMode], 800); }
    if (inp.reset && game.player) game.respawn(game.player);
    game.update(dt, inp);
    updateFlying(W, dt);
    if (game.race) game.checkEnd();
    game.netSync();
    gameFeedback(dt);
  } else if (state !== 'menu' && game.race && game.race.online) { game.update(dt, { thr: 0, st: 0 }); game.netSync(); }
  else if (state === 'menu') { if (net.mode !== 'menu' && net.mode !== 'lobby') net.mode = 'menu'; }
  // çizim (kare hızı sınırı)
  const minGap = 1000 / S.fps - 2;
  if (t - lastRender < minGap) return;
  lastRender = t;
  if (state === 'menu') { if ($('sGarage').hidden) menuCamera(dt); else garage.frame(dt); } else { game.render(dt); updateCamera(Math.max(dt, 1 / S.fps)); }
  frames++;
  if (t - perfT > 1000) {                // dinamik çözünürlük (tuvali siler, o yüzden çizimden önce)
    const fps = frames * 1000 / (t - perfT); frames = 0; perfT = t;
    if (state !== 'menu') {
      if (fps < S.fps * 0.82) { slowSecs++; fastSecs = 0; } else if (fps > S.fps * 0.96) { fastSecs++; slowSecs = 0; } else { slowSecs = fastSecs = 0; }
      if (slowSecs >= 2 && R.scale > 0.55) { R.setScale(Math.max(0.55, R.scale - 0.1)); slowSecs = 0; }
      if (fastSecs >= 4 && R.scale < 1) { R.setScale(Math.min(1, R.scale + 0.05)); fastSecs = 0; }
    }
    if (state === 'menu') updateStatus();
  }
  R.renderer.render(R.scene, R.camera);
  if (state !== 'menu' && t - hudT > 100) { hudT = t; updateHud(); }
  if (!$('sSettings').hidden && S.controls === 'egim') $('sTiltLive').textContent = input.tilt.ok ? L('şu an {0}%', Math.round(input.tiltSteer() * 100)) : L('eğim algılayıcısı yok');
}
function gameFeedback(dt) {
  const P = game.player; if (!P) return;
  const S2 = P.car.S, tm = P.car.telemetry();
  audio.motorsFrom(tm.side, P.def.pitch);
  if (prevV) { const dv = Math.hypot(S2.v[0] - prevV[0], S2.v[1] - prevV[1], S2.v[2] - prevV[2]) / Math.max(dt, 1 / 120); if (dv > 25) { audio.bump(dv / 80); if (dv > 45) vib(Math.min(60, dv / 2)); } }
  prevV = S2.v.slice();
  dDist += Math.hypot(S2.v[0], S2.v[2]) * dt; if (dDist > 20) flushDrive();
  coachStep(P, dt);
  if (S2.flips > prevFlips) { dFlip += S2.flips - prevFlips; const g = score.flip(); hud.toast(g ? L('TAKLA!') + ' +' + g : 'TAKLA!'); vib(30); }
  prevFlips = S2.flips;
  $('bFlip').classList.toggle('cool', P.flipT > 0);
  // geri sayım
  if (game.race) {
    const rt = game.raceTime();
    if (rt < 0) { const n = Math.ceil(-rt); $('countWrap').hidden = false; $('count').textContent = n; if (n !== lastCount) { lastCount = n; audio.beep(520, 0.15); } }
    else if (rt < 0.8) { $('countWrap').hidden = false; $('count').textContent = L('BAŞLA!'); if (lastCount !== 0) { lastCount = 0; audio.beep(880, 0.35); vib(60); } }
    else $('countWrap').hidden = true;
  }
}
function updateHud() {
  const P = game.player; if (!P) return;
  const sp = Math.hypot(P.car.S.v[0], P.car.S.v[2]) * 3.6;
  $('hSpeed').textContent = sp.toFixed(1).replace('.', dec());
  if (game.race) {
    const st = game.standings(), me = st.findIndex(r => r.me), rr = P.r;
    $('hLap').textContent = `${Math.min(rr.lapsDone + 1, game.race.laps)}/${game.race.laps}`;
    $('hPos').textContent = `${me + 1}/${st.length}`;
    $('hTime').textContent = fmt(Math.max(0, rr.fin || game.raceTime()));
    $('stand').innerHTML = '';
    for (const [i, r] of st.slice(0, 5).entries()) { const d = document.createElement('div'); if (r.me) d.className = 'me'; d.innerHTML = `<b>${i + 1}</b><i></i><span></span>`; d.querySelector('i').style.background = r.color; d.querySelector('span').textContent = r.name; $('stand').appendChild(d); }
  }
  drawMini();
}

// ------------------------------------------------------------------ ilk sürüş eğitimi (serbest sürüşte üç adım)
const coach = { on: false, i: 0, v: 0, yaw: null, t: 0 };
const COACH = ['Çubuğu ileri it ve hızlan', 'Şimdi sağa ya da sola dön', 'Hızlanırken {0} düğmesine bas', 'Hazırsın! Rampalardan atla ya da menüden yarış başlat.'];
function coachText() { $('coachT').textContent = L(COACH[coach.i], L('TAKLA')); $('coachN').textContent = coach.i < 3 ? `${coach.i + 1}/3` : '✓'; $('bFlip').classList.toggle('pulse', coach.i === 2); }
function coachStart() { Object.assign(coach, { on: true, i: 0, v: 0, yaw: null, t: 0 }); $('coach').hidden = false; coachText(); }
function coachEnd(done) { if (done) { S.tut = 1; save(); } coach.on = false; $('coach').hidden = true; $('bFlip').classList.remove('pulse'); }
function coachNext() { coach.i++; coach.v = 0; coach.yaw = null; coach.t = 0; vib(20); audio.beep(660, 0.12); if (coach.i === 3) { S.tut = 1; save(); } coachText(); }
function coachStep(P, dt) {
  if (!coach.on) return;
  coach.t += dt;
  const V = P.car.S.v, f = quatFwd(P.car.S.q), sp = Math.hypot(V[0], V[2]);
  if (coach.i === 0) { coach.v += sp * dt; if (coach.v > 1.2) coachNext(); }
  else if (coach.i === 1) { const y = Math.atan2(f[2], f[0]); if (coach.yaw !== null) { let d = Math.abs(y - coach.yaw); if (d > Math.PI) d = 2 * Math.PI - d; coach.v += d; } coach.yaw = y; if (coach.v > 1.5) coachNext(); }
  else if (coach.i === 2) { if (P.flipT > 0) coach.v = 1; if (coach.v && P.flipT <= 0) coachNext(); }
  else if (coach.t > 6) coachEnd(true);
}
$('coachX').onclick = () => coachEnd(true);
$('sTut').onclick = () => { S.tut = 0; if (state !== 'menu') endSession(); startFree(true); };

// ------------------------------------------------------------------ başlangıç
// ekran kartı bağlamı kaybolur ve 3 saniyede geri gelmezse sayfayı tazele (siyah ekranda kalmasın)
let ctxLost = 0;
$('gl').addEventListener('webglcontextlost', () => { ctxLost = setTimeout(() => location.reload(), 3000); });
$('gl').addEventListener('webglcontextrestored', () => clearTimeout(ctxLost));
(async () => {
  try {
    const need = new Set([R.Q.player, R.Q.others]);
    await loadCarModels([...need]);
  } catch (e) { console.warn('model yüklenemedi, basit araç kullanılacak', e); }
  if (!S.lang) { S.lang = detect(); save(); }
  S.lang = await setLang(S.lang);
  window.__ready = true; $('loading').hidden = true; show('sMenu'); requestAnimationFrame(loop);
  // öteki araçların modellerini ve gölgelendiricilerini menüde boş dururken hazırla: ilk yarışın başında takılma olmasın
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  for (const c of CARS) {
    await wait(350); while (state !== 'menu' || document.hidden) await wait(1000);
    const v = makeCarView(R.Q.others, '#ffffff', c.id); try { await R.renderer.compileAsync(v.root, R.camera, R.scene); } catch (e) { } v.dispose();
  }
  window.__warm = true;
})();
window.__game = { game, net, W, S, input, score, garage, showResults, show, cam: (m) => { camMode = m; camInit = false; } };       // test için
