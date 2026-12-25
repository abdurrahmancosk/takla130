// Dil desteği. Kaynak dil Türkçe: çeviri sözlüklerinin anahtarı Türkçe metnin kendisidir (js/lang/<kod>.js).
// Sabit HTML metinleri sayfa açılınca yerinde çevrilir; koddan yazılan metinler L('…') ile çevrilir.
// L('Bugün {0} puan', 340) -> "Today 340 points". Sözlükte olmayan metin Türkçe kalır.

export const LANGS = [
  ['tr', 'Türkçe'], ['en', 'English'], ['es', 'Español'], ['pt', 'Português'], ['fr', 'Français'], ['de', 'Deutsch'],
  ['ru', 'Русский'], ['ar', 'العربية'], ['hi', 'हिन्दी'], ['zh', '中文'], ['ja', '日本語'], ['id', 'Bahasa Indonesia'],
];
const LOCALE = { tr: 'tr-TR', en: 'en-US', es: 'es-ES', pt: 'pt-BR', fr: 'fr-FR', de: 'de-DE', ru: 'ru-RU', ar: 'ar-EG', hi: 'hi-IN', zh: 'zh-CN', ja: 'ja-JP', id: 'id-ID' };
const RTL = new Set(['ar']);

let dict = {};
export let lang = 'tr';
export const locale = () => LOCALE[lang] || 'tr-TR';

export function L(s, ...a) {
  const r = dict[s] ?? s;
  return a.length ? r.replace(/\{(\d)\}/g, (m, i) => (a[+i] ?? '')) : r;
}

// telefonun diline en yakın desteklenen dil
export function detect() {
  const list = (typeof navigator !== 'undefined' && (navigator.languages || [navigator.language])) || [];
  for (const l of list) { const k = String(l || '').toLowerCase().slice(0, 2); if (LANGS.some(x => x[0] === k)) return k; }
  return 'en';
}

// sayılar: 6.200 (tr) / 6,200 (en) ...
export const nf = (n) => Math.round(n).toLocaleString(locale(), { useGrouping: true }).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
export const pct = (n) => (n / 100).toLocaleString(locale(), { style: 'percent' }).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٪', '%');   // %84 (tr) / 84% (en)
export const dec = () => (1.5).toLocaleString(locale()).includes(',') ? ',' : '.';
// süre: 69.96 -> 1:10,0 (önce onda bire yuvarlanır, sonra dakikaya bölünür; yoksa 1:010,0 ya da 0:60,0 çıkar)
export function fmt(t) {
  if (!t && t !== 0) return '–';
  const d = Math.round(t * 10), s = d % 600;
  return `${Math.floor(d / 600)}:${s < 100 ? '0' : ''}${Math.floor(s / 10)}${dec()}${s % 10}`;
}

const orig = new WeakMap(), origAttr = new WeakMap();
function translateDom(root) {
  if (typeof document === 'undefined') return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.parentElement && (/^(SCRIPT|STYLE)$/.test(n.parentElement.tagName) || n.parentElement.closest('[translate=no]')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!orig.has(n)) { const k = n.nodeValue.replace(/\s+/g, ' ').trim(); if (!k || !/[\p{L}]/u.test(k)) continue; orig.set(n, { k, raw: n.nodeValue }); }
    const o = orig.get(n), tr = L(o.k);
    n.nodeValue = tr === o.k ? o.raw : o.raw.replace(/\S[\s\S]*\S|\S/, tr);
  }
  for (const el of root.querySelectorAll('[aria-label],[placeholder],[title]')) {
    let m = origAttr.get(el); if (!m) { m = {}; for (const a of ['aria-label', 'placeholder', 'title']) if (el.hasAttribute(a)) m[a] = el.getAttribute(a); origAttr.set(el, m); }
    for (const [a, v] of Object.entries(m)) el.setAttribute(a, L(v));
  }
}

export async function setLang(code) {
  if (!LANGS.some(x => x[0] === code)) code = 'en';
  try { dict = code === 'tr' ? {} : (await import(`./lang/${code}.js`)).default; } catch (e) { console.warn('dil yüklenemedi', code, e); dict = {}; code = 'tr'; }
  lang = code;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code;
    for (const el of document.querySelectorAll('.screen')) el.dir = RTL.has(code) ? 'rtl' : 'ltr';
    translateDom(document.body);
  }
  return code;
}
