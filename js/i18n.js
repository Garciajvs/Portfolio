// Textos do site em inglês (en) e português (pt).
// Para mudar um texto, edite aqui nos dois idiomas.
const STRINGS = {
  en: {
    pageTitle: "João Victor Garcia · Concept Art & Illustration",
    pageDescription: "Concept art and illustration portfolio for video games by João Victor Garcia.",
    navPortfolio: "Portfolio",
    navAbout: "About",
    navContact: "Contact me",
    logoLabel: "João Victor Garcia, portfolio",
    langLabel: "Language",
    zoomHint: "Use the mouse wheel to zoom",
    panHint: "Move the mouse to look around",
    homeHeading: "João Victor Garcia, concept art and illustration for video games",
    filterLabel: "Filter projects",
    filterAll: "All",
    filterConcept: "Concept Art",
    filterIllustration: "Illustration",
    back: "← Back to portfolio",
    process: "Process",
    moreProjects: "More projects",
    imageMissing: "Image missing",
    aboutTitle: "About",
    aboutText: "I'm João Victor Garcia, a concept artist and illustrator for video games.",
    aboutContact: "For commissions and collaborations:",
    portraitAlt: "Portrait of João Victor Garcia smiling, with curly hair and glasses.",
    contactTitle: "Contact me",
    contactText: "Open for freelance work, commissions and studio positions. Send me a message and I'll get back to you.",
    formName: "Name",
    formEmail: "Email",
    formMessage: "Message",
    formSend: "Send message",
    formSending: "Sending…",
    formSent: "Thanks! Your message was sent. I'll get back to you soon.",
    formError: email => `Something went wrong. Please email me directly at ${email}.`,
    formMailto: "Your email app should open with the message ready to send.",
    mailSubject: name => `Portfolio contact from ${name}`
  },
  pt: {
    pageTitle: "João Victor Garcia · Concept Art e Ilustração",
    pageDescription: "Portfólio de concept art e ilustração para video games de João Victor Garcia.",
    navPortfolio: "Portfólio",
    navAbout: "Sobre",
    navContact: "Contato",
    logoLabel: "João Victor Garcia, portfólio",
    langLabel: "Idioma",
    zoomHint: "Use o scroll do mouse para dar zoom",
    panHint: "Mova o mouse para navegar pela imagem",
    homeHeading: "João Victor Garcia, concept art e ilustração para video games",
    filterLabel: "Filtrar projetos",
    filterAll: "Todos",
    filterConcept: "Concept Art",
    filterIllustration: "Ilustração",
    back: "← Voltar ao portfólio",
    process: "Processo",
    moreProjects: "Mais projetos",
    imageMissing: "Imagem pendente",
    aboutTitle: "Sobre",
    aboutText: "Sou João Victor Garcia, concept artist e ilustrador para video games.",
    aboutContact: "Para trabalhos e parcerias:",
    portraitAlt: "Retrato de João Victor Garcia sorrindo, de cabelo cacheado e óculos.",
    contactTitle: "Contato",
    contactText: "Disponível para freelas, comissões e vagas em estúdio. Me mande uma mensagem que eu respondo em breve.",
    formName: "Nome",
    formEmail: "E-mail",
    formMessage: "Mensagem",
    formSend: "Enviar mensagem",
    formSending: "Enviando…",
    formSent: "Obrigado! Sua mensagem foi enviada. Respondo em breve.",
    formError: email => `Algo deu errado. Por favor, me escreva direto em ${email}.`,
    formMailto: "Seu programa de e-mail deve abrir com a mensagem pronta para enviar.",
    mailSubject: name => `Contato pelo portfólio: ${name}`
  }
};

const LANGS = ["en", "pt"];
const DEFAULT_LANG = "en";
// O site sempre abre em inglês. O português só vale depois que o visitante clica em PT,
// e é lembrado apenas nesta aba (sessionStorage): numa visita nova, volta ao inglês.
localStorage.removeItem("lang"); // limpa a escolha que versões antigas do site guardavam para sempre
const savedLang = sessionStorage.getItem("lang");
let LANG = LANGS.includes(savedLang) ? savedLang : DEFAULT_LANG;

// t("chave") devolve o texto no idioma atual.
function t(key, ...args) {
  const v = STRINGS[LANG][key] ?? STRINGS[DEFAULT_LANG][key];
  return typeof v === "function" ? v(...args) : v;
}

// L(campo) escolhe o idioma de um campo dos projetos: { en: "...", pt: "..." } ou texto simples.
function L(value) {
  if (value && typeof value === "object") return value[LANG] ?? value[DEFAULT_LANG];
  return value;
}
