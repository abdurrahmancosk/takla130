// Google Play köprüsü (Android: window.TaklaStore): uygulama içi değerlendirme. Tarayıcıda hiçbir şey yapmaz.
const T = window.TaklaStore, KEY = 'takla130_degerlendirme', WAIT = 90 * 86400e3;
export const store = {
  // Oyuncu en az 4 yarış bitirdiyse ve bu yarışı kazandıysa, en çok 90 günde bir. Pencereyi gösterip göstermemeye Google karar verir.
  wantReview(races, won) {
    if (!T || !won || races < 4) return false;
    try { return Date.now() - (+localStorage.getItem(KEY) || 0) > WAIT; } catch (e) { return false; }
  },
  review() { try { localStorage.setItem(KEY, String(Date.now())); T.review(); } catch (e) { /* köprü yok */ } },
};
