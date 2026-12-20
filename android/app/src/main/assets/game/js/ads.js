// Reklam yerleşimi (Android kabuğundaki TaklaAds köprüsü; tarayıcıda hiçbir şey yapmaz).
// Kurallar:
//  - banner yalnızca menü ekranlarında; sürüşte, duraklatmada ve sonuç tablosunda yok
//  - geçiş reklamı yalnızca tek kişilik yarış bitip oyuncu bir düğmeye bastığında,
//    ilk yarıştan sonra ve en az 4 dakika arayla; çok oyunculu yarışta hiç (diğerleri bekler)
const A = window.TaklaAds;
const GAP_MS = 4 * 60 * 1000;
let races = 0;
let lastShown = performance.now();

export const ads = {
  available: !!A,
  banner(on) { try { A && A.setBanner(!!on); } catch (e) { /* köprü yok */ } },
  raceFinished() { races++; },
  // then() reklam kapandıktan sonra (ya da reklam yoksa hemen) çağrılır
  afterRace(then) {
    const now = performance.now();
    if (!A || races < 2 || now - lastShown < GAP_MS) { then(); return; }
    let done = false;
    const go = () => { if (done) return; done = true; window.__adDone = null; then(); };
    window.__adDone = () => { lastShown = performance.now(); go(); };
    let shown = false;
    try { shown = A.showInterstitial('__adDone'); } catch (e) { shown = false; }
    if (!shown) go();
  },
  privacyRequired() { try { return !!(A && A.privacyRequired()); } catch (e) { return false; } },
  privacyOptions() { try { A && A.privacyOptions(); } catch (e) { /* */ } },
  privacyPolicy() {
    if (A) { try { A.openPrivacyPolicy(); return; } catch (e) { /* */ } }
    window.open('https://github.com/abdurrahmancosk/takla130/blob/main/GIZLILIK.md', '_blank');
  },
};

window.setAdInset = (h) => document.documentElement.style.setProperty('--ad-b', (h || 0) + 'px');
