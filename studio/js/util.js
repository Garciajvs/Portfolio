// Funções pequenas usadas em todo o app.

export const esc = (s = '') =>
  String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// "Bjorn, the Berserker!" -> "bjorn-the-berserker"
export function slugify(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}

// Textos do site podem ser "texto" (vale para os dois idiomas) ou { en, pt }.
export function L(v, lang = 'en') {
  if (v && typeof v === 'object') return v[lang] ?? v.en ?? '';
  return v ?? '';
}
// Só o texto em português, quando ele é diferente do inglês.
export function ptOf(v) {
  return v && typeof v === 'object' && v.pt && v.pt !== v.en ? v.pt : '';
}
// Junta inglês e português: se o português estiver vazio ou igual, fica um texto simples.
export function bi(en, pt) {
  en = String(en || '').trim();
  pt = String(pt || '').trim();
  return pt && pt !== en ? { en, pt } : en;
}

export const baseName = name => String(name || '').replace(/\.[^.]+$/, '');

export function fmtBytes(n) {
  if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
  return (n / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
