// Send to Portfolio: envia e organiza os projetos do portfolio (site Site-Portfolio no GitHub).
//
// Como funciona:
//  - Ao abrir, o app lê do GitHub o js/projects.js do site (projetos que aparecem) e o arquivo
//    .portfolio-studio/hidden-projects.json (projetos ocultos e a ordem completa).
//  - Tudo o que você muda fica salvo neste aparelho até apertar Publicar.
//  - Publicar prepara as imagens novas e faz um único commit no GitHub. O GitHub Actions do site
//    então envia tudo para a HostGator.
import { esc, uid, debounce, slugify, L, ptOf, bi, baseName, plural } from './util.js';
import { I } from './icons.js';
import { openDb, deleteDb, kv, blobs } from './db.js';
import { parseProjectsFile, writeProjectsFile } from './format.js';
import { fromSite, toSite, filesOf, problemsOf, idProblems, typeOf, TYPES, PROCESS_TITLE, RESERVED_IDS } from './model.js';
import { GitHubRepo, gitBlobSha } from './repo.js';
import { importImage, resizeImage, cropImage, centerRect, MAX_W, HD_W, HD_MIN, THUMB } from './images.js';
import { makeSortable } from './sortable.js';
import { openCropper } from './cropper.js';
import { previewDoc } from './preview.js';
import { modal, confirmDlg, toast } from './ui.js';

const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');
const DB_NAME = DEMO ? 'send-to-portfolio-demo' : 'send-to-portfolio';

const DEFAULTS = {
  owner: 'Garciajvs',
  repo: 'Portfolio',
  branch: 'main',
  token: '',
  siteUrl: 'https://artistgarcia.com',
  projectsPath: 'js/projects.js',
  hiddenPath: '.portfolio-studio/hidden-projects.json'
};

const S = {
  settings: { ...DEFAULTS },
  repo: null,
  base: null,       // último estado publicado: { commit, projectsSha, hiddenSha, header, tail, order }
  projects: [],     // todos os projetos, na ordem do site (ocultos no meio, onde estavam)
  removed: [],      // arquivos a apagar no próximo Publicar (se nenhum projeto ainda usar)
  deleted: [],      // projetos publicados que foram excluídos: { uid, title }
  route: { name: 'grid' },
  filter: 'all',
  pv: { device: 'desktop', lang: 'en', page: '' },
  loading: true,
  loadError: '',
  offline: false,
  remoteChanged: false,
  busy: false
};

// ---------- Endereços das imagens ----------

const urls = new Map();       // imagens novas guardadas no aparelho -> endereço temporário
const published = new Map();  // imagens recém-publicadas -> endereço temporário (até o site atualizar)
const fromRepo = new Map();   // imagens baixadas pelo GitHub quando o site não as tem (promessas)
const fromRepoUrl = new Map(); // as que já chegaram: usadas direto, sem tentar o site de novo

const siteBase = () => S.settings.siteUrl.replace(/\/+$/, '');
const siteUrl = path => published.get(path) || fromRepoUrl.get(path) || `${siteBase()}/${String(path).split('/').map(encodeURIComponent).join('/')}`;
const localUrl = key => urls.get(key) || '';
const itemUrl = it => (it.localId ? localUrl('prev:' + it.localId) : it.path ? siteUrl(it.path) : '');
const thumbUrl = m => (!m.thumb ? '' : m.thumb.localId ? localUrl('thumb:' + m.thumb.localId) : siteUrl(m.thumb.path));
const pathAttr = p => (p ? `data-path="${esc(p)}"` : '');

async function loadLocalUrl(key) {
  if (urls.has(key)) return urls.get(key);
  const b = await blobs.get(key);
  if (!b) return '';
  const u = URL.createObjectURL(b);
  urls.set(key, u);
  return u;
}
function setLocalBlob(key, blob) {
  const old = urls.get(key);
  if (old) URL.revokeObjectURL(old);
  urls.set(key, URL.createObjectURL(blob));
  return blobs.set(key, blob);
}
async function dropLocal(id) {
  for (const k of ['orig:', 'prev:', 'thumb:']) {
    const u = urls.get(k + id);
    if (u) { URL.revokeObjectURL(u); urls.delete(k + id); }
    await blobs.del(k + id).catch(() => {});
  }
}

// Se a imagem ainda não está no site (acabou de ser publicada, ou o endereço do site está errado),
// busca direto no GitHub.
function imgFallback(e) {
  const el = e.target;
  if (el?.tagName !== 'IMG' || el.dataset.fb || !S.repo) return;
  // Na pré-visualização as imagens não têm data-path: o caminho sai do endereço do site.
  const prefix = siteBase() + '/';
  const p = el.dataset.path || (el.src.startsWith(prefix) ? decodeURIComponent(el.src.slice(prefix.length).split(/[?#]/)[0]) : '');
  if (!p) return;
  el.dataset.fb = '1';
  if (!fromRepo.has(p)) {
    fromRepo.set(p, S.repo.readBlob(p).then(b => {
      const u = URL.createObjectURL(b);
      fromRepoUrl.set(p, u);
      return u;
    }).catch(() => ''));
  }
  fromRepo.get(p).then(u => { if (u) el.src = u; else el.classList.add('broken'); });
}
document.addEventListener('error', imgFallback, true);
window.__pvImgError = imgFallback; // chamado de dentro da pré-visualização

// ---------- Estado: comparação com o que está publicado ----------

const SIG = {
  src: it => (it.localId ? 'local:' + it.localId : it.path),
  hd: it => (it.localId ? (it.w > HD_MIN ? 'local-hd:' + it.localId : undefined) : it.hd || undefined),
  thumb: m => (!m.thumb ? undefined : m.thumb.localId ? 'local:' + m.thumb.localId : m.thumb.path)
};
const sig = m => JSON.stringify(toSite(m, SIG));

function markBase(m) {
  m.baseSig = sig(m);
  m.baseHidden = m.hidden;
  m.baseId = m.id;
}
function statusOf(m) {
  if (!m.baseSig) return 'new';
  return sig(m) !== m.baseSig || m.hidden !== m.baseHidden ? 'edited' : null;
}
function orderChanged() {
  const cur = S.projects.filter(m => m.baseSig).map(m => m.uid);
  const base = (S.base?.order || []).filter(u => cur.includes(u));
  return base.join('|') !== cur.join('|');
}
function changeCount() {
  return S.projects.filter(statusOf).length + S.deleted.length + (orderChanged() ? 1 : 0);
}
const current = () => (S.route.name === 'editor' ? S.projects.find(m => m.uid === S.route.uid) : null);

// ---------- Salvar no aparelho ----------

const wsKey = () => `ws:${S.settings.owner}/${S.settings.repo}@${S.settings.branch}`;
async function saveNow() {
  try {
    await kv.set(wsKey(), { v: 1, base: S.base, projects: S.projects, removed: S.removed, deleted: S.deleted });
  } catch (e) {
    toast('Não consegui salvar neste aparelho: ' + e.message, 'error');
  }
}
const saveSoon = debounce(saveNow, 350);

// ---------- Carregar do GitHub ----------

function mergeOrder(vis, hid, order) {
  const hidById = new Map(hid.map(m => [m.id, m]));
  const visIds = new Set(vis.map(m => m.id));
  const out = [], used = new Set();
  let vi = 0;
  // Os projetos do site ficam na ordem do projects.js; os ocultos voltam para onde estavam.
  for (const id of order) {
    if (hidById.has(id) && !used.has(id)) { out.push(hidById.get(id)); used.add(id); }
    else if (visIds.has(id) && vi < vis.length) out.push(vis[vi++]);
  }
  while (vi < vis.length) out.push(vis[vi++]);
  for (const m of hid) if (!used.has(m.id)) out.push(m);
  return out;
}

async function loadRemote() {
  const s = S.settings;
  const head = await S.repo.head();
  const [pf, hf] = await Promise.all([S.repo.readText(s.projectsPath, head), S.repo.readText(s.hiddenPath, head)]);
  if (!pf) throw new Error(`Não encontrei o arquivo ${s.projectsPath} no repositório.`);
  const parsed = parseProjectsFile(pf.text);
  let hidden = { order: [], projects: [] };
  if (hf) {
    try { hidden = JSON.parse(hf.text); } catch { throw new Error(`O arquivo ${s.hiddenPath} está com defeito (não é um JSON válido).`); }
  }
  const projects = mergeOrder(parsed.projects.map(p => fromSite(p, false)), (hidden.projects || []).map(p => fromSite(p, true)), hidden.order || []);
  const seen = new Set();
  for (const m of projects) {
    while (seen.has(m.uid)) m.uid += '~';
    seen.add(m.uid);
    markBase(m);
  }
  // Imagens de um trabalho local antigo que foi descartado
  for (const m of S.projects) {
    for (const it of m.media) if (it.localId) await dropLocal(it.localId);
    if (m.thumb?.localId) await dropLocal(m.thumb.localId);
  }
  S.projects = projects;
  S.removed = [];
  S.deleted = [];
  S.base = { commit: head, projectsSha: pf.sha, hiddenSha: hf?.sha || null, header: parsed.header, tail: parsed.tail, order: projects.map(m => m.uid) };
  S.remoteChanged = false;
  await saveNow();
}

async function preloadLocal() {
  for (const m of S.projects) {
    for (const it of m.media) if (it.localId) await loadLocalUrl('prev:' + it.localId);
    if (m.thumb?.localId) await loadLocalUrl('thumb:' + m.thumb.localId);
  }
}

async function makeRepo() {
  if (DEMO) {
    const { createMockRepo } = await import('./mock-repo.js');
    return createMockRepo(siteBase(), S.settings);
  }
  return new GitHubRepo(S.settings);
}

async function start() {
  S.loading = true;
  S.loadError = '';
  render();
  try {
    S.repo = await makeRepo();
  } catch (e) {
    S.loading = false; S.loadError = e.message; render(); return;
  }
  const ws = await kv.get(wsKey());
  if (ws?.base) {
    Object.assign(S, { base: ws.base, projects: ws.projects || [], removed: ws.removed || [], deleted: ws.deleted || [] });
    await preloadLocal();
    S.loading = false;
    render();
  }
  try {
    if (!ws?.base || changeCount() === 0) await loadRemote();
    else S.remoteChanged = (await S.repo.head()) !== S.base.commit;
    S.offline = false;
  } catch (e) {
    if (ws?.base) {
      S.offline = !!e.offline;
      toast(e.offline ? 'Sem conexão: usando a cópia salva neste aparelho.' : e.message, e.offline ? '' : 'error');
    } else {
      S.loadError = e.message;
    }
  }
  S.loading = false;
  render();
}

// Ao voltar para o app (trocou de janela, desbloqueou o celular): se não há nada pendente aqui,
// pega as novidades publicadas por outro aparelho.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !S.repo || !S.base || S.busy || document.querySelector('.modal-back')) return;
  try {
    const head = await S.repo.head();
    if (head === S.base.commit) { S.offline = false; return; }
    if (changeCount() === 0) { await loadRemote(); render(); toast('Projetos atualizados com o que está no GitHub.'); }
    else if (!S.remoteChanged) { S.remoteChanged = true; render(); }
  } catch { /* sem internet: tudo bem */ }
});

// ---------- Rotas ----------

function parseRoute() {
  const [a, b] = location.hash.replace(/^#\/?/, '').split('/');
  if (a === 'p' && b) return { name: 'editor', uid: decodeURIComponent(b) };
  if (a === 'preview') return { name: 'preview', uid: b ? decodeURIComponent(b) : '' };
  return { name: 'grid' };
}
addEventListener('hashchange', () => {
  const prev = S.route.name;
  S.route = parseRoute();
  S.pv.for = null;
  render();
  if (prev !== S.route.name || S.route.name === 'editor') scrollTo(0, 0);
});
const go = hash => { location.hash = hash; };

// ---------- Desenho das telas ----------

function render() {
  const root = document.getElementById('app');
  if (!S.settings.token && !DEMO) { root.innerHTML = connectView(); return; }
  let body;
  if (S.loading && !S.projects.length) body = loadingView();
  else if (S.loadError && !S.projects.length) body = errorView();
  else if (S.route.name === 'editor') {
    const m = current();
    if (!m) { go('#/'); return; }
    body = editorView(m);
  } else if (S.route.name === 'preview') body = previewView();
  else body = gridView();
  root.innerHTML = topbar() + `<main class="page page-${S.route.name}">${body}</main>`;
  afterRender();
}

function afterRender() {
  if (S.route.name === 'grid' && S.filter === 'all') {
    const g = document.getElementById('pgrid');
    if (g) makeSortable(g, { items: '.pcard[data-uid]', onSort: moveProject });
  }
  if (S.route.name === 'editor') {
    const list = document.getElementById('mlist');
    if (list) makeSortable(list, { items: '.mrow', axis: 'y', onSort: moveMedia });
  }
  if (S.route.name === 'preview') loadPreview();
}

// Atualiza só o cabeçalho (contador de alterações) sem redesenhar a tela.
function refreshTop() {
  const old = document.querySelector('.topbar');
  if (!old) return;
  const t = document.createElement('div');
  t.innerHTML = topbar();
  old.replaceWith(t.firstElementChild);
}

function topbar() {
  const n = changeCount();
  const r = S.route.name;
  return `
  <header class="topbar">
    <a class="brand" href="#/" aria-label="Send to Portfolio, início">
      <img class="brand-mark" src="icons/icon-192.png" alt="">
      <span class="brand-name">Send to Portfolio${DEMO ? ' <em class="demo-tag">demo</em>' : ''}</span>
    </a>
    <nav class="tabs">
      <a class="tab ${r !== 'preview' ? 'on' : ''}" href="#/">${I.image}<span>Projetos</span></a>
      <a class="tab ${r === 'preview' ? 'on' : ''}" href="#/preview">${I.eye}<span>Pré-visualizar</span></a>
    </nav>
    <div class="top-right">
      <span class="sync ${n ? 'dirty' : ''} ${S.offline ? 'off' : ''}">
        <span class="dot"></span><span class="sync-text">${S.offline ? 'Sem conexão' : n ? `${plural(n, 'alteração', 'alterações')} para publicar` : 'Tudo publicado'}</span>
      </span>
      <button class="btn primary publish-btn" data-act="publish" ${n ? '' : 'disabled'}>${I.upload}<span>Publicar</span>${n ? `<b class="count">${n}</b>` : ''}</button>
      <button class="btn icon ghost" data-act="settings" title="Configurações" aria-label="Configurações">${I.gear}</button>
    </div>
  </header>`;
}

function loadingView() {
  return `<div class="pgrid skeleton">${'<div class="pcard sk"></div>'.repeat(10)}</div>`;
}

function errorView() {
  return `
  <div class="empty-state">
    ${I.alert}
    <h2>Não consegui carregar os projetos</h2>
    <p>${esc(S.loadError)}</p>
    <div class="row"><button class="btn primary" data-act="retry">${I.refresh} Tentar de novo</button>
    <button class="btn" data-act="settings">${I.gear} Configurações</button></div>
  </div>`;
}

function banners() {
  let out = '';
  if (S.remoteChanged && changeCount()) {
    out += `<div class="banner warn">${I.alert}<div><strong>O portfolio mudou no GitHub</strong> (talvez por outro aparelho) depois que você começou a editar aqui.
      Ao publicar, você escolhe se as suas alterações substituem as de lá.</div>
      <button class="btn" data-act="discard">Descartar as minhas e recarregar</button></div>`;
  }
  if (S.offline) out += `<div class="banner">${I.cloudOff}<div>Sem conexão com o GitHub. Você pode continuar editando; para publicar, precisa de internet.</div><button class="btn" data-act="retry">Tentar de novo</button></div>`;
  return out;
}

// ----- Grade de projetos -----

function gridView() {
  const all = S.projects;
  const live = all.filter(m => !m.hidden);
  const list = S.filter === 'live' ? live : S.filter === 'hidden' ? all.filter(m => m.hidden) : all;
  const pos = new Map(live.map((m, i) => [m.uid, i + 1]));
  const touch = matchMedia('(pointer: coarse)').matches;
  const filters = [['all', 'Todos', all.length], ['live', 'No site', live.length], ['hidden', 'Ocultos', all.length - live.length]];
  return `
  ${banners()}
  <div class="page-head">
    <h1 class="title">Projetos</h1>
    <div class="seg" role="group" aria-label="Filtrar projetos">
      ${filters.map(([id, label, n]) => `<button data-act="filter" data-filter="${id}" class="${S.filter === id ? 'on' : ''}">${label} <small>${n}</small></button>`).join('')}
    </div>
    <button class="btn primary-outline new-btn" data-act="new">${I.plus}<span>Novo projeto</span></button>
  </div>
  <p class="hint">${I.move}<span>${S.filter === 'all'
    ? (touch ? 'Segure uma thumbnail e arraste para mudar a ordem do site. Toque para editar.' : 'Arraste as thumbnails para mudar a ordem em que aparecem no site. Clique para editar.')
    : 'Para mudar a ordem, volte para “Todos”.'} Use o olho para esconder ou mostrar no site.</span></p>
  <div class="pgrid" id="pgrid">
    ${S.filter !== 'hidden' ? `<button class="pcard add" data-act="new">${I.plus}<strong>Novo projeto</strong><span>ou solte imagens aqui</span></button>` : ''}
    ${list.map(m => card(m, pos.get(m.uid))).join('')}
  </div>
  ${!list.length && S.filter === 'hidden' ? '<p class="hint center">Nenhum projeto oculto. Use o olho num projeto para tirá-lo do site sem apagar.</p>' : ''}`;
}

function card(m, pos) {
  const st = statusOf(m);
  const t = L(m.title);
  const u = thumbUrl(m);
  return `
  <div class="pcard ${m.hidden ? 'is-hidden' : ''}" data-uid="${esc(m.uid)}" data-act="open" tabindex="0" role="button" aria-label="Editar ${esc(t || 'projeto sem título')}">
    ${u ? `<img class="cover" src="${esc(u)}" ${m.thumb?.localId ? '' : pathAttr(m.thumb?.path)} alt="" draggable="false" loading="lazy">`
        : `<div class="no-thumb">${I.image}<span>Sem thumbnail</span></div>`}
    <div class="shade"></div>
    <span class="pos" title="${m.hidden ? 'Oculto: não aparece no site' : `Posição ${pos} no site`}">${m.hidden ? I.eyeOff : String(pos).padStart(2, '0')}</span>
    <div class="badges">
      ${st === 'new' ? '<span class="badge new">Novo</span>' : st === 'edited' ? '<span class="badge edit">Editado</span>' : ''}
      ${m.hidden ? '<span class="badge hidden">Oculto</span>' : ''}
    </div>
    <div class="meta"><h3>${esc(t) || '<em>Sem título</em>'}</h3><span class="sub">${esc(L(m.subtitle))}</span></div>
    <button class="eye" data-act="toggle-hidden" data-uid="${esc(m.uid)}" title="${m.hidden ? 'Mostrar no site' : 'Esconder do site'}" aria-label="${m.hidden ? 'Mostrar no site' : 'Esconder do site'}">${m.hidden ? I.eyeOff : I.eye}</button>
  </div>`;
}

function moveProject(from, to) {
  const [m] = S.projects.splice(from, 1);
  S.projects.splice(to, 0, m);
  saveSoon();
  render();
}

// ----- Editor do projeto -----

function editorView(m) {
  const host = siteBase().replace(/^https?:\/\//, '');
  const hasImages = m.media.some(x => x.kind === 'image');
  const hasProcess = m.media.some(x => x.kind === 'section' && x.process);
  return `
  ${banners()}
  <div class="ed-head">
    <a class="btn ghost back-btn" href="#/">${I.back}<span>Projetos</span></a>
    <h1 class="title ed-title" id="ed-title">${esc(L(m.title)) || 'Novo projeto'}</h1>
    <span id="ed-status">${statusBadge(m)}</span>
    <div class="ed-actions">
      <a class="btn" href="#/preview/${encodeURIComponent(m.uid)}">${I.eye}<span>Pré-visualizar</span></a>
      <button class="btn icon ghost danger" data-act="delete-project" title="Excluir projeto" aria-label="Excluir projeto">${I.trash}</button>
    </div>
  </div>
  <div class="editor">
    <section class="ed-media">
      <div class="panel">
        <div class="panel-head">
          <h2>${I.image} Imagens <span class="muted" id="media-count">${mediaCount(m)}</span></h2>
        </div>
        <p class="hint small">A primeira imagem é a principal do projeto. Arraste pela alça ${I.grip} (ou o item todo, com o mouse) para mudar a ordem.</p>
        <div class="mlist" id="mlist">${mediaRows(m)}</div>
        <div class="dropzone" data-act="pick-files" id="dropzone" role="button" tabindex="0">
          ${I.upload}
          <strong>Arraste imagens aqui</strong>
          <span>ou clique para escolher · JPG, PNG ou WebP · várias de uma vez</span>
        </div>
        <input type="file" id="file-input" accept="image/*" multiple hidden>
        <div class="add-row">
          <button class="btn" data-act="add-section">${I.section} Adicionar seção</button>
          ${hasProcess ? '' : `<button class="btn" data-act="add-process">${I.section} Seção “Processo”</button>`}
        </div>
      </div>
    </section>
    <aside class="ed-side">
      <div class="panel">
        <h2>Detalhes</h2>
        <label class="field"><span>Título</span>
          <input class="input" data-field="title-en" value="${esc(L(m.title, 'en'))}" placeholder="Ex.: Bjorn, the Berserker" autocomplete="off"></label>
        <details class="pt-title" ${ptOf(m.title) ? 'open' : ''}><summary>Título diferente em português</summary>
          <input class="input" data-field="title-pt" value="${esc(ptOf(m.title))}" placeholder="Igual ao inglês" autocomplete="off"></details>
        <div class="field"><span>Tipo de projeto</span><div class="chips" id="type-chips">${typeChips(m)}</div>
          <small class="field-note">Define em qual filtro do site o projeto aparece.</small></div>
        <div class="field"><span>Subtítulo <em>(aparece no card e na página)</em></span>
          <div class="lang-input"><b>EN</b><input class="input" data-field="sub-en" value="${esc(L(m.subtitle, 'en'))}" placeholder="Ex.: Concept art" autocomplete="off"></div>
          <div class="lang-input"><b>PT</b><input class="input" data-field="sub-pt" value="${esc(ptOf(m.subtitle))}" placeholder="Igual ao inglês" autocomplete="off"></div>
        </div>
        <label class="field"><span>Endereço da página</span>
          <div class="prefixed"><span>${esc(host)}/</span><input class="input" data-field="id" value="${esc(m.id)}" placeholder="nome-do-projeto" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
          <small class="field-note" id="id-note">${idNote(m)}</small></label>
      </div>
      <div class="panel">
        <h2>Thumbnail</h2>
        <div class="thumb-preview" id="thumb-preview">${thumbPreview(m)}</div>
        <button class="btn full" data-act="crop" ${hasImages ? '' : 'disabled'}>${I.crop} ${m.thumb ? 'Ajustar recorte' : 'Criar thumbnail'}</button>
        <p class="hint small">Escolha qualquer imagem do projeto e recorte a parte que aparece na grade do site.</p>
      </div>
      <div class="panel">
        <h2>Visibilidade</h2>
        <label class="switch-row">
          <input type="checkbox" data-field="visible" ${m.hidden ? '' : 'checked'}>
          <span class="switch" aria-hidden="true"></span>
          <span><strong id="vis-label">${m.hidden ? 'Oculto' : 'Aparece no site'}</strong>
          <small id="vis-note">${visNote(m)}</small></span>
        </label>
      </div>
      <div id="problems">${problemsBox(m)}</div>
    </aside>
  </div>`;
}

const statusBadge = m => {
  const st = statusOf(m);
  return st === 'new' ? '<span class="badge new">Novo, não publicado</span>' : st === 'edited' ? '<span class="badge edit">Alterado, não publicado</span>' : '<span class="badge ok">Publicado</span>';
};
const visNote = m => (m.hidden ? 'Fica guardado no GitHub, mas não aparece no site.' : 'Aparece na grade do site depois de Publicar.');
const mediaCount = m => {
  const n = m.media.filter(x => x.kind !== 'section').length;
  return n ? `(${n})` : '';
};

function idNote(m) {
  const probs = idProblems(m, S.projects);
  if (probs.length && m.id) return `<span class="err">${esc(probs[0])}</span>`;
  if (m.baseId && m.id !== m.baseId) return '<span class="warn">Mudar o endereço quebra links antigos para esta página.</span>';
  return m.id ? `Link do projeto: ${esc(siteBase().replace(/^https?:\/\//, ''))}/${esc(m.id)}` : 'Preenchido a partir do título.';
}

function typeChips(m) {
  const cur = typeOf(m);
  return TYPES.map(t => `<button type="button" class="chip ${cur === t.id ? 'on' : ''}" data-act="type" data-type="${t.id}">${t.label}</button>`).join('');
}

function thumbPreview(m) {
  const u = thumbUrl(m);
  if (!u) return `<div class="no-thumb">${I.image}<span>${m.media.length ? 'Clique em “Criar thumbnail”' : 'Adicione uma imagem primeiro'}</span></div>`;
  return `<img src="${esc(u)}" ${m.thumb?.localId ? '' : pathAttr(m.thumb?.path)} alt="">
    <div class="tp-info"><h3>${esc(L(m.title)) || 'Sem título'}</h3><span>${esc(L(m.subtitle))}</span></div>`;
}

function problemsBox(m) {
  if (m.hidden) {
    const p = idProblems(m, S.projects).filter(x => !x.startsWith('Falta'));
    return p.length ? `<div class="panel problems"><h2>${I.alert} Atenção</h2><ul>${p.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  }
  const p = problemsOf(m, S.projects);
  if (!p.length) return '';
  return `<div class="panel problems"><h2>${I.alert} Falta para publicar</h2><ul>${p.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
}

function mediaRows(m) {
  if (!m.media.length) return '';
  let n = 0;
  return m.media.map((it, idx) => mediaRow(it, idx === 0 && it.kind === 'image', it.kind === 'section' ? 0 : ++n)).join('');
}

function mediaRow(it, isMain, n) {
  if (it.kind === 'section') {
    return `
    <div class="mrow msection" data-uid="${esc(it.uid)}">
      <div class="drag-handle" title="Arrastar">${I.grip}</div>
      <div class="sec-body">
        <span class="sec-tag">${I.section} Seção</span>
        ${it.process
          ? '<span class="sec-name">Processo</span><small class="muted">Título automático: “Process” / “Processo”</small>'
          : `<div class="two"><input class="input" data-mfield="sec-en" data-uid="${esc(it.uid)}" value="${esc(L(it.title, 'en'))}" placeholder="Título (EN), ex.: Concept">
             <input class="input" data-mfield="sec-pt" data-uid="${esc(it.uid)}" value="${esc(ptOf(it.title))}" placeholder="Título (PT), opcional"></div>`}
      </div>
      <div class="mactions"><button class="btn icon ghost danger" data-act="remove-item" data-uid="${esc(it.uid)}" title="Remover seção" aria-label="Remover seção">${I.trash}</button></div>
    </div>`;
  }
  const isVideo = it.kind === 'video';
  const name = isVideo ? (it.data.video?.mp4 || it.data.video?.webm || 'vídeo').split('/').pop() : it.localId ? it.name : String(it.path).split('/').pop();
  const meta = isVideo ? 'Vídeo do processo (mantido como está)'
    : it.localId ? `${it.w}×${it.h} px · nova, vai ser enviada ao publicar`
    : `${it.path}`;
  const hd = isMain && (it.localId ? it.w > HD_MIN : !!it.hd) ? `<span class="badge ghost" title="${it.localId ? 'Uma versão grande (até 4000 px) será criada para o zoom' : 'Tem versão em alta resolução para o zoom'}">HD</span>` : '';
  const thumb = isVideo
    ? `<video src="${esc(siteUrl(it.data.video?.mp4 || it.data.video?.webm || ''))}" muted playsinline preload="metadata"></video><span class="vid-tag">${I.video}</span>`
    : `<img src="${esc(itemUrl(it))}" ${it.localId ? '' : pathAttr(it.path)} alt="" draggable="false" loading="lazy">`;
  return `
  <div class="mrow ${isMain ? 'main' : ''}" data-uid="${esc(it.uid)}">
    <div class="drag-handle" title="Arrastar">${I.grip}</div>
    <div class="mthumb">${thumb}</div>
    <div class="minfo">
      <div class="mtitle">${isMain ? '<span class="badge new">Principal</span>' : `<span class="badge num">${n}</span>`}${hd}<span class="mname" title="${esc(name)}">${esc(name)}</span></div>
      <div class="mmeta">${esc(meta)}</div>
      <div class="seg small" role="group" aria-label="Tamanho no site">
        <button data-act="size" data-uid="${esc(it.uid)}" data-size="full" class="${it.size !== 'fit' ? 'on' : ''}" title="Ocupa a largura toda do projeto">Largura total</button>
        <button data-act="size" data-uid="${esc(it.uid)}" data-size="fit" class="${it.size === 'fit' ? 'on' : ''}" title="A imagem inteira cabe na altura da tela (bom para esboços altos)">Caber na tela</button>
      </div>
    </div>
    <div class="mactions">
      ${isVideo ? '' : `<button class="btn ghost" data-act="crop-from" data-uid="${esc(it.uid)}" title="Recortar a thumbnail a partir desta imagem">${I.crop}<span class="hide-sm">Thumbnail</span></button>`}
      <button class="btn icon ghost danger" data-act="remove-item" data-uid="${esc(it.uid)}" title="Remover" aria-label="Remover">${I.trash}</button>
    </div>
  </div>`;
}

// Redesenha as partes do editor que dependem do conteúdo, sem tocar nos campos de texto.
function refreshEditor(m, { list = false } = {}) {
  const $ = id => document.getElementById(id);
  if (!$('ed-title')) return;
  if (list) {
    $('mlist').innerHTML = mediaRows(m);
    $('media-count').textContent = mediaCount(m);
    const proc = m.media.some(x => x.kind === 'section' && x.process);
    const addRow = document.querySelector('.add-row');
    if (addRow) addRow.innerHTML = `<button class="btn" data-act="add-section">${I.section} Adicionar seção</button>` +
      (proc ? '' : `<button class="btn" data-act="add-process">${I.section} Seção “Processo”</button>`);
    const cropBtn = document.querySelector('[data-act="crop"]');
    if (cropBtn) {
      cropBtn.disabled = !m.media.some(x => x.kind === 'image');
      cropBtn.innerHTML = `${I.crop} ${m.thumb ? 'Ajustar recorte' : 'Criar thumbnail'}`;
    }
  }
  $('ed-title').textContent = L(m.title) || 'Novo projeto';
  $('ed-status').innerHTML = statusBadge(m);
  $('thumb-preview').innerHTML = thumbPreview(m);
  $('id-note').innerHTML = idNote(m);
  $('vis-label').textContent = m.hidden ? 'Oculto' : 'Aparece no site';
  $('vis-note').textContent = visNote(m);
  $('problems').innerHTML = problemsBox(m);
  $('type-chips').innerHTML = typeChips(m);
}

function touched(m, opts) {
  saveSoon();
  refreshTop();
  if (m) refreshEditor(m, opts);
}

function moveMedia(from, to) {
  const m = current();
  const [it] = m.media.splice(from, 1);
  m.media.splice(to, 0, it);
  if (to === 0 && it.kind !== 'image') toast('O primeiro item precisa ser uma imagem: ela é a principal do projeto.', 'error');
  touched(m, { list: true });
}

// ----- Pré-visualização -----

function previewView() {
  const n = changeCount();
  const devices = [['desktop', I.monitor, 'Computador'], ['tablet', I.tablet, 'Tablet'], ['phone', I.phone, 'Celular']];
  return `
  <div class="pv-bar">
    <div class="seg" role="group" aria-label="Tamanho da tela">
      ${devices.map(([id, ic, label]) => `<button data-act="pv-device" data-device="${id}" class="${S.pv.device === id ? 'on' : ''}" title="${label}">${ic}<span class="hide-sm">${label}</span></button>`).join('')}
    </div>
    <div class="seg" role="group" aria-label="Idioma">
      <button data-act="pv-lang" data-lang="en" class="${S.pv.lang === 'en' ? 'on' : ''}">EN</button>
      <button data-act="pv-lang" data-lang="pt" class="${S.pv.lang === 'pt' ? 'on' : ''}">PT</button>
    </div>
    <span class="pv-note">${n ? `${I.alert} Mostrando o site com ${plural(n, 'alteração', 'alterações')} ainda não publicada${n > 1 ? 's' : ''}.` : `${I.check} Igual ao site publicado.`}</span>
    <a class="btn ghost" href="${esc(siteBase())}" target="_blank" rel="noopener">${I.ext}<span class="hide-sm">Abrir o site</span></a>
  </div>
  <div class="pv-wrap"><iframe class="pv-frame ${S.pv.device}" id="pv-frame" title="Pré-visualização do portfolio"></iframe></div>`;
}

function loadPreview() {
  const f = document.getElementById('pv-frame');
  if (!f) return;
  // Aberta pelo botão do editor: começa na página daquele projeto.
  if (S.pv.for !== S.route.uid) {
    S.pv.for = S.route.uid;
    S.pv.page = S.projects.find(x => x.uid === S.route.uid)?.id || '';
  }
  const R = { src: itemUrl, hd: () => undefined, thumb: m => thumbUrl(m) || undefined };
  const visible = S.projects.filter(m => !m.hidden).map(m => toSite(m, R));
  const focus = S.projects.find(m => m.id === S.pv.page && m.hidden);
  f.srcdoc = previewDoc({ projects: visible, extra: focus ? toSite(focus, R) : null, siteUrl: siteBase(), lang: S.pv.lang, start: S.pv.page });
}
addEventListener('message', e => {
  if (e.source !== document.getElementById('pv-frame')?.contentWindow) return;
  if (e.data?.pvPage != null) S.pv.page = e.data.pvPage;
  if (e.data?.pvLang) {
    S.pv.lang = e.data.pvLang;
    document.querySelectorAll('[data-act="pv-lang"]').forEach(b => b.classList.toggle('on', b.dataset.lang === S.pv.lang));
  }
});

// ---------- Ações ----------

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const act = el.dataset.act;
  const m = current();
  switch (act) {
    case 'open': go('#/p/' + encodeURIComponent(el.dataset.uid)); break;
    case 'new': newProject(); break;
    case 'filter': S.filter = el.dataset.filter; render(); break;
    case 'toggle-hidden': {
      e.stopPropagation();
      const p = S.projects.find(x => x.uid === el.dataset.uid);
      p.hidden = !p.hidden;
      saveSoon();
      render();
      toast(p.hidden ? `“${L(p.title) || 'Projeto'}” vai sair do site ao publicar (continua guardado).` : `“${L(p.title) || 'Projeto'}” vai aparecer no site ao publicar.`);
      break;
    }
    case 'publish': openPublish(); break;
    case 'settings': openSettings(); break;
    case 'retry': start(); break;
    case 'discard': discardLocal(); break;
    case 'pick-files': document.getElementById('file-input')?.click(); break;
    case 'add-section':
    case 'add-process': {
      const proc = act === 'add-process';
      m.media.push({ uid: uid(), kind: 'section', title: proc ? PROCESS_TITLE : '', process: proc, extra: {} });
      touched(m, { list: true });
      if (!proc) document.querySelector('#mlist .msection:last-child input')?.focus();
      break;
    }
    case 'size': {
      const it = m.media.find(x => x.uid === el.dataset.uid);
      it.size = el.dataset.size;
      touched(m, { list: true });
      break;
    }
    case 'remove-item': removeItem(m, el.dataset.uid); break;
    case 'crop': openCrop(m); break;
    case 'crop-from': openCrop(m, el.dataset.uid); break;
    case 'type': setType(m, el.dataset.type); break;
    case 'delete-project': deleteProject(m); break;
    case 'pv-device': S.pv.device = el.dataset.device; document.getElementById('pv-frame').className = 'pv-frame ' + S.pv.device;
      document.querySelectorAll('[data-act="pv-device"]').forEach(b => b.classList.toggle('on', b === el)); break;
    case 'pv-lang': S.pv.lang = el.dataset.lang; render(); break;
    case 'toggle-pw': {
      const input = el.parentElement.querySelector('input');
      input.type = input.type === 'password' ? 'text' : 'password';
      break;
    }
  }
});

document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.pcard[data-uid], .dropzone')) {
    e.preventDefault();
    e.target.click();
  }
});

document.addEventListener('input', e => {
  const f = e.target.dataset.field, mf = e.target.dataset.mfield;
  if (!f && !mf) return;
  const m = current();
  if (!m) return;
  const v = e.target.value;
  if (f === 'title-en') {
    m.title = bi(v, ptOf(m.title));
    if (m.idAuto) {
      m.id = slugify(v);
      const idInput = document.querySelector('[data-field="id"]');
      if (idInput) idInput.value = m.id;
    }
  } else if (f === 'title-pt') m.title = bi(L(m.title, 'en'), v);
  else if (f === 'sub-en') m.subtitle = bi(v, ptOf(m.subtitle));
  else if (f === 'sub-pt') m.subtitle = bi(L(m.subtitle, 'en'), v);
  else if (f === 'id') {
    const clean = v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9-]+/g, '-');
    if (clean !== v) e.target.value = clean;
    m.id = clean;
    m.idAuto = false;
  } else if (f === 'visible') m.hidden = !e.target.checked;
  if (mf) {
    const it = m.media.find(x => x.uid === e.target.dataset.uid);
    if (mf === 'sec-en') it.title = bi(v, ptOf(it.title));
    if (mf === 'sec-pt') it.title = bi(L(it.title, 'en'), v);
  }
  touched(m);
});

document.addEventListener('focusout', e => {
  if (e.target.dataset?.field !== 'id') return;
  const m = current();
  if (!m) return;
  const clean = slugify(m.id);
  if (clean !== m.id) { m.id = clean; e.target.value = clean; touched(m); }
});

document.addEventListener('change', e => {
  if (e.target.id !== 'file-input') return;
  const m = current();
  if (m && e.target.files.length) addFiles(m, [...e.target.files]);
  e.target.value = '';
});

document.addEventListener('submit', e => {
  if (e.target.id !== 'connect-form') return;
  e.preventDefault();
  connect(e.target);
});

// Soltar arquivos: no editor, entram no projeto; na grade, viram um projeto novo.
let dragDepth = 0;
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', e => {
  if (!hasFiles(e) || !canDropFiles()) return;
  dragDepth++;
  document.documentElement.classList.add('file-over');
  document.body.dataset.dropLabel = S.route.name === 'editor' ? 'Solte para adicionar ao projeto' : 'Solte para criar um projeto novo';
});
addEventListener('dragleave', e => {
  if (!hasFiles(e)) return;
  if (--dragDepth <= 0) { dragDepth = 0; document.documentElement.classList.remove('file-over'); }
});
addEventListener('dragover', e => { if (hasFiles(e) && canDropFiles()) e.preventDefault(); });
addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  document.documentElement.classList.remove('file-over');
  if (!canDropFiles()) return;
  const files = [...e.dataTransfer.files];
  if (!files.length) return;
  const m = current();
  if (m) addFiles(m, files);
  else newProject(files);
});
const canDropFiles = () => !document.querySelector('.modal-back') && (S.route.name === 'editor' || S.route.name === 'grid') && S.projects && !S.loading;

// Colar uma imagem (Ctrl+V) no editor.
addEventListener('paste', e => {
  const m = current();
  if (!m || e.target.matches('input, textarea')) return;
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  if (files.length) { e.preventDefault(); addFiles(m, files.map((f, i) => new File([f], f.name && f.name !== 'image.png' ? f.name : `imagem-colada-${i + 1}.png`, { type: f.type }))); }
});

// ---------- Projetos ----------

function newProject(files) {
  const t = TYPES[0];
  const m = {
    uid: uid(), id: '', idAuto: true, title: '', subtitle: t.subtitle, category: t.category,
    hidden: false, thumb: null, media: [], extra: {}, folder: ''
  };
  if (files?.length) {
    const first = baseName(files[0].name).replace(/[-_]+/g, ' ').trim();
    if (first && !/^(img|image|imagem|dsc|screenshot)\b/i.test(first)) {
      m.title = first.replace(/\b\w/g, c => c.toUpperCase());
      m.id = slugify(m.title);
    }
  }
  S.projects.unshift(m);
  saveSoon();
  go('#/p/' + encodeURIComponent(m.uid));
  if (files?.length) setTimeout(() => addFiles(m, files), 50);
  setTimeout(() => { if (!files?.length) document.querySelector('[data-field="title-en"]')?.focus(); }, 60);
}

async function addFiles(m, files) {
  const list = files.filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name));
  const skipped = files.length - list.length;
  if (skipped) toast(`${plural(skipped, 'arquivo ignorado', 'arquivos ignorados')}: só imagens (JPG, PNG, WebP).`, 'error');
  if (!list.length) return;
  const close = list.length > 1 ? toast(`Adicionando ${list.length} imagens…`, '', { ms: 60000 }) : null;
  let added = 0;
  for (const f of list) {
    try {
      const { w, h, preview } = await importImage(f);
      const localId = uid();
      await blobs.set('orig:' + localId, f);
      await setLocalBlob('prev:' + localId, preview);
      const it = { uid: uid(), kind: 'image', localId, name: baseName(f.name), w, h, size: 'full', extra: {} };
      m.media.push(it);
      added++;
      if (!m.thumb) await autoThumb(m, it, f);
      if (current() === m) touched(m, { list: true }); else saveSoon();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  close?.();
  if (added && list.length > 1) toast(`${plural(added, 'imagem adicionada', 'imagens adicionadas')}.`, 'ok');
  if (added && current() === m && m.media[0]?.kind !== 'image') toast('Arraste uma imagem para o topo: a primeira é a principal.', '');
}

// A primeira imagem já gera uma thumbnail (quadrado do centro); depois dá para ajustar.
async function autoThumb(m, it, blob) {
  const ratio = m.extra.thumbRatio || 1;
  const rect = centerRect(it.w, it.h, ratio);
  const out = await cropImage(blob, rect, THUMB, Math.round(THUMB / ratio));
  const id = uid();
  await setLocalBlob('thumb:' + id, out);
  m.thumb = { localId: id, crop: { sourceUid: it.uid, ...rect } };
}

function removeItem(m, itemUid) {
  const idx = m.media.findIndex(x => x.uid === itemUid);
  if (idx < 0) return;
  const [it] = m.media.splice(idx, 1);
  const paths = it.kind === 'image' && !it.localId ? [it.path, it.hd].filter(Boolean)
    : it.kind === 'video' ? filesOf(it.data) : [];
  S.removed.push(...paths);
  touched(m, { list: true });
  let undone = false;
  toast(it.kind === 'section' ? 'Seção removida.' : 'Imagem removida.', '', {
    action: 'Desfazer',
    ms: 6000,
    onAction: () => {
      undone = true;
      m.media.splice(Math.min(idx, m.media.length), 0, it);
      for (const p of paths) { const i = S.removed.lastIndexOf(p); if (i >= 0) S.removed.splice(i, 1); }
      touched(m, { list: true });
    }
  });
  if (it.localId) setTimeout(() => { if (!undone) dropLocal(it.localId); }, 7000);
}

function setType(m, typeId) {
  if (typeOf(m) === typeId) return;
  const t = TYPES.find(x => x.id === typeId);
  const sub = JSON.stringify(m.subtitle);
  const isDefault = !L(m.subtitle) || TYPES.some(x => JSON.stringify(x.subtitle) === sub);
  m.category = t.category;
  if (isDefault) {
    m.subtitle = t.subtitle;
    document.querySelector('[data-field="sub-en"]').value = L(t.subtitle, 'en');
    document.querySelector('[data-field="sub-pt"]').value = ptOf(t.subtitle);
  }
  touched(m);
}

async function deleteProject(m) {
  const t = L(m.title) ? `“${esc(L(m.title))}”` : 'Este projeto';
  const ok = await confirmDlg({
    title: 'Excluir projeto?',
    body: `${t} e as imagens dele saem do app e do site no próximo Publicar. ` +
      `${m.baseSig ? 'Os arquivos continuam no histórico do GitHub. ' : ''}<br><br>Se quiser só tirar do site e guardar, use <strong>Ocultar</strong> (o olho).`,
    ok: 'Excluir', danger: true
  });
  if (!ok) return;
  S.projects.splice(S.projects.indexOf(m), 1);
  if (m.baseSig) {
    S.deleted.push({ uid: m.uid, title: L(m.title) || m.id });
    S.removed.push(...filesOf(toSite(m, SIG)));
  }
  for (const it of m.media) if (it.localId) dropLocal(it.localId);
  if (m.thumb?.localId) dropLocal(m.thumb.localId);
  saveSoon();
  go('#/');
  toast(`“${t}” excluído.`);
}

function openCrop(m, fromUid) {
  const images = m.media.filter(x => x.kind === 'image');
  if (!images.length) { toast('Adicione uma imagem primeiro.'); return; }
  const startUid = fromUid || m.thumb?.crop?.sourceUid || images[0].uid;
  const sources = images.map(it => ({ uid: it.uid, display: itemUrl(it), path: it.localId ? null : it.path, label: it.name || it.path }));
  openCropper({
    sources,
    startUid,
    initial: m.thumb?.crop || null,
    ratio: m.extra.thumbRatio || 1,
    title: L(m.title),
    subtitle: L(m.subtitle),
    onApply: async ({ sourceUid, rect }) => {
      const it = images.find(x => x.uid === sourceUid);
      // Recorta a partir da imagem original (ou da versão HD), para a thumbnail ficar nítida.
      const full = it.localId ? await blobs.get('orig:' + it.localId) : await S.repo.readBlob(it.hd || it.path);
      if (!full) throw new Error('A imagem original não está mais salva neste aparelho.');
      const ratio = m.extra.thumbRatio || 1;
      const out = await cropImage(full, rect, THUMB, Math.round(THUMB / ratio));
      const id = uid();
      await setLocalBlob('thumb:' + id, out);
      if (m.thumb?.localId) dropLocal(m.thumb.localId);
      else if (m.thumb?.path) S.removed.push(m.thumb.path);
      m.thumb = { localId: id, crop: { sourceUid, ...rect } };
      touched(m, { list: true });
      toast('Thumbnail atualizada.', 'ok');
    }
  });
}

async function discardLocal() {
  const n = changeCount();
  if (n && !(await confirmDlg({
    title: 'Descartar alterações?',
    body: `As ${plural(n, 'alteração', 'alterações')} ainda não publicadas neste aparelho serão perdidas, e os projetos serão recarregados do GitHub.`,
    ok: 'Descartar e recarregar', danger: true
  }))) return;
  S.loading = true;
  render();
  try { await loadRemote(); S.offline = false; toast('Projetos recarregados do GitHub.', 'ok'); }
  catch (e) { toast(e.message, 'error'); }
  S.loading = false;
  go('#/');
  render();
}

// ---------- Publicar ----------

function summary() {
  const lines = [];
  for (const m of S.projects) {
    const t = L(m.title) || 'Sem título';
    if (!m.baseSig) { lines.push({ kind: 'new', text: m.hidden ? `Novo projeto oculto: ${t}` : `Novo projeto: ${t}` }); continue; }
    if (m.hidden !== m.baseHidden) lines.push({ kind: m.hidden ? 'hide' : 'show', text: m.hidden ? `Saiu do site (oculto): ${t}` : `Voltou ao site: ${t}` });
    if (sig(m) !== m.baseSig) lines.push({ kind: 'edit', text: `Alterado: ${t}` });
  }
  for (const d of S.deleted) lines.push({ kind: 'delete', text: `Excluído: ${d.title}` });
  if (orderChanged()) lines.push({ kind: 'order', text: 'Nova ordem dos projetos' });
  return lines;
}

const LINE_ICON = { new: I.plus, edit: I.image, hide: I.eyeOff, show: I.eye, delete: I.trash, order: I.move };

function defaultMessage(lines) {
  if (lines.length === 1) return lines[0].text;
  return `Portfolio: ${plural(lines.length, 'alteração', 'alterações')}\n\n${lines.map(l => '- ' + l.text).join('\n')}`;
}

function openPublish() {
  if (S.busy) return;
  const lines = summary();
  if (!lines.length) { toast('Não há nada novo para publicar.'); return; }
  // Rascunhos ocultos sem nome ganham um endereço provisório.
  for (const m of S.projects) {
    if (!m.hidden || m.id) continue;
    const base = slugify(L(m.title)) || 'rascunho';
    let id = base;
    for (let n = 2; S.projects.some(o => o !== m && o.id === id) || RESERVED_IDS.includes(id); n++) id = `${base}-${n}`;
    m.id = id;
  }
  const bad = S.projects.filter(m => (m.hidden ? idProblems(m, S.projects).length : problemsOf(m, S.projects).length));
  if (bad.length) {
    const dlg = modal({
      title: 'Falta pouco para publicar',
      body: `<p>Estes projetos estão incompletos. Complete-os ou deixe-os ocultos (guardados, fora do site) por enquanto:</p>
        <ul class="bad-list">${bad.map(m => `<li><button class="link" data-go="${esc(m.uid)}">${esc(L(m.title) || 'Projeto sem título')}</button>
        <span>${esc((m.hidden ? idProblems(m, S.projects) : problemsOf(m, S.projects)).join(' '))}</span></li>`).join('')}</ul>`,
      actions: [
        { label: 'Voltar' },
        ...(bad.every(m => !m.hidden)
          ? [{ label: `${I.eyeOff} Ocultar estes e publicar`, primary: true, onClick: () => { bad.forEach(m => { m.hidden = true; }); saveSoon(); render(); setTimeout(openPublish, 50); } }]
          : [])
      ]
    });
    dlg.el.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => { dlg.close(); go('#/p/' + encodeURIComponent(b.dataset.go)); }; });
    return;
  }
  const newImages = S.projects.reduce((n, m) => n + m.media.filter(x => x.localId).length + (m.thumb?.localId ? 1 : 0), 0);
  const target = DEMO ? 'demonstração (nada vai para o GitHub de verdade)' : `${S.settings.owner}/${S.settings.repo}`;
  const dlg = modal({
    title: 'Publicar no portfolio',
    body: `
      <p class="muted">Vai para o GitHub (${esc(target)}). O site se atualiza sozinho em 1 a 2 minutos.</p>
      <ul class="changes">${lines.map(l => `<li class="ch-${l.kind}">${LINE_ICON[l.kind]}<span>${esc(l.text)}</span></li>`).join('')}</ul>
      ${newImages ? `<p class="muted small">${plural(newImages, 'imagem nova vai ser preparada e enviada', 'imagens novas vão ser preparadas e enviadas')}.</p>` : ''}
      ${S.remoteChanged ? `<div class="banner warn small">${I.alert}<div>O portfolio mudou no GitHub depois que você começou a editar aqui.</div></div>` : ''}
      <details class="msg-box"><summary>Descrição no histórico do GitHub</summary>
        <textarea class="input area" id="pub-msg" rows="4">${esc(defaultMessage(lines))}</textarea></details>`,
    actions: [
      { label: 'Cancelar' },
      { label: `${I.upload} Publicar agora`, primary: true, onClick: d => { runPublish(d, d.el.querySelector('#pub-msg').value.trim() || defaultMessage(lines)); return false; } }
    ]
  });
}

async function runPublish(dlg, message) {
  S.busy = true;
  dlg.lock(true);
  dlg.setActions([]);
  dlg.setBody(`
    <div class="progress-box">
      <div class="spinner big"></div>
      <strong id="pp-text">Verificando o GitHub…</strong>
      <div class="bar"><span id="pp-bar"></span></div>
      <small class="muted" id="pp-sub">Não feche o app até terminar.</small>
    </div>`);
  const step = (text, frac, sub) => {
    const t = dlg.el.querySelector('#pp-text'), b = dlg.el.querySelector('#pp-bar'), s = dlg.el.querySelector('#pp-sub');
    if (t) t.textContent = text;
    if (b && frac != null) b.style.width = Math.round(frac * 100) + '%';
    if (s) s.textContent = sub || 'Não feche o app até terminar.';
  };
  try {
    const sha = await doPublish(message, step);
    dlg.lock(false);
    dlg.setBody(`
      <div class="done-box">
        <div class="done-icon">${I.check}</div>
        <h3>Publicado!</h3>
        <p>${DEMO ? 'Modo demonstração: nada foi enviado ao GitHub de verdade.' : 'As alterações estão no GitHub. O site é atualizado automaticamente em 1 a 2 minutos.'}</p>
      </div>`);
    dlg.setActions([
      ...(DEMO || !sha ? [] : [{ label: `${I.github} Ver no GitHub`, href: S.repo.actionsUrl() }]),
      { label: `${I.ext} Abrir o site`, href: siteBase() },
      { label: 'Fechar', primary: true }
    ]);
  } catch (e) {
    dlg.lock(false);
    if (e.cancelled) { dlg.close(); }
    else {
      dlg.setBody(`<div class="done-box err"><div class="done-icon">${I.alert}</div><h3>Não foi possível publicar</h3><p>${esc(e.message)}</p>
        <p class="muted small">Nada foi perdido: as alterações continuam salvas neste aparelho.</p></div>`);
      dlg.setActions([{ label: 'Fechar' }, { label: `${I.refresh} Tentar de novo`, primary: true, onClick: d => { runPublish(d, message); return false; } }]);
    }
  } finally {
    S.busy = false;
    render();
  }
}

async function doPublish(message, step) {
  const s = S.settings, repo = S.repo;
  const head = await repo.head();
  let { header, tail } = S.base;
  let remoteP = S.base.projectsSha, remoteH = S.base.hiddenSha || null;

  if (head !== S.base.commit) {
    const [pf, hf] = await Promise.all([repo.readText(s.projectsPath, head), repo.readText(s.hiddenPath, head)]);
    const changed = (pf?.sha || null) !== S.base.projectsSha || (hf?.sha || null) !== (S.base.hiddenSha || null);
    if (changed) {
      const ok = await confirmDlg({
        title: 'O portfolio mudou no GitHub',
        body: 'Desde que este aparelho carregou os projetos, eles foram alterados no GitHub (por outro aparelho ou à mão). ' +
          'Se publicar agora, a lista de projetos daqui substitui a de lá. Imagens já enviadas por lá não são apagadas.',
        ok: 'Substituir e publicar', danger: true
      });
      if (!ok) throw Object.assign(new Error('cancelado'), { cancelled: true });
    }
    if (pf) { try { ({ header, tail } = parseProjectsFile(pf.text)); } catch { /* mantém o cabeçalho conhecido */ } }
    remoteP = pf?.sha || null;
    remoteH = hf?.sha || null;
  }

  step('Preparando…', 0.04);
  const tree = await repo.tree(head);
  const used = new Set(tree.keys());
  for (const m of S.projects) filesOf(toSite(m, SIG)).forEach(p => used.add(p));
  const unique = p => {
    if (!used.has(p)) { used.add(p); return p; }
    const dot = p.lastIndexOf('.');
    for (let n = 2; ; n++) {
      const q = `${p.slice(0, dot)}-${n}${p.slice(dot)}`;
      if (!used.has(q)) { used.add(q); return q; }
    }
  };

  // Onde cada imagem nova vai ficar: images/<pasta do projeto>/<nome>.jpg
  const plan = new Map();
  const jobs = [];
  for (const m of S.projects) {
    const folder = m.folder || `images/${m.id}`;
    m.media.forEach((it, idx) => {
      if (it.kind !== 'image' || !it.localId) return;
      const name = slugify(it.name) || 'imagem';
      const path = unique(`${folder}/${name}.jpg`);
      const hd = idx === 0 && it.w > HD_MIN ? unique(`${folder}/${name}-hd.jpg`) : null;
      plan.set(it.uid, { path, hd });
      const orig = () => blobs.get('orig:' + it.localId);
      jobs.push({ path, label: it.name, make: async () => { const b = await orig(); return b && resizeImage(b, MAX_W, 0.88); } });
      if (hd) jobs.push({ path: hd, label: `${it.name} (HD)`, make: async () => { const b = await orig(); return b && resizeImage(b, HD_W, 0.9); } });
    });
    if (m.thumb?.localId) {
      const path = unique(`${folder}/thumb.jpg`);
      plan.set('thumb:' + m.uid, path);
      jobs.push({ path, label: 'thumbnail', make: () => blobs.get('thumb:' + m.thumb.localId) });
    }
  }

  const files = [];
  for (let i = 0; i < jobs.length; i++) {
    step(`Preparando imagens (${i + 1} de ${jobs.length})`, 0.05 + 0.35 * (i / jobs.length), jobs[i].label);
    const blob = await jobs[i].make();
    if (!blob) throw new Error(`A imagem “${jobs[i].label}” não está mais salva neste aparelho. Remova-a e adicione de novo.`);
    files.push({ path: jobs[i].path, blob });
  }

  const R = {
    src: it => (it.localId ? plan.get(it.uid).path : it.path),
    hd: it => (it.localId ? plan.get(it.uid)?.hd || undefined : it.hd || undefined),
    thumb: m => (!m.thumb ? undefined : m.thumb.localId ? plan.get('thumb:' + m.uid) : m.thumb.path)
  };
  const visible = S.projects.filter(m => !m.hidden).map(m => toSite(m, R));
  const hidden = S.projects.filter(m => m.hidden).map(m => toSite(m, R));

  const projectsText = writeProjectsFile({ header, tail }, visible);
  const pSha = await gitBlobSha(projectsText);
  if (pSha !== remoteP) files.push({ path: s.projectsPath, text: projectsText });
  let hSha = remoteH;
  if (hidden.length || remoteH) {
    const hiddenText = JSON.stringify({
      _sobre: 'Projetos guardados, mas fora do site. Mantido pelo app Send to Portfolio. "order" é a ordem completa (do site e ocultos).',
      order: S.projects.map(m => m.id),
      projects: hidden
    }, null, 2) + '\n';
    hSha = await gitBlobSha(hiddenText);
    if (hSha !== remoteH) files.push({ path: s.hiddenPath, text: hiddenText });
  }

  // Arquivos que saíram (imagens removidas, thumbnails trocadas, projetos excluídos),
  // desde que nenhum outro projeto ainda use.
  const keep = new Set([...visible, ...hidden].flatMap(o => filesOf(o)));
  const written = new Set(files.map(f => f.path));
  const deletes = [...new Set(S.removed)].filter(p => p && tree.has(p) && !keep.has(p) && !written.has(p));

  let sha = null;
  if (files.length || deletes.length) {
    step('Enviando para o GitHub…', 0.42);
    sha = await repo.commit({
      parent: head, files, deletes, message,
      onProgress: (d, t) => step(`Enviando arquivos (${d} de ${t})`, 0.42 + 0.52 * (d / t))
    });
  }
  step('Finalizando…', 0.97);

  // Deu certo: as imagens novas agora são arquivos do repositório.
  for (const f of files) if (f.blob) published.set(f.path, URL.createObjectURL(f.blob));
  const oldLocal = [];
  for (const m of S.projects) {
    for (const it of m.media) {
      if (it.kind !== 'image' || !it.localId) continue;
      const p = plan.get(it.uid);
      oldLocal.push(it.localId);
      it.path = p.path;
      if (p.hd) it.hd = p.hd;
      delete it.localId;
    }
    if (m.thumb?.localId) {
      oldLocal.push(m.thumb.localId);
      m.thumb = { path: plan.get('thumb:' + m.uid), crop: m.thumb.crop };
    }
    if (!m.folder) m.folder = `images/${m.id}`;
    // Depois que o projeto aparece no site, o endereço não muda mais sozinho.
    if (!m.hidden) m.idAuto = false;
    markBase(m);
  }
  S.base = { commit: sha || head, projectsSha: pSha, hiddenSha: hSha || null, header, tail, order: S.projects.map(m => m.uid) };
  S.removed = [];
  S.deleted = [];
  S.remoteChanged = false;
  await saveNow();
  for (const id of oldLocal) await dropLocal(id);
  return sha;
}

// ---------- Conectar / Configurações ----------

function settingsFields(s) {
  return `
    <div class="two">
      <label class="field"><span>Usuário do GitHub</span><input class="input" name="owner" value="${esc(s.owner)}" required autocapitalize="off" spellcheck="false"></label>
      <label class="field"><span>Repositório</span><input class="input" name="repo" value="${esc(s.repo)}" required autocapitalize="off" spellcheck="false"></label>
    </div>
    <label class="field"><span>Token de acesso do GitHub</span>
      <div class="pw"><input class="input" name="token" type="password" value="${esc(s.token)}" ${DEMO ? '' : 'required'} autocomplete="off" spellcheck="false" placeholder="github_pat_…">
      <button type="button" class="btn icon ghost" data-act="toggle-pw" aria-label="Mostrar ou esconder o token">${I.eye}</button></div>
      <small class="field-note">Fica guardado só neste aparelho.</small></label>
    <details class="adv"><summary>Avançado</summary>
      <div class="two">
        <label class="field"><span>Branch</span><input class="input" name="branch" value="${esc(s.branch)}" required autocapitalize="off" spellcheck="false"></label>
        <label class="field"><span>Endereço do site</span><input class="input" name="siteUrl" value="${esc(s.siteUrl)}" required type="url"></label>
      </div>
    </details>`;
}

function tokenHelp(open) {
  return `
  <details class="help" ${open ? 'open' : ''}>
    <summary>Como criar o token (uma vez em cada aparelho)</summary>
    <ol>
      <li>Entre em <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com/settings/personal-access-tokens/new</a> com a sua conta.</li>
      <li><b>Token name:</b> “Send to Portfolio – Windows” (ou “– Android”). <b>Expiration:</b> escolha a validade (ex.: 1 ano).</li>
      <li><b>Repository access:</b> <i>Only select repositories</i> e escolha <b>${esc(S.settings.repo || 'Portfolio')}</b>.</li>
      <li><b>Permissions:</b> em <i>Repository permissions</i>, ponha <b>Contents</b> em <i>Read and write</i>.</li>
      <li>Clique em <b>Generate token</b>, copie o código (começa com <code>github_pat_</code>) e cole aqui.</li>
    </ol>
    <p class="muted small">O token só dá acesso a esse repositório. Se perder o aparelho, apague o token em github.com/settings/personal-access-tokens.</p>
  </details>`;
}

function connectView(err = '') {
  return `
  <div class="connect">
    <div class="connect-brand">
      <img class="brand-mark big" src="icons/icon-192.png" alt="">
      <h1>Send to Portfolio</h1>
      <p>Envie, organize e publique os projetos do seu portfolio, do computador ou do celular.</p>
    </div>
    <form class="panel" id="connect-form">
      <h2>${I.github} Conectar ao GitHub</h2>
      ${settingsFields(S.settings)}
      <p class="form-error" id="connect-error" ${err ? '' : 'hidden'}>${esc(err)}</p>
      <button class="btn primary full big" type="submit">Conectar</button>
    </form>
    ${tokenHelp(true)}
  </div>`;
}

function readForm(form) {
  const f = Object.fromEntries(new FormData(form));
  const s = { ...S.settings };
  for (const k of ['owner', 'repo', 'branch', 'token', 'siteUrl']) if (f[k] != null) s[k] = String(f[k]).trim();
  s.siteUrl = s.siteUrl.replace(/\/+$/, '');
  return s;
}

async function connect(form) {
  const s = readForm(form);
  const btn = form.querySelector('[type=submit]');
  const errEl = document.getElementById('connect-error');
  if (!s.token) {
    errEl.hidden = false;
    errEl.textContent = 'Cole o token do GitHub (veja abaixo como criar).';
    form.querySelector('[name=token]')?.focus();
    return;
  }
  btn.disabled = true;
  btn.textContent = 'Conectando…';
  try {
    await new GitHubRepo(s).info();
    S.settings = s;
    await kv.set('settings', s);
    await start();
  } catch (e) {
    errEl.hidden = false;
    errEl.textContent = e.message;
    btn.disabled = false;
    btn.textContent = 'Conectar';
  }
}

function openSettings() {
  const s = S.settings;
  const dlg = modal({
    title: 'Configurações',
    body: `
      <form id="settings-form" class="settings">
        ${DEMO ? '<p class="banner small">Modo demonstração: usa uma cópia local do site, nada vai para o GitHub.</p>' : ''}
        ${settingsFields(s)}
      </form>
      ${tokenHelp(false)}
      <div class="danger-zone">
        <button class="btn" id="st-reload">${I.refresh} Recarregar do GitHub</button>
        ${DEMO ? '<button class="btn" id="st-reset">Reiniciar a demonstração</button>' : `<button class="btn danger" id="st-logout">${I.logout} Desconectar este aparelho</button>`}
      </div>
      <p class="muted small app-version">Send to Portfolio · versão 1.0</p>`,
    actions: [
      { label: 'Cancelar' },
      {
        label: 'Salvar', primary: true,
        onClick: async () => {
          const form = dlg.el.querySelector('#settings-form');
          if (!form.reportValidity()) return false;
          const ns = readForm(form);
          const repoChanged = ['owner', 'repo', 'branch'].some(k => ns[k] !== s[k]);
          if (!DEMO && (repoChanged || ns.token !== s.token)) await new GitHubRepo(ns).info();
          if (repoChanged && changeCount() && !(await confirmDlg({
            title: 'Trocar de repositório?',
            body: 'As alterações não publicadas continuam guardadas neste aparelho e voltam se você conectar de novo ao repositório atual.',
            ok: 'Trocar'
          }))) return false;
          S.settings = ns;
          await kv.set('settings', DEMO ? { ...ns, token: '' } : ns);
          if (repoChanged || ns.token !== s.token) await start();
          else render();
          toast('Configurações salvas.', 'ok');
        }
      }
    ]
  });
  dlg.el.querySelector('#st-reload').onclick = () => { dlg.close(); discardLocal(); };
  dlg.el.querySelector('#st-logout')?.addEventListener('click', async () => {
    const ok = await confirmDlg({
      title: 'Desconectar este aparelho?',
      body: 'O token é apagado deste aparelho. ' + (changeCount() ? 'As alterações não publicadas continuam guardadas e voltam quando você conectar de novo.' : ''),
      ok: 'Desconectar', danger: true
    });
    if (!ok) return;
    S.settings = { ...S.settings, token: '' };
    await kv.set('settings', S.settings);
    S.repo = null;
    dlg.close();
    render();
  });
  dlg.el.querySelector('#st-reset')?.addEventListener('click', async () => {
    const { resetMockRepo } = await import('./mock-repo.js');
    resetMockRepo();
    await deleteDb(DB_NAME);
    location.reload();
  });
}

// ---------- Início ----------

async function boot() {
  if (DEMO && params.has('reset')) {
    const { resetMockRepo } = await import('./mock-repo.js');
    resetMockRepo();
    await deleteDb(DB_NAME);
  }
  await openDb(DB_NAME);
  navigator.storage?.persist?.().catch(() => {});
  const saved = await kv.get('settings');
  S.settings = { ...DEFAULTS, ...(saved || {}) };
  // Demonstração: no computador (localhost) usa a cópia local do site em /__site;
  // publicado (artistgarcia.com/studio) usa o próprio site, só para leitura.
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (DEMO) S.settings = { ...S.settings, owner: 'demo', repo: 'Portfolio', token: 'demo', siteUrl: params.get('site') || (local ? `${location.origin}/__site` : DEFAULTS.siteUrl) };
  S.route = parseRoute();
  if (!S.settings.token) { S.loading = false; render(); return; }
  await start();
}

if ('serviceWorker' in navigator && !DEMO && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

boot().catch(e => {
  document.getElementById('app').innerHTML = `<div class="empty-state">${I.alert}<h2>O app não conseguiu iniciar</h2><p>${esc(e.message)}</p></div>`;
});
