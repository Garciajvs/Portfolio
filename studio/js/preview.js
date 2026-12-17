// Pré-visualização do site: monta uma cópia da página dentro de um <iframe>, usando o CSS
// de verdade do site (carregado do endereço do site) e os projetos como estão no app,
// inclusive o que ainda não foi publicado.
import { esc } from './util.js';

// projects: projetos visíveis, já no formato do site, com endereços completos das imagens.
// extra: um projeto oculto que se quer ver (só a página dele; ele não entra na grade).
export function previewDoc({ projects, extra = null, siteUrl, lang = 'en', start = '' }) {
  const data = JSON.stringify({ projects, extra, lang, start, year: new Date().getFullYear() }).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="${lang === 'pt' ? 'pt-BR' : 'en'}">
<head>
<meta charset="utf-8">
<base href="${esc(siteUrl)}/">
<script>addEventListener('error', function (e) { try { parent.__pvImgError && parent.__pvImgError(e); } catch (_) {} }, true);</script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Inter:wght@400;500&display=swap">
<link rel="stylesheet" href="css/style.css">
<style>
  figure img { cursor: default !important; }
  .pv-note { max-width: 1200px; margin: 0 auto 20px; padding: 10px 14px; border-radius: 8px;
    background: rgba(240,83,31,.12); border: 1px solid rgba(240,83,31,.4); color: #f3c9b8;
    font: 500 14px/1.4 Inter, system-ui, sans-serif; }
  .pv-other { max-width: 640px; margin: 60px auto; text-align: center; color: #9a9a9a; font: 500 15px Inter, system-ui, sans-serif; }
</style>
</head>
<body>
<header class="top">
  <a class="mark" href="/"><img id="logo" src="images/logo/garcia-1.png" alt="Garcia"></a>
  <nav class="nav">
    <a href="/" data-nav="home"></a>
    <a href="/about" data-nav="about"></a>
    <a href="/contact" data-nav="contact"></a>
  </nav>
  <div class="lang" role="group">
    <button type="button" data-lang="en">EN</button><span aria-hidden="true">/</span><button type="button" data-lang="pt">PT</button>
  </div>
</header>
<main id="view"></main>
<footer class="foot"><span id="copy"></span></footer>
<script type="application/json" id="pv-data">${data}</script>
<script>${RUNTIME}</script>
</body>
</html>`;
}

// Roda dentro do iframe. Reproduz o que o js/main.js do site desenha (grade e página do projeto).
const RUNTIME = String.raw`(() => {
  const D = JSON.parse(document.getElementById('pv-data').textContent);
  const P = D.projects;
  let LANG = D.lang, page = D.start || '';
  const T = {
    en: { back: '← Back to portfolio', process: 'Process', more: 'More projects', all: 'All', concept: 'Concept Art', illu: 'Illustration', nav: ['Portfolio', 'About', 'Contact me'], other: 'The About and Contact pages are not edited by this app.', hidden: 'This project is hidden: it is saved, but does not appear on the site.' },
    pt: { back: '← Voltar ao portfólio', process: 'Processo', more: 'Mais projetos', all: 'Todos', concept: 'Concept Art', illu: 'Ilustração', nav: ['Portfólio', 'Sobre', 'Contato'], other: 'As páginas Sobre e Contato não são editadas por este app.', hidden: 'Este projeto está oculto: fica guardado, mas não aparece no site.' }
  };
  const t = k => T[LANG][k];
  const L = v => (v && typeof v === 'object' ? (v[LANG] ?? v.en) : (v ?? ''));
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const view = document.getElementById('view');
  const img = (src, alt) => src ? '<img src="' + esc(src) + '" alt="' + esc(L(alt)) + '" loading="lazy">' : '<div class="missing">Image missing</div>';
  const video = s => '<video autoplay muted loop playsinline preload="metadata" width="' + s.width + '" height="' + s.height + '">' +
    (s.video.webm ? '<source src="' + esc(s.video.webm) + '" type="video/webm">' : '') +
    (s.video.mp4 ? '<source src="' + esc(s.video.mp4) + '" type="video/mp4">' : '') + '</video>';
  function cats(p) {
    if (p.category) return [].concat(p.category);
    const s = String((p.subtitle && p.subtitle.en) || p.subtitle || '').toLowerCase();
    const out = [];
    if (s.includes('concept')) out.push('concept-art');
    if (s.includes('illustration')) out.push('illustration');
    return out;
  }
  const FILTERS = [['portfolio', 'all'], ['concept-art', 'concept'], ['illustration', 'illu']];
  function home(filter) {
    const shown = filter === 'portfolio' ? P : P.filter(p => cats(p).includes(filter));
    view.innerHTML = '<nav class="filters">' + FILTERS.map(([id, k]) =>
      '<a href="/' + (id === 'portfolio' ? '' : id) + '"' + (id === filter ? ' class="on"' : '') + '>' + esc(t(k)) + '</a>').join('') + '</nav>' +
      '<section class="grid">' + shown.map(p =>
        '<a class="card" href="/' + esc(p.id) + '" style="aspect-ratio: ' + (p.thumbRatio || 1) + '">' + img(p.thumb, p.thumbAlt) +
        '<div class="info"><h2>' + esc(L(p.title)) + '</h2><span>' + esc(L(p.subtitle)) + '</span></div></a>').join('') + '</section>';
  }
  function project(p, hidden) {
    const i = P.indexOf(p);
    const others = (i < 0 ? P : [...P.slice(i + 1), ...P.slice(0, i)]).slice(0, 6);
    const fig = list => list.map(s => '<figure class="' + (s.narrow ? 'narrow' : '') + ' ' + ((s.size || (s.fit ? 'fit' : 'full')) === 'fit' ? 'fit' : '') + '">' +
      (s.video ? video(s) : img(s.src, s.alt)) + (s.caption ? '<figcaption>' + esc(L(s.caption)) + '</figcaption>' : '') + '</figure>').join('');
    const process = p.process || [];
    view.innerHTML = (hidden ? '<p class="pv-note">' + esc(t('hidden')) + '</p>' : '') +
      '<article class="project"><a class="back" href="/">' + esc(t('back')) + '</a>' +
      '<h1>' + esc(L(p.title)) + '</h1><p class="kicker">' + esc(L(p.subtitle)) + '</p>' +
      (p.final ? '<figure class="' + (p.finalSize === 'fit' ? 'fit' : '') + '">' + img(p.final, p.finalAlt) + '</figure>' : '') +
      fig(p.gallery || []) +
      (process.length ? '<h2 class="section-title">' + esc(t('process')) + '</h2>' : '') + fig(process) +
      (p.sections || []).map(sec => '<h2 class="section-title">' + esc(L(sec.title)) + '</h2>' + fig(sec.images || [])).join('') +
      '<nav class="more"><h2>' + esc(t('more')) + '</h2><div class="more-grid">' + others.map(o =>
        '<a class="more-card" href="/' + esc(o.id) + '">' + img(o.thumb, o.thumbAlt) + '<span>' + esc(L(o.title)) + '</span></a>').join('') +
      '</div></nav></article>';
  }
  function render() {
    document.documentElement.lang = LANG === 'pt' ? 'pt-BR' : 'en';
    document.querySelectorAll('[data-nav]').forEach((a, i) => { a.textContent = t('nav')[i]; });
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === LANG)));
    document.getElementById('copy').textContent = '© ' + D.year + ' João Victor Garcia';
    const p = P.find(x => x.id === page);
    if (p) project(p, false);
    else if (D.extra && D.extra.id === page) project(D.extra, true);
    else if (page === 'about' || page === 'contact') view.innerHTML = '<p class="pv-other">' + esc(t('other')) + '</p>';
    else home(FILTERS.some(f => f[0] === page) ? page : 'portfolio');
    const active = page === 'about' || page === 'contact' ? page : 'home';
    document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === active));
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    e.preventDefault();
    const href = a.getAttribute('href');
    if (href.startsWith('/')) { page = href.replace(/^\/+|\/+$/g, ''); render(); scrollTo(0, 0); parent.postMessage({ pvPage: page }, '*'); }
  });
  document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
    LANG = b.dataset.lang; render(); parent.postMessage({ pvLang: LANG }, '*');
  }));
  render();
})();`;
