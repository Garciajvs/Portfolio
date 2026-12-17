// Converte os projetos entre o formato do site (projects.js) e o formato de edição do app.
//
// No app, as mídias de um projeto são uma lista só, na ordem em que aparecem na página:
//   [imagem principal, galeria..., (seção "Processo"), imagens..., (seção "Concept"), imagens...]
// Ao salvar, a lista volta para os campos do site: final / finalHD / gallery / process / sections.
import { uid, L } from './util.js';

export const PROCESS_TITLE = { en: 'Process', pt: 'Processo' };

// Endereços que o site já usa para outras páginas.
export const RESERVED_IDS = ['about', 'contact', 'portfolio', 'concept-art', 'illustration', 'images', 'css', 'js', 'studio', 'linknabio'];

export const TYPES = [
  { id: 'concept-art', label: 'Concept Art', category: 'concept-art', subtitle: 'Concept art' },
  { id: 'illustration', label: 'Ilustração', category: 'illustration', subtitle: { en: 'Illustration', pt: 'Ilustração' } },
  { id: 'both', label: 'Os dois', category: ['concept-art', 'illustration'], subtitle: { en: 'Illustration & concept art', pt: 'Ilustração e concept art' } }
];

const KNOWN = ['id', 'title', 'subtitle', 'category', 'thumb', 'final', 'finalHD', 'finalSize', 'finalAlt', 'gallery', 'process', 'sections', 'hidden'];

export function dirname(p) {
  const i = String(p || '').lastIndexOf('/');
  return i > 0 ? p.slice(0, i) : '';
}

const image = (path, hd, size, extra = {}) =>
  ({ uid: uid(), kind: 'image', path, hd: hd || null, size: size === 'fit' ? 'fit' : 'full', extra });
const section = (title, process, extra = {}) =>
  ({ uid: uid(), kind: 'section', title, process, extra });

function itemFromSite(s) {
  if (!s || typeof s !== 'object') return image(String(s), null, 'full');
  if (s.video) {
    const { size, fit, ...data } = s;
    return { uid: uid(), kind: 'video', data, size: size === 'fit' || fit ? 'fit' : 'full' };
  }
  const { src, size, fit, hd, ...extra } = s;
  return image(src, hd, size === 'fit' || fit ? 'fit' : 'full', extra);
}

export function fromSite(p, hidden = false) {
  const extra = {};
  for (const k of Object.keys(p)) if (!KNOWN.includes(k)) extra[k] = p[k];
  const media = [];
  if (p.final) media.push(image(p.final, p.finalHD, p.finalSize, p.finalAlt ? { alt: p.finalAlt } : {}));
  for (const s of p.gallery || []) media.push(itemFromSite(s));
  if (p.process?.length) {
    media.push(section(PROCESS_TITLE, true));
    for (const s of p.process) media.push(itemFromSite(s));
  }
  for (const sec of p.sections || []) {
    const { title, images, ...rest } = sec;
    media.push(section(title ?? '', false, rest));
    for (const s of images || []) media.push(itemFromSite(s));
  }
  return {
    uid: 'p-' + (p.id || uid()),
    id: p.id || '',
    title: p.title ?? '',
    subtitle: p.subtitle ?? '',
    category: p.category,
    hidden,
    thumb: p.thumb ? { path: p.thumb } : null,
    media,
    extra,
    folder: dirname(p.thumb || p.final || '')
  };
}

function itemToSite(it, res) {
  if (it.kind === 'video') {
    const o = { ...it.data };
    if (it.size === 'fit') o.size = 'fit';
    return o;
  }
  const o = { src: res.src(it) };
  if (it.size === 'fit') o.size = 'fit';
  Object.assign(o, it.extra || {});
  return o;
}

// "res" diz o endereço de cada imagem: o caminho no repositório ao publicar,
// ou um endereço temporário na pré-visualização.
export function toSite(m, res) {
  const o = { id: m.id, title: m.title, subtitle: m.subtitle };
  if (m.category != null && !(Array.isArray(m.category) && !m.category.length)) o.category = m.category;
  const thumb = res.thumb(m);
  if (thumb) o.thumb = thumb;
  if ('thumbAlt' in m.extra) o.thumbAlt = m.extra.thumbAlt;
  if ('thumbRatio' in m.extra) o.thumbRatio = m.extra.thumbRatio;

  const media = m.media;
  let i = 0;
  if (media[0]?.kind === 'image') {
    const main = media[0];
    i = 1;
    o.final = res.src(main);
    if (main.extra?.alt) o.finalAlt = main.extra.alt;
    const hd = res.hd(main);
    if (hd) o.finalHD = hd;
    if (main.size === 'fit') o.finalSize = 'fit';
  }
  const gallery = [];
  while (i < media.length && media[i].kind !== 'section') gallery.push(itemToSite(media[i++], res));
  if (gallery.length) o.gallery = gallery;

  // Seções. A de "Processo", se for a primeira, vai no campo "process" (como o site espera);
  // depois de outra seção, vira uma seção comum chamada Process / Processo. Seções vazias são ignoradas.
  let first = true;
  while (i < media.length) {
    const sec = media[i++];
    const items = [];
    while (i < media.length && media[i].kind !== 'section') items.push(itemToSite(media[i++], res));
    if (!items.length) continue;
    if (sec.process && first) o.process = items;
    else (o.sections ||= []).push({ title: sec.process ? PROCESS_TITLE : sec.title, ...sec.extra, images: items });
    first = false;
  }
  for (const k of Object.keys(m.extra)) if (!(k in o)) o[k] = m.extra[k];
  return o;
}

// Todos os arquivos que um projeto (no formato do site) usa.
const FILE_KEYS = new Set(['src', 'thumb', 'final', 'finalHD', 'webm', 'mp4']);
export function filesOf(o, out = []) {
  if (Array.isArray(o)) o.forEach(x => filesOf(x, out));
  else if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string') { if (FILE_KEYS.has(k) && !/^(local(-hd)?|https?|blob):/.test(v)) out.push(v); }
      else filesOf(v, out);
    }
  }
  return out;
}

// Categorias dos filtros do site: o campo "category" ou, sem ele, o subtítulo em inglês.
export function categoriesOf(m) {
  if (m.category) return [].concat(m.category);
  const s = String(L(m.subtitle, 'en')).toLowerCase();
  const out = [];
  if (s.includes('concept')) out.push('concept-art');
  if (s.includes('illustration')) out.push('illustration');
  return out;
}

export function typeOf(m) {
  const c = categoriesOf(m);
  const a = c.includes('concept-art'), b = c.includes('illustration');
  return a && b ? 'both' : a ? 'concept-art' : b ? 'illustration' : '';
}

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// O que falta para o projeto poder aparecer no site.
export function problemsOf(m, all) {
  const out = [];
  if (!String(L(m.title)).trim()) out.push('Falta o título.');
  out.push(...idProblems(m, all));
  if (!m.media.some(x => x.kind === 'image')) out.push('Adicione pelo menos uma imagem.');
  else if (m.media[0].kind !== 'image') out.push('O primeiro item da lista precisa ser uma imagem (a principal).');
  if (!m.thumb) out.push('Falta a thumbnail.');
  return out;
}

export function idProblems(m, all) {
  const out = [];
  if (!m.id) out.push('Falta o endereço da página.');
  else if (m.id !== m.baseId && !ID_RE.test(m.id)) out.push('O endereço só pode ter letras minúsculas, números e hífens.');
  else if (m.id !== m.baseId && RESERVED_IDS.includes(m.id)) out.push(`O endereço “${m.id}” já é usado pelo site.`);
  if (m.id && all.some(o => o !== m && o.id === m.id)) out.push('Outro projeto já usa este endereço.');
  return out;
}
