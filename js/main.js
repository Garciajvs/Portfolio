const view = document.getElementById("view");
const lightbox = document.getElementById("lightbox");
document.getElementById("year").textContent = new Date().getFullYear();

const esc = (s = "") => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Mostra um aviso no lugar da imagem enquanto o arquivo ainda não foi colocado na pasta.
// "hd" (opcional) = versão em alta resolução usada no zoom da imagem ampliada.
function img(src, alt, hd) {
  return `<img src="${esc(src)}" alt="${esc(L(alt))}"${hd ? ` data-hd="${esc(hd)}"` : ""} loading="lazy" onerror="this.outerHTML='<div class=&quot;missing&quot;>${esc(t("imageMissing"))}<br>${esc(src)}</div>'">`;
}

// Vídeo curto que roda sozinho em loop, sem som (no lugar de um GIF, bem mais leve).
// O navegador usa o WebM se conseguir; senão, o MP4.
function video(s) {
  return `<video autoplay muted loop playsinline preload="metadata" width="${s.width}" height="${s.height}">
    <source src="${esc(s.video.webm)}" type="video/webm">
    <source src="${esc(s.video.mp4)}" type="video/mp4">
  </video>`;
}

const MORE_PROJECTS = 6; // quantas miniaturas aparecem em "More projects"

// Filtros da página do portfólio. Cada um tem seu endereço (#concept-art, #illustration).
const FILTERS = [
  { id: "portfolio", label: "filterAll" },
  { id: "concept-art", label: "filterConcept" },
  { id: "illustration", label: "filterIllustration" }
];

// Categorias de um projeto: o campo "category" (se existir) ou, senão, o próprio subtítulo
// em inglês: "Concept art" entra em Concept Art, "... illustration ..." entra em Illustration.
function categories(p) {
  if (p.category) return [].concat(p.category);
  const s = String((p.subtitle && p.subtitle.en) || p.subtitle || "").toLowerCase();
  const list = [];
  if (s.includes("concept")) list.push("concept-art");
  if (s.includes("illustration")) list.push("illustration");
  return list;
}

function renderHome(filter = "portfolio") {
  const shown = filter === "portfolio" ? PROJECTS : PROJECTS.filter(p => categories(p).includes(filter));
  view.innerHTML = `
    <h1 class="sr">${esc(t("homeHeading"))}</h1>
    <nav class="filters" aria-label="${esc(t("filterLabel"))}">
      ${FILTERS.map(f => `<a href="${f.id === "portfolio" ? "/" : "/" + f.id}"${f.id === filter ? ' class="on" aria-current="page"' : ""}>${esc(t(f.label))}</a>`).join("")}
    </nav>
    <section class="grid">
      ${shown.map(p => `
        <a class="card" href="/${p.id}" aria-label="${esc(L(p.title))}" style="aspect-ratio: ${p.thumbRatio || 1}">
          ${img(p.thumb, p.thumbAlt)}
          <div class="info"><h2>${esc(L(p.title))}</h2><span>${esc(L(p.subtitle))}</span></div>
        </a>`).join("")}
    </section>`;
}

function renderProject(p) {
  // Os outros projetos, começando pelo seguinte a este na lista.
  const i = PROJECTS.indexOf(p);
  // Mostra 6, para fechar linhas completas (6 no computador, 2 linhas de 3 no celular).
  const others = [...PROJECTS.slice(i + 1), ...PROJECTS.slice(0, i)].slice(0, MORE_PROJECTS);
  // size: "fit" = imagem inteira cabendo na altura da tela; "full" (padrão) = largura toda do projeto.
  const sizeClass = size => (size === "fit" ? "fit" : "");
  const figures = list => list.map(s => `
        <figure class="${s.narrow ? "narrow" : ""} ${sizeClass(s.size || (s.fit ? "fit" : "full"))}">
          ${s.video ? video(s) : img(s.src, s.alt)}
          ${s.caption ? `<figcaption>${esc(L(s.caption))}</figcaption>` : ""}
        </figure>`).join("");
  const process = p.process || [];
  view.innerHTML = `
    <article class="project">
      <a class="back" href="/">${esc(t("back"))}</a>
      <h1>${esc(L(p.title))}</h1>
      <p class="kicker">${esc(L(p.subtitle))}</p>
      <figure class="${sizeClass(p.finalSize)}">${img(p.final, p.finalAlt, p.finalHD)}</figure>
      ${figures(p.gallery || [])}
      ${process.length ? `<h2 class="section-title">${esc(t("process"))}</h2>` : ""}
      ${figures(process)}
      ${(p.sections || []).map(sec => `
        <h2 class="section-title">${esc(L(sec.title))}</h2>
        ${figures(sec.images)}`).join("")}
      <nav class="more" aria-label="${esc(t("moreProjects"))}">
        <h2>${esc(t("moreProjects"))}</h2>
        <div class="more-grid">
          ${others.map(o => `
            <a class="more-card" href="/${o.id}">
              ${img(o.thumb, o.thumbAlt)}
              <span>${esc(L(o.title))}</span>
            </a>`).join("")}
        </div>
      </nav>
    </article>`;
}

function renderAbout() {
  view.innerHTML = `
    <section class="about about-photo">
      <div class="about-text">
        <h1>${esc(t("aboutTitle"))}</h1>
        <p>${esc(t("aboutText"))}</p>
        <p>${esc(t("aboutContact"))} <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>
      </div>
      <img class="portrait" src="images/about/photo.jpg" alt="${esc(t("portraitAlt"))}">
    </section>`;
}

function renderContact() {
  view.innerHTML = `
    <section class="contact-page">
      <div class="about contact">
        <h1>${esc(t("contactTitle"))}</h1>
        <p>${esc(t("contactText"))}</p>
        <ul class="contact-list">
          <li><span>Email</span><a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></li>
          <li><span>Instagram</span><a href="https://www.instagram.com/garcia.jvs/" target="_blank" rel="noopener">@garcia.jvs</a></li>
        </ul>
      </div>
      <form class="contact-form" id="contact-form" novalidate>
        <label>${esc(t("formName"))}<input name="name" type="text" autocomplete="name" required></label>
        <label>${esc(t("formEmail"))}<input name="email" type="email" autocomplete="email" required></label>
        <label>${esc(t("formMessage"))}<textarea name="message" rows="7" required></textarea></label>
        <input class="hp" name="_gotcha" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
        <button type="submit">${esc(t("formSend"))}</button>
        <p class="form-status" role="status"></p>
      </form>
    </section>`;
  setupContactForm();
}

// Formulário de contato.
// Para receber as mensagens direto no e-mail, crie um formulário grátis em https://formspree.io
// (com o seu e-mail) e cole aqui o endereço que ele te der, ex.: "https://formspree.io/f/abcdwxyz".
// Enquanto estiver vazio, o botão abre o programa de e-mail do visitante com a mensagem já preenchida.
const CONTACT_EMAIL = "jvsgarcia.art@gmail.com";
const CONTACT_FORM_ENDPOINT = "https://formspree.io/f/xrpkkdqd";

function setupContactForm() {
  const form = document.getElementById("contact-form");
  const status = form.querySelector(".form-status");
  const button = form.querySelector("button");
  const say = (msg, kind = "") => { status.textContent = msg; status.className = `form-status ${kind}`; };

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const data = new FormData(form);
    if (data.get("_gotcha")) return; // robô preencheu o campo escondido

    if (!CONTACT_FORM_ENDPOINT) {
      const subject = t("mailSubject", data.get("name"));
      const body = `${data.get("message")}\n\n— ${data.get("name")} (${data.get("email")})`;
      location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      say(t("formMailto"));
      return;
    }

    data.append("_subject", t("mailSubject", data.get("name"))); // assunto do e-mail que chega pelo Formspree
    button.disabled = true;
    say(t("formSending"));
    try {
      const res = await fetch(CONTACT_FORM_ENDPOINT, { method: "POST", body: data, headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(res.status);
      form.reset();
      say(t("formSent"), "ok");
    } catch {
      say(t("formError", CONTACT_EMAIL), "error");
    } finally {
      button.disabled = false;
    }
  });
}

// Endereços sem "#": artistgarcia.com/ (portfolio), /concept-art, /illustration, /about,
// /contact e /<id do projeto>. Qualquer endereço desconhecido também cai no portfolio.
// (O servidor entrega sempre o index.html para esses endereços: veja o arquivo .htaccess.)
const pageId = () => decodeURIComponent(location.pathname).replace(/^\/+|\/+$/g, "");
function route(keepScroll = false) {
  const id = pageId();
  const project = PROJECTS.find(p => p.id === id);
  // Para de observar os elementos da página anterior, que vão ser trocados.
  view.querySelectorAll(".reveal").forEach(el => { revealObserver.unobserve(el); hideObserver.unobserve(el); });
  if (project) renderProject(project);
  else if (id === "about") renderAbout();
  else if (id === "contact") renderContact();
  else renderHome(FILTERS.some(f => f.id === id) ? id : "portfolio");

  const active = id === "about" || id === "contact" ? id : "home";
  document.querySelectorAll("[data-nav]").forEach(a => a.classList.toggle("on", a.dataset.nav === active));
  if (keepScroll !== true) window.scrollTo(0, 0);
  enterUntil = performance.now() + ENTER_WINDOW_MS;
  watchReveal(view.querySelectorAll(".filters, .card, .project > *, .about > *, .contact-form"));
}

// Animação de entrada: os elementos aparecem em sequência, de cima para baixo,
// conforme entram na tela rolando para baixo. Rolando para cima, o que sai por baixo
// da tela some, para animar de novo ao descer; o que estava acima não anima ao voltar.
const REVEAL_STEP_MS = 160; // intervalo entre um elemento e o próximo
// Ao abrir uma aba, o que já aparece na tela usa uma versão mais curta e rápida
// da animação (classe "quick"); a do scroll continua a mesma.
const ENTER_STEP_MS = 90;
const ENTER_WINDOW_MS = 1500; // tempo após abrir a aba em que a entrada conta como "abrindo a aba"
let enterUntil = performance.now() + ENTER_WINDOW_MS;
const byPosition = (a, b) => {
  const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
  return Math.round(ra.top - rb.top) || ra.left - rb.left;
};
const revealObserver = new IntersectionObserver(entries => {
  entries.filter(e => e.isIntersecting && !e.target.classList.contains("in"))
    .sort((a, b) => byPosition(a.target, b.target)).forEach((e, i) => {
      const el = e.target;
      // Entrando pelo topo (rolando para cima): aparece direto, sem animação.
      el.classList.toggle("instant", e.boundingClientRect.top < 0);
      const quick = performance.now() < enterUntil;
      el.classList.toggle("quick", quick);
      el.style.setProperty("--delay", `${i * (quick ? ENTER_STEP_MS : REVEAL_STEP_MS)}ms`);
      el.classList.add("in");
      // Sem animação (aparece direto ou "reduzir movimento" ligado): já fica pronto para o hover.
      if (el.classList.contains("instant") || reduceMotion.matches) el.classList.add("ready");
    });
}, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" }); // anima só quando já entrou um pouco na tela
// Some só quando o elemento saiu por completo pela parte de baixo da tela.
const hideObserver = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (!e.isIntersecting && e.boundingClientRect.top > 0) e.target.classList.remove("in", "instant", "quick", "ready");
  });
}, { threshold: 0 });
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
function watchReveal(elements) {
  elements.forEach(el => {
    el.classList.add("reveal");
    // "ready" = terminou de aparecer; o zoom de hover dos cards só vale a partir daí.
    el.addEventListener("animationend", e => {
      if (e.target === el && e.animationName === "reveal-move") el.classList.add("ready");
    });
    const watch = () => { revealObserver.observe(el); hideObserver.observe(el); };
    // Espera a imagem carregar: antes disso ela tem altura zero e pareceria estar na tela.
    const im = el.matches("figure") && el.querySelector("img");
    if (im && !im.complete) {
      im.addEventListener("load", watch, { once: true });
      im.addEventListener("error", watch, { once: true });
    } else {
      watch();
    }
  });
}
watchReveal(document.querySelectorAll(".top .mark, .top .nav a, .top .lang"));

// Imagem ampliada: clique numa imagem do projeto para abrir; clique de novo (ou Esc) para fechar.
// Se o projeto tiver "finalHD", a versão em alta resolução é carregada ao abrir e entra no lugar
// assim que termina de baixar, para ver mais detalhes.
// Zoom: a rodinha do mouse aproxima/afasta. Com zoom, a imagem acompanha o mouse: levar o mouse
// para um canto da tela mostra aquele canto da imagem (navegar sem precisar clicar nem arrastar).
// Avisos: ao abrir ("use a rodinha") e no primeiro zoom ("mova o mouse para navegar").
const lbImg = lightbox.querySelector("img");
const lbHint = lightbox.querySelector(".lightbox-hint");
const zoom = { s: 1, x: 0, y: 0, base: null, mx: innerWidth / 2, my: innerHeight / 2, panHinted: false };
let hintTimer = 0;

function applyZoom() { lbImg.style.transform = zoom.s > 1 ? `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})` : ""; }
// Limite do zoom: cada pixel da imagem ocupa um pixel real da tela (no mínimo 2x).
const maxZoom = () => Math.max(2, (lbImg.naturalWidth || zoom.base.width) / (zoom.base.width * (devicePixelRatio || 1)));
// Posiciona a imagem ampliada conforme o mouse. A faixa útil vai de 10% a 90% da tela,
// assim não é preciso encostar o mouse na borda para chegar ao canto da imagem.
function place() {
  const b = zoom.base, vw = innerWidth, vh = innerHeight;
  const W = b.width * zoom.s, H = b.height * zoom.s;
  const tx = Math.min(1, Math.max(0, (zoom.mx - vw * 0.1) / (vw * 0.8)));
  const ty = Math.min(1, Math.max(0, (zoom.my - vh * 0.1) / (vh * 0.8)));
  zoom.x = W <= vw ? (vw - W) / 2 - b.left : -b.left - tx * (W - vw);
  zoom.y = H <= vh ? (vh - H) / 2 - b.top : -b.top - ty * (H - vh);
  applyZoom();
}
function setZoom(s) {
  if (!zoom.base) { lbImg.style.transform = ""; zoom.base = lbImg.getBoundingClientRect(); }
  zoom.s = Math.min(maxZoom(), Math.max(1, s));
  place();
}
function resetZoom() { zoom.s = 1; zoom.x = 0; zoom.y = 0; zoom.base = null; applyZoom(); }
function showHint(key) {
  lbHint.textContent = t(key);
  requestAnimationFrame(() => lbHint.classList.add("show"));
  clearTimeout(hintTimer); hintTimer = setTimeout(hideHint, 3500);
}
function hideHint() { clearTimeout(hintTimer); lbHint.classList.remove("show"); }

view.addEventListener("click", e => {
  const target = e.target.closest("figure img");
  if (!target) return;
  resetZoom();
  lbImg.src = target.currentSrc || target.src;
  lbImg.alt = target.alt;
  lightbox.hidden = false;
  document.documentElement.style.overflow = "hidden"; // a página de trás não rola enquanto está aberta
  // aviso do zoom (só em aparelhos com mouse); some sozinho ou ao usar a rodinha
  zoom.panHinted = false;
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) showHint("zoomHint");
  const hd = target.dataset.hd;
  if (hd) {
    const big = new Image();
    big.onload = () => { if (!lightbox.hidden && lbImg.src === target.src) lbImg.src = big.src; };
    big.src = hd;
  }
});
function closeLightbox() {
  lightbox.hidden = true;
  document.documentElement.style.overflow = "";
  hideHint(); resetZoom();
}
lightbox.addEventListener("click", closeLightbox);
document.addEventListener("keydown", e => { if (e.key === "Escape" && !lightbox.hidden) closeLightbox(); });
lightbox.addEventListener("wheel", e => {
  e.preventDefault();
  zoom.mx = e.clientX; zoom.my = e.clientY;
  setZoom(zoom.s * Math.exp(-e.deltaY * 0.0015));
  if (zoom.s > 1 && !zoom.panHinted) { zoom.panHinted = true; showHint("panHint"); }
  else if (lbHint.textContent === t("zoomHint")) hideHint();
}, { passive: false });
lightbox.addEventListener("mousemove", e => {
  zoom.mx = e.clientX; zoom.my = e.clientY;
  if (zoom.s > 1) place();
});
addEventListener("resize", () => { if (!lightbox.hidden) resetZoom(); });

// Animação quadro a quadro (logo e ícones das redes sociais): repete os quadros o tempo todo,
// no computador e no celular. Os quadros são PNGs brancos usados como "máscara" (classe .tint
// no CSS), assim a cor pode mudar: branco normalmente, laranja do site com o mouse em cima.
// Quem pede "reduzir movimento" no sistema vê só o quadro 1, parado.
const FRAME_MS = 120;
const reduceMotionPref = matchMedia("(prefers-reduced-motion: reduce)");
function animateFrames(image, frames) {
  frames.forEach(src => { new Image().src = src; }); // pré-carrega para não piscar
  const tint = document.createElement("span");
  tint.className = "tint";
  image.replaceWith(tint);
  tint.appendChild(image); // a <img> continua ali (invisível) para dar o tamanho e o texto alternativo
  let frame = 0;
  // Endereço completo: dentro do CSS um caminho relativo seria lido a partir da pasta css/.
  const urls = frames.map(src => `url("${new URL(src, document.baseURI).href}")`);
  const show = () => tint.style.setProperty("--frame", urls[frame]);
  show();
  setInterval(() => {
    if (reduceMotionPref.matches) { frame = 0; show(); return; }
    frame = (frame + 1) % frames.length;
    show();
  }, FRAME_MS);
}
const logo = document.getElementById("logo");
animateFrames(logo, [1, 2, 3, 4].map(n => `images/logo/garcia-${n}.png`));

// Redes sociais no rodapé. Para esconder uma, deixe o link vazio ("").
const SOCIAL = [
  { id: "instagram", name: "Instagram", url: "https://www.instagram.com/garcia.jvs/" },
  { id: "linkedin", name: "LinkedIn", url: "https://www.linkedin.com/in/jo%C3%A3o-victor-garcia-269494208/" },
  { id: "tiktok", name: "TikTok", url: "https://www.tiktok.com/@garciajvs" }
];
const socialBox = document.getElementById("social");
SOCIAL.filter(s => s.url).forEach(s => {
  const frames = [1, 2, 3, 4].map(n => `images/social/${s.id}-${n}.png`);
  const a = document.createElement("a");
  a.className = "social-icon";
  a.href = s.url;
  a.target = "_blank";
  a.rel = "noopener";
  a.setAttribute("aria-label", s.name);
  a.innerHTML = `<img src="${frames[0]}" alt="">`;
  socialBox.appendChild(a);
  animateFrames(a.querySelector("img"), frames);
});

// Idioma: textos fixos da página (cabeçalho, título da aba) e botões EN / PT.
function applyLanguage() {
  document.documentElement.lang = LANG === "pt" ? "pt-BR" : "en";
  document.title = t("pageTitle");
  document.querySelector('meta[name="description"]').content = t("pageDescription");
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-label]").forEach(el => el.setAttribute("aria-label", t(el.dataset.i18nLabel)));
  document.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lang === LANG)));
}
document.querySelectorAll("[data-lang]").forEach(b => b.addEventListener("click", () => {
  if (b.dataset.lang === LANG) return;
  LANG = b.dataset.lang;
  sessionStorage.setItem("lang", LANG);
  applyLanguage();
  route(true); // redesenha a página atual no novo idioma, sem voltar ao topo
}));

applyLanguage();

// Links internos trocam de página sem recarregar o site (o endereço muda normalmente).
document.addEventListener("click", e => {
  const a = e.target.closest("a[href]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.target === "_blank" || a.origin !== location.origin || a.hasAttribute("download")) return;
  e.preventDefault();
  if (a.pathname !== location.pathname) history.pushState(null, "", a.pathname);
  route();
});
window.addEventListener("popstate", () => route()); // botões voltar/avançar do navegador

// Endereços antigos continuam funcionando: /#bjorn vira /bjorn e /portfolio vira /.
const legacy = location.hash.slice(1);
if (legacy || pageId() === "portfolio") {
  history.replaceState(null, "", legacy && legacy !== "portfolio" ? "/" + legacy : "/");
}
route();
