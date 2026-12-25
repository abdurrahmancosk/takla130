// İlerleme: günlük görevler, seviye ve pist madalyaları (hepsi cihazda hesaplanır, arayüzden bağımsızdır).

// ------------------------------------------------------------------ günlük görevler
// Her gün herkese aynı üç görev: kolay, orta, zor. Ödüller günlük puan sınırına dahildir.
const TRACK_IDS = ['merkez', 'rampa', 'buyuk', 'yilan', 'sekiz', 'atlama'];
const EASY = [{ id: 'race2', t: '{0} yarış bitir', a: [2], n: 2 }, { id: 'flip10', t: '{0} takla at', a: [10], n: 10 }, { id: 'dist', t: '{0} metre sür', a: [300], n: 300 }];
const MID = [{ id: 'podium', t: 'En az 3 rakiple ilk 3\'e gir', n: 1 }, { id: 'track', t: '{0} pistinde yarış bitir', n: 1 }, { id: 'bots5', t: '5 rakiple yarış bitir', n: 1 }];
const HARD = [{ id: 'win', t: 'En az 2 rakibi geçip birinci ol', n: 1 }, { id: 'hard', t: 'Zor botlara karşı ilk 3\'e gir', n: 1 }, { id: 'laps5', t: '5 turluk yarış bitir', n: 1 }];
export function missionsFor(day) {
  const k = Math.max(0, day | 0), g = Math.floor(k / 3);
  return [{ ...EASY[k % 3], v: 20 }, { ...MID[(k + g) % 3], v: 30, track: TRACK_IDS[k % 6] }, { ...HARD[(k + 2 * g + 1) % 3], v: 50 }];
}
// bitirilen yarışın her göreve katkısı
export function raceProgress(m, o) {
  const rivals = Math.max(0, (o.racers || 1) - 1);
  switch (m.id) {
    case 'race2': return 1;
    case 'podium': return rivals >= 3 && o.pos <= 3 ? 1 : 0;
    case 'track': return o.track === m.track ? 1 : 0;
    case 'bots5': return rivals >= 5 ? 1 : 0;
    case 'win': return rivals >= 2 && o.pos === 1 ? 1 : 0;
    case 'hard': return !o.online && o.diff === 'zor' && rivals >= 3 && o.pos <= 3 ? 1 : 0;
    case 'laps5': return o.laps >= 5 ? 1 : 0;
    default: return 0;
  }
}

// ------------------------------------------------------------------ seviye: n. seviye için 100·n·(n−1) toplam puan
export const levelAt = (n) => 100 * n * (n - 1);
export function level(total) {
  const n = Math.floor((1 + Math.sqrt(1 + Math.max(0, total) / 25)) / 2), a = levelAt(n), b = levelAt(n + 1);
  return { n, frac: (total - a) / (b - a), need: b - total };
}
// seviye ile açılan araç renkleri (ilk 8 renk herkese açık)
export const UNLOCKS = [['#ff5fb0', 2], ['#33c5ff', 4], ['#2de08a', 6], ['#2a2e35', 8], ['#d4a72c', 10]];

// ------------------------------------------------------------------ madalyalar
// Tur başına süre (s). Altın: zor botun, gümüş: orta botun, bronz: kolay botun temposu (ölçülmüş), kalkış payı 1,5 s.
const PACE = { merkez: [20.8, 24.5, 33], rampa: [26, 29.5, 40], buyuk: [33.5, 39, 52], yilan: [61, 73, 100], sekiz: [28, 33, 44], atlama: [26, 29.5, 40] };
export const MEDALS = ['Altın', 'Gümüş', 'Bronz'];
export const target = (track, laps, k) => PACE[track][k] * laps + 1.5;
export function medal(track, laps, time) {          // 0 altın, 1 gümüş, 2 bronz, -1 yok
  if (!time || !PACE[track]) return -1;
  return [0, 1, 2].findIndex(k => time <= target(track, laps, k));
}
// bir pistte bütün tur sayılarındaki en iyi madalya
export function bestMedal(track, best) {
  let m = -1;
  for (const laps of [1, 2, 3, 5]) { const b = best[track + '_' + laps], x = medal(track, laps, b && b.total); if (x >= 0 && (m < 0 || x < m)) m = x; }
  return m;
}
