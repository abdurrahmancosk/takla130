// Çalıştır: node android/test/score.test.mjs
import { Score, periods, encode, decode, left, RULES } from '../app/src/main/assets/game/js/score.js';
import assert from 'node:assert';
const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
let now = Date.UTC(2026, 11, 22, 19, 0);   // 22 Ara 2026 22:00 TR, salı
const clk = () => now;
const p = periods(now);
console.log('periods', p, new Date(p.ends.day).toISOString(), new Date(p.ends.week).toISOString(), new Date(p.ends.month).toISOString());
assert.equal(p.month, 12); assert.equal(p.day, 356);
assert.equal(new Date(p.ends.day).toISOString(), '2026-12-22T21:00:00.000Z');
assert.equal(new Date(p.ends.week).toISOString(), '2026-12-27T21:00:00.000Z');   // pazartesi 28 Ara 00:00 TR
assert.equal(new Date(p.ends.month).toISOString(), '2026-12-31T21:00:00.000Z');
// hafta sınırı: pazar 23:59 TR ve pazartesi 00:00 TR
const sun = periods(Date.UTC(2026, 11, 27, 20, 59)), mon = periods(Date.UTC(2026, 11, 27, 21, 0));
assert.equal(mon.week, sun.week + 1); assert.equal(mon.day, sun.day + 1);
// 1 Ocak 2026 perşembe -> hafta 1, 5 Ocak pazartesi -> hafta 2
assert.equal(periods(Date.UTC(2026,0,1,12)).week, 1); assert.equal(periods(Date.UTC(2026,0,5,12)).week, 2);
const sc = new Score(mem(), clk);
let r = sc.race({ pos: 1, racers: 6, diff: 'zor', track: 'atlama', len: 57.5, laps: 3, time: 60 });
console.log(r); 
// 100*1.5*1*1.3*sqrt(172.5/150)=209 +50 first
assert.equal(r.items[0].v, Math.round(100*1.5*1.3*Math.sqrt(172.5/150))); assert.equal(r.total, r.items.reduce((a, b) => a + b.v, 0)); assert.equal(r.items[1].v, 50);
r = sc.race({ pos: 2, racers: 2, diff: 'kolay', track: 'merkez', len: 49.6, laps: 3, time: 40, record: true, recKey: 'merkez_3' });
console.log(r);
assert.equal(r.items.filter(x => !x.mission).length, 2);
r = sc.race({ pos: 1, racers: 2, diff: 'kolay', track: 'merkez', len: 49.6, laps: 3, time: 40, record: true, recKey: 'merkez_3' });
assert.equal(r.items.filter(x => !x.mission).length, 1, 'rekor günde bir kez');
// çok hızlı = geçersiz
r = sc.race({ pos: 1, racers: 6, diff: 'zor', track: 'merkez', len: 49.6, laps: 3, time: 10 }); assert.equal(r.total, 0);
// takla sınırı
let f = 0; for (let i = 0; i < 50; i++) f += sc.flip(); assert.equal(f, 150);
// günlük sınır
for (let i = 0; i < 30; i++) sc.race({ pos: 1, racers: 6, diff: 'zor', track: 'atlama', len: 57.5, laps: 5, time: 90 });
assert.equal(sc.view.day, RULES.dayCap); console.log('view', sc.view.day, sc.view.week, sc.view.month, sc.view.total);
const sub = sc.submission(); console.log(sub);
assert.equal(decode(sub.day, p.day), 2000); assert.equal(decode(sub.day, p.day + 1), null);
// gece yarısı: gün sıfırlanır, hafta/ay sürer
now = Date.UTC(2026, 11, 22, 21, 1);
assert.equal(sc.view.day, 0); assert.equal(sc.view.week, 2000); assert.equal(sc.view.month, 2000);
// yeni ay
now = Date.UTC(2026, 11, 31, 21, 1);
assert.equal(sc.view.month, 0); assert.equal(periods(now).month, 13);
// adopt
assert.ok(sc.adopt('month', encode(13, 500))); assert.equal(sc.view.month, 500);
assert.ok(!sc.adopt('month', encode(12, 9000)));
assert.ok(sc.adopt('total', 99999)); 
// kalıcılık
const st = mem(); const a = new Score(st, clk); a.flip(); const b = new Score(st, clk); assert.equal(b.view.day, 5);
console.log(left(5*3600e3+12*60e3), '|', left(3*86400e3+2*3600e3), '|', left(30e3));
// sıralama: yeni dönem eskiden büyük
assert.ok(encode(357, 1) > encode(356, 9999)); 

// ---------------- görevler, seviye, madalya
const { missionsFor, level, levelAt, medal, bestMedal, target } = await import('../app/src/main/assets/game/js/progress.js');
for (let d = 1; d < 400; d++) { const m = missionsFor(d); assert.equal(m.length, 3); assert.equal(m[0].v + m[1].v + m[2].v, 100); assert.ok(m[1].track); }
assert.ok(new Set(Array.from({ length: 30 }, (_, d) => missionsFor(d).map(m => m.id).join())).size >= 9, 'görevler çeşitli');
now = Date.UTC(2026, 0, 1, 12);                                  // 1. gün: 10 takla
const store2 = mem(); let q = new Score(store2, clk);
assert.equal(q.missions()[0].id, 'flip10');
assert.equal(q.drive(9, 0).done.length, 0); assert.equal(q.missions()[0].p, 9);
q = new Score(store2, clk); assert.equal(q.missions()[0].p, 9, 'ilerleme kalıcı');
const dr = q.drive(3, 0); assert.equal(dr.done.length, 1); assert.equal(dr.got, 20); assert.equal(q.view.day, 20);
assert.equal(q.drive(20, 0).got, 0, 'ödül bir kez');
now += 86400e3; assert.equal(q.missions().every(m => m.p === 0), true, 'ertesi gün sıfır');
// eski sürümden gelen kayıtta (mis yok) çalışsın
const old = mem(); old.setItem('takla130_puan', JSON.stringify({ day: { k: periods(now).day, pts: 40, flip: 0, first: true, rec: [] }, week: { k: 0, pts: 0 }, month: { k: 0, pts: 0 }, total: 40, races: 1, wins: 0 }));
assert.equal(new Score(old, clk).missions().length, 3); assert.equal(new Score(old, clk).view.day, 40);
// yarışla tamamlanan görev puanı sonuca eklenir ve günlük sınırı aşmaz
for (let d = 0; d < 9; d++) { now += 86400e3; const x = new Score(mem(), clk); let tot = 0; for (const t of ['merkez', 'rampa', 'buyuk', 'yilan', 'sekiz', 'atlama']) tot += x.race({ pos: 1, racers: 6, diff: 'zor', track: t, len: 60, laps: 5, time: 200 }).total; assert.equal(x.view.day, tot); assert.ok(tot <= RULES.dayCap); assert.ok(x.missions().slice(1).every(m => m.done)); }
for (let n = 1; n < 30; n++) { assert.equal(level(levelAt(n)).n, n); assert.equal(level(levelAt(n + 1) - 1).n, n); }
assert.equal(level(0).n, 1);
assert.equal(medal('merkez', 3, target('merkez', 3, 0)), 0); assert.equal(medal('merkez', 3, 74), 1); assert.equal(medal('merkez', 3, 999), -1); assert.equal(medal('merkez', 3, undefined), -1);
assert.equal(bestMedal('merkez', {}), -1); assert.equal(bestMedal('merkez', { merkez_3: { total: 90 }, merkez_1: { total: 20 } }), 0);
// süre yazımı: yuvarlama dakikaya taşınır (1:09,96 -> 1:10,0; eskiden 1:010,0 çıkıyordu)
const { fmt, setLang } = await import('../app/src/main/assets/game/js/i18n.js');
for (const [t, x] of [[0, '0:00,0'], [9.94, '0:09,9'], [9.96, '0:10,0'], [59.94, '0:59,9'], [59.97, '1:00,0'], [69.96, '1:10,0'], [69.9, '1:09,9'], [125.25, '2:05,3'], [600, '10:00,0'], [null, '–']]) assert.equal(fmt(t), x);
await setLang('en'); assert.equal(fmt(69.96), '1:10.0'); await setLang('tr');
console.log('TÜM TESTLER GEÇTİ');
