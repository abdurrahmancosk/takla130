// Google Play Oyunlar bağlantısı (Android: window.TaklaGames). Tarayıcıda yoksa sıralama "yalnızca Android" der.
// Test için adrese ?sahte=1 eklenirse sahte bir tablo kullanılır.
import { periods, decode } from './score.js';

const nat = window.TaklaGames || (location.search.includes('sahte=1') ? fakeNative() : null);
let reqN = 0;
const waitB = new Map(), waitM = new Map(), avatars = new Map(), avatarCbs = new Set();
const listeners = new Set();

export const games = {
  state: { available: !!(nat && nat.available()), signedIn: false, name: '', id: '' },
  native: !!nat,
  on(fn) { listeners.add(fn); },
  onAvatar(fn) { avatarCbs.add(fn); },
  avatar(uri) { return avatars.get(uri) || ''; },
  signIn() { nat && nat.signIn(); },
  refresh() { nat && nat.refresh && nat.refresh(); },
  showAll() { nat && nat.showAll(); },
  submit(sub) { if (nat && this.state.signedIn) nat.submit(JSON.stringify(sub)); },
  // tablo: dönem kodlu tablolarda yalnızca bu dönemin satırları; { rows:[{rank,name,pts,icon,me}], err }
  async board(key, force = false) {
    if (!nat) return { rows: [], err: 'android' };
    const id = 'b' + (++reqN);
    const res = await new Promise((ok) => { waitB.set(id, ok); nat.load(key, id, !!force); setTimeout(() => { if (waitB.has(id)) { waitB.delete(id); ok({ rows: [], err: 'zaman' }); } }, 15000); });
    const p = periods();
    const rows = [];
    for (const r of res.rows || []) {
      const pts = key === 'total' ? r.raw : decode(r.raw, p[key]);
      if (pts == null || pts <= 0) continue;
      rows.push({ rank: r.rank, name: r.name, pts, icon: r.icon, me: !!r.me });
    }
    return { rows, err: res.err };
  },
  // oyuncunun kendi kaydı: { raw, rank } ya da null
  async mine(key) {
    if (!nat || !this.state.signedIn) return null;
    const id = 'm' + (++reqN);
    return new Promise((ok) => { waitM.set(id, ok); nat.playerScore(key, id); setTimeout(() => { if (waitM.has(id)) { waitM.delete(id); ok(null); } }, 15000); });
  },
};

window.onGamesState = (s) => { Object.assign(games.state, s || {}); for (const f of listeners) f(games.state); };
window.onGamesBoard = (id, o) => { const f = waitB.get(id); if (f) { waitB.delete(id); f(o || { rows: [] }); } };
window.onGamesMe = (id, o) => { const f = waitM.get(id); if (f) { waitM.delete(id); f(o); } };
window.onGamesAvatar = (uri, data) => { avatars.set(uri, data); for (const f of avatarCbs) f(uri, data); };

// ------------------------------------------------------------------ sahte tablo (tarayıcıda deneme ve ekran görüntüsü)
function fakeNative() {
  const NAMES = ['KaanDrift', 'Zeynep_42', 'TaklaKralı', 'Mert.RC', 'ElifHız', 'Burak07', 'Deniz', 'AyşeTur', 'Kerem_RC', 'Selin', 'Oğuz', 'Can Rampa', 'İpek', 'Emir', 'Yusuf_T'];
  let signed = false;
  const mine = { day: 0, week: 0, month: 0, total: 0 };
  const call = (fn) => setTimeout(fn, 250);
  return {
    available: () => true,
    refresh() { call(() => window.onGamesState({ available: true, signedIn: signed, name: signed ? 'Sen (Play Oyunlar)' : '', id: 'me' })); },
    signIn() { signed = true; this.refresh(); },
    submit(j) { Object.assign(mine, JSON.parse(j)); },
    showAll() { },
    load(key, id) {
      const p = periods(), scale = { day: 1, week: 5, month: 18, total: 60 }[key];
      const enc = (v) => key === 'total' ? v : p[key] * 1e7 + v;
      const list = NAMES.map((n, i) => ({ name: n, v: Math.round((1900 - i * 120) * scale * (0.9 + ((i * 37) % 10) / 50)), me: false }));
      const myv = key === 'total' ? mine.total : decode(mine[key] || 0, p[key]) || 0;
      if (myv > 0) list.push({ name: 'Sen (Play Oyunlar)', v: myv, me: true });
      list.sort((a, b) => b.v - a.v);
      const rows = list.slice(0, 25).map((x, i) => ({ rank: i + 1, raw: enc(x.v), name: x.name, icon: '', me: x.me }));
      if (key !== 'total') rows.push({ rank: 26, raw: (p[key] - 1) * 1e7 + 99999, name: 'GeçenDönem', icon: '' });
      call(() => window.onGamesBoard(id, { rows }));
    },
    playerScore(key, id) {
      const p = periods(), myv = key === 'total' ? mine.total : decode(mine[key] || 0, p[key]) || 0;
      if (!myv) { call(() => window.onGamesMe(id, null)); return; }
      const scale = { day: 1, week: 5, month: 18, total: 60 }[key];
      let rank = 1; NAMES.forEach((n, i) => { if (Math.round((1900 - i * 120) * scale * (0.9 + ((i * 37) % 10) / 50)) > myv) rank++; });
      call(() => window.onGamesMe(id, { raw: mine[key], rank }));
    },
  };
}
