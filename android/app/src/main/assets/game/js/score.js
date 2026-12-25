// Puan motoru: yarış / takla / rekor puanları, günlük-haftalık-aylık toplamlar ve sıralama tablosu kodlaması.
// Dönemler Türkiye saatine (UTC+3, yaz saati yok) göredir: gün 00:00'da, hafta pazartesi 00:00'da, ay 1'inde 00:00'da yenilenir.
// Play Oyunlar her oyuncunun yalnızca EN İYİ puanını tutar ve kendi aylık görünümü yoktur. Bu yüzden dönem tablolarına
// "dönem numarası × 10^7 + dönem puanı" gönderilir: yeni dönemin puanları eskilerden hep büyük olur, liste başında yalnızca
// bu dönemde oynayanlar kalır; oyun okurken dönemi ayırıp puanı gösterir. "Toplam" tablosu düz ömür boyu toplamdır.

import { L, dec } from './i18n.js';
import { missionsFor, raceProgress } from './progress.js';

export const TZ_MS = 3 * 3600e3;            // Türkiye: UTC+3
export const BASE = 1e7;                    // dönem kodlaması çarpanı (dönem puanı < 10 milyon)
const DAY = 86400e3;
const EPOCH_DAY = Math.floor(Date.UTC(2026, 0, 1) / DAY);       // 1 Ocak 2026 = 1. gün
const EPOCH_MON = Math.floor((Date.UTC(2025, 11, 29) / DAY));   // 29 Aralık 2025 pazartesi = 1. hafta başlangıcı

export const RULES = {
  pos: [100, 75, 55, 40, 30, 20, 15, 12, 10, 8, 6, 5],                     // bitirme sırasına göre taban puan
  diff: { kolay: 0.6, orta: 1, zor: 1.5 },
  rivals: [0.3, 0.6, 0.7, 0.8, 0.9, 1],                                     // rakip sayısı 0,1,2,3,4,5+
  track: { merkez: 1.0, rampa: 1.1, sekiz: 1.1, buyuk: 1.2, yilan: 1.2, atlama: 1.3 },
  refDist: 150,            // m (Merkez Turu 3 tur ≈ 150 m); mesafe çarpanı = karekök(pist × tur / refDist), 0,5–1,6 arası
  online: 1.5,             // Wi-Fi yarışı (en az 2 gerçek oyuncu)
  flip: 5, flipDayCap: 150,
  record: 25,              // kendi rekorunu kırma: pist + tur başına günde bir kez
  firstRace: 50,           // günün ilk bitirilen yarışı
  raceCap: 400, dayCap: 2000,
  maxSpeed: 6,             // m/s; bundan hızlı bitirilen yarış puan getirmez
};

// ------------------------------------------------------------------ dönemler
export function periods(now = Date.now()) {
  const t = now + TZ_MS, d = Math.floor(t / DAY), dt = new Date(d * DAY);
  const y = dt.getUTCFullYear(), m = dt.getUTCMonth();
  const day = d - EPOCH_DAY + 1;
  const week = Math.floor((d - EPOCH_MON) / 7) + 1;
  const month = (y - 2026) * 12 + m + 1;
  const dayEnd = (d + 1) * DAY - TZ_MS;
  const dow = (d + 3) % 7;                                  // 0 = pazartesi (1970-01-01 perşembe)
  const weekEnd = (d - dow + 7) * DAY - TZ_MS;
  const monthEnd = Date.UTC(y, m + 1, 1) - TZ_MS;
  return { day, week, month, ends: { day: dayEnd, week: weekEnd, month: monthEnd } };
}
export const encode = (idx, pts) => idx * BASE + Math.max(0, Math.min(BASE - 1, Math.round(pts)));
export const decode = (raw, idx) => (Math.floor(raw / BASE) === idx ? raw % BASE : null);

// ------------------------------------------------------------------ durum (cihazda)
const KEY = 'takla130_puan';
export function blank() {
  return { day: { k: 0, pts: 0, flip: 0, first: false, rec: [] }, week: { k: 0, pts: 0 }, month: { k: 0, pts: 0 }, total: 0, races: 0, wins: 0 };
}
export class Score {
  constructor(store = (typeof localStorage !== 'undefined' ? localStorage : null), clock = () => Date.now()) {
    this.store = store; this.clock = clock;
    let s = null; try { s = JSON.parse(store?.getItem(KEY) || 'null'); } catch (e) { }
    this.s = { ...blank(), ...(s || {}) };
    this.roll();
  }
  save() { try { this.store?.setItem(KEY, JSON.stringify(this.s)); } catch (e) { } }
  // dönem değiştiyse o dönemin sayacını sıfırla
  roll() {
    const p = periods(this.clock()), s = this.s;
    if (s.day.k !== p.day) s.day = { k: p.day, pts: 0, flip: 0, first: false, rec: [] };
    if (s.week.k !== p.week) s.week = { k: p.week, pts: 0 };
    if (s.month.k !== p.month) s.month = { k: p.month, pts: 0 };
    return p;
  }
  get today() { this.roll(); return this.s.day.pts; }
  get view() { const p = this.roll(); return { day: this.s.day.pts, week: this.s.week.pts, month: this.s.month.pts, total: this.s.total, p }; }

  // günlük sınırı uygula, tüm dönemlere ekle; gerçekten eklenen puanı döndürür
  add(n) {
    this.roll();
    const room = Math.max(0, RULES.dayCap - this.s.day.pts), v = Math.max(0, Math.min(Math.round(n), room));
    if (!v) return 0;
    this.s.day.pts += v; this.s.week.pts += v; this.s.month.pts += v; this.s.total += v;
    this.save(); return v;
  }

  // takla: +5, günde en fazla 150
  flip() {
    this.roll();
    const d = this.s.day, v = Math.min(RULES.flip, RULES.flipDayCap - d.flip);
    if (v <= 0) return 0;
    const got = this.add(v); d.flip += got; this.save(); return got;
  }

  // günün görevleri: [{ id, t, a, n, v, track, p (ilerleme), done }]
  missions() {
    const k = this.roll().day, mp = this.s.day.mis || [];
    return missionsFor(k).map((m, i) => ({ ...m, p: Math.min(m.n, mp[i] || 0), done: (mp[i] || 0) >= m.n }));
  }
  // ilerleme ekle; bu adımda tamamlanan görevleri döndürür (ödülü çağıran ekler)
  advance(inc) {
    const done = [], ms = this.missions(), mp = this.s.day.mis = ms.map(m => m.p);
    ms.forEach((m, i) => { const d = m.done ? 0 : inc(m); if (d > 0) { mp[i] = Math.min(m.n, mp[i] + d); if (mp[i] >= m.n) done.push(m); } });
    return done;
  }
  // sürüş sırasında: takla sayısı ve gidilen mesafe (m)
  drive(flips, dist) {
    const done = this.advance(m => (m.id === 'flip10' ? flips : m.id === 'dist' ? dist : 0));
    let got = 0; for (const m of done) got += this.add(m.v);
    this.save();
    return { done, got };
  }

  // yarış bitti: o = { pos, racers, diff, track, len, laps, time, online, humans, record }
  // record = bu pist + tur için önceki rekor kırıldıysa true
  race(o) {
    this.roll();
    const items = [], R = RULES;
    if (!o || !o.pos || o.dnf) return { items, total: 0, capped: false };
    const dist = (o.len || 0) * (o.laps || 1);
    if (o.time && dist && dist / o.time > R.maxSpeed) return { items: [{ t: 'Geçersiz süre', v: 0 }], total: 0, capped: false };
    const rivals = Math.max(0, (o.racers || 1) - 1);
    const base = R.pos[Math.min(o.pos, R.pos.length) - 1];
    const fDiff = o.online ? 1.2 : (R.diff[o.diff] ?? 1);
    const fRiv = R.rivals[Math.min(rivals, R.rivals.length - 1)];
    const fTrack = R.track[o.track] ?? 1;
    const fDist = Math.max(0.5, Math.min(1.6, Math.sqrt(dist / R.refDist)));
    const fOnline = o.online && (o.humans || 0) >= 2 ? R.online : 1;
    let pts = Math.min(R.raceCap, base * fDiff * fRiv * fTrack * fDist * fOnline);
    items.push({ t: '{0}. oldun', a: [o.pos], v: Math.round(pts), note: factorsNote({ fDiff, fRiv, fTrack, fDist, fOnline, online: o.online }) });
    const d = this.s.day;
    if (o.record && !d.rec.includes(o.recKey)) { d.rec.push(o.recKey); items.push({ t: 'Kendi rekorunu kırdın', v: R.record }); }
    if (!d.first) { d.first = true; items.push({ t: 'Günün ilk yarışı', v: R.firstRace }); }
    for (const m of this.advance(m => raceProgress(m, o))) items.push({ t: 'Görev tamamlandı', v: m.v, mission: m });
    const want = items.reduce((a, b) => a + b.v, 0);
    const got = this.add(want);
    this.s.races++; if (o.pos === 1 && rivals > 0) this.s.wins++;
    this.save();
    return { items, total: got, capped: got < want };
  }

  // sıralama tablolarına gidecek değerler
  submission() {
    const p = this.roll(), s = this.s;
    return { day: encode(p.day, s.day.pts), week: encode(p.week, s.week.pts), month: encode(p.month, s.month.pts), total: s.total };
  }

  // başka cihazdan / yeniden kurulumdan sonra: tablodaki kendi puanı yereldekinden büyükse onu benimse
  adopt(key, raw) {
    if (raw == null) return false;
    const p = this.roll(), s = this.s;
    if (key === 'total') { if (raw > s.total) { s.total = raw; this.save(); return true; } return false; }
    const v = decode(raw, p[key]); if (v == null) return false;
    const box = key === 'day' ? s.day : key === 'week' ? s.week : s.month;
    if (v > box.pts) { box.pts = v; this.save(); return true; }
    return false;
  }
}

function factorsNote(f) {
  const x = (v) => '×' + String(Math.round(v * 100) / 100).replace('.', dec());
  const parts = [];
  if (!f.online) parts.push(L('zorluk') + ' ' + x(f.fDiff));
  parts.push(L('rakip') + ' ' + x(f.fRiv), L('pist') + ' ' + x(f.fTrack), L('mesafe') + ' ' + x(f.fDist));
  if (f.fOnline > 1) parts.push('Wi-Fi ' + x(f.fOnline));
  return parts.join(' · ');
}

// kalan süre: "5 sa 12 dk"
export function left(ms) {
  const m = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? L('{0} gün {1} sa', d, h) : h ? L('{0} sa {1} dk', h, mm) : L('{0} dk', mm);
}
