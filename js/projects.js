// Lista de projetos do portfólio.
// Para adicionar um projeto: copie um bloco, troque o id, os textos e os caminhos das imagens.
// As imagens ficam em images/<id-do-projeto>/.
// Textos com { en, pt } aparecem no idioma escolhido no site; um texto simples vale para os dois.
// "gallery" = outras imagens mostradas logo após a principal, sem título.
// "process" = imagens sob o título "Process" (pode ficar de fora).
// Tamanho de cada imagem:
//   size: "fit"  = Fit in view: menor, cabendo inteira na altura da tela (bom para esboços altos).
//   size: "full" = Full size: ocupa a largura toda do projeto. É o padrão: sem a chave, a imagem fica "full".
// Para a imagem principal, escreva finalSize: "fit" logo abaixo de final.
// "finalHD" (opcional) = versão maior da imagem principal (até ~3600 px), carregada só ao abrir a
// imagem ampliada, com mais detalhes. Ex.: finalHD: "images/bjorn/final-hd.jpg".
// Filtros do portfólio: o projeto entra em "Concept Art" e/ou "Illustration" pelo subtítulo em inglês
// (se tiver "concept" ou "illustration"). Para escolher na mão: category: "concept-art", "illustration"
// ou ["concept-art", "illustration"].
// "sections" = blocos extras, cada um com seu próprio título: [{ title: "Concept", images: [...] }].
const PROJECTS = [
  {
    id: "witches-from-drokma",
    title: "Witches from Drokma",
    subtitle: "Concept art",
    thumb: "images/porcelain-doll/thumb.jpg",
    final: "images/porcelain-doll/owl-witch.jpg",
    finalHD: "images/porcelain-doll/owl-witch-hd.jpg",
    gallery: [
      {
        src: "images/porcelain-doll/twin-sisters.jpg"
      }
    ]
  },
  {
    id: "thales",
    title: "Thales, the Monster Hunter",
    subtitle: "Concept art",
    thumb: "images/thales/thumb.jpg",
    final: "images/thales/hunter-v2.jpg",
    finalHD: "images/thales/hunter-hd.jpg",
    gallery: [
      {
        src: "images/thales/demon.jpg"
      },
      {
        src: "images/thales/dragon.jpg"
      },
      {
        src: "images/thales/monsters.jpg"
      }
    ]
  },
  {
    id: "desert-drifter",
    title: "The Desert Drifter",
    subtitle: "Concept art",
    thumb: "images/desert-drifter/thumb.jpg",
    final: "images/desert-drifter/final.jpg",
    finalHD: "images/desert-drifter/final-hd.jpg"
  },
  {
    id: "m-kty",
    title: "M-KTY",
    subtitle: "Concept art",
    thumb: "images/m-kty/thumb.jpg",
    final: "images/m-kty/title-board.jpg",
    finalHD: "images/m-kty/title-board-hd.jpg",
    gallery: [
      { src: "images/m-kty/robot-board.jpg" },
      { src: "images/m-kty/katya-board.jpg" },
      { src: "images/m-kty/moveset.jpg" }
    ],
    process: [
      { src: "images/m-kty/robot-sketches.jpg" },
      { src: "images/m-kty/katya-sketches.jpg" }
    ]
  },
  {
    id: "porcelain-doll",
    title: "The Porcelain Doll",
    subtitle: "Concept art",
    thumb: "images/mel/thumb.jpg",
    final: "images/mel/final.jpg",
    finalHD: "images/mel/final-hd.jpg",
    gallery: [
      {
        src: "images/mel/backview.jpg"
      },
      {
        src: "images/mel/cinematic.jpg"
      },
      {
        src: "images/mel/baby-apolo.jpg"
      }
    ],
    process: [
      {
        src: "images/mel/color-sketches.jpg"
      },
      {
        src: "images/mel/sketches.jpg"
      }
    ]
  },
  {
    id: "thor",
    title: "Snowman Thor",
    subtitle: { en: "Splash illustration for SMITE", pt: "Ilustração splash para SMITE" },
    thumb: "images/thor/thumb.jpg",
    final: "images/thor/final.jpg",
    finalHD: "images/thor/final-hd.jpg",
    process: [
      {
        src: "images/thor/sketches.jpg"
      },
      {
        src: "images/thor/thumbnails.jpg"
      }
    ]
  },
  {
    id: "bjorn",
    title: "Bjorn, the Berserker",
    subtitle: "Concept art",
    thumb: "images/bjorn/thumb.jpg",
    final: "images/bjorn/final.jpg",
    finalHD: "images/bjorn/final-hd.jpg",
    process: [
      { src: "images/bjorn/sketch.jpg", size: "fit" },
      { src: "images/bjorn/lineart.jpg", size: "fit" },
      { src: "images/bjorn/flats.jpg", size: "fit" }
    ]
  },
  {
    id: "lucia",
    title: "Lucia, the Dragon Hunter",
    subtitle: "Concept art",
    thumb: "images/lucia/thumb.jpg",
    final: "images/lucia/final.jpg",
    finalHD: "images/lucia/final-hd.jpg",
    process: [
      {
        src: "images/lucia/sketch.jpg"
      }
    ]
  },
  {
    id: "knightmare-neckbreaker",
    title: "Knightmare and Neckbreaker",
    subtitle: "Concept art",
    thumb: "images/knightmare-neckbreaker/thumb.jpg",
    final: "images/knightmare-neckbreaker/final.jpg",
    finalHD: "images/knightmare-neckbreaker/final-hd.jpg",
    gallery: [
      { src: "images/knightmare-neckbreaker/knightmare.jpg" },
      { src: "images/knightmare-neckbreaker/neckbreaker.jpg" }
    ],
    process: [
      { src: "images/knightmare-neckbreaker/sketch.jpg" }
    ]
  },
  {
    id: "gentleman-ra",
    title: "Gentleman Ra",
    subtitle: { en: "Splash illustration for SMITE", pt: "Ilustração splash para SMITE" },
    thumb: "images/gentleman-ra/thumb.jpg",
    final: "images/gentleman-ra/final.jpg",
    process: [
      { src: "images/gentleman-ra/thumbnails.jpg" }
    ]
  },
  {
    id: "sir-hannon",
    title: "Sir Hannon, the Handsome",
    subtitle: "Concept art",
    thumb: "images/sir-hannon/thumb.jpg",
    final: "images/sir-hannon/final.jpg"
  },
  {
    id: "cupid",
    title: "Cupid, Mighty Mage",
    subtitle: { en: "Splash illustration for SMITE", pt: "Ilustração splash para SMITE" },
    thumb: "images/cupid/thumb.jpg",
    final: "images/cupid/final.jpg",
    finalHD: "images/cupid/final-hd.jpg",
    process: [
      {
        src: "images/cupid/thumbnails.jpg"
      },
      {
        src: "images/cupid/line.jpg"
      }
    ]
  },
  {
    id: "freya",
    title: "Neon Strikes Freya",
    subtitle: { en: "Splash illustration for SMITE", pt: "Ilustração splash para SMITE" },
    thumb: "images/freya/thumb.jpg",
    final: "images/freya/final.jpg",
    finalHD: "images/freya/final-hd.jpg",
    process: [
      {
        src: "images/freya/sketches.jpg",
        narrow: true
      },
      {
        src: "images/freya/thumbnails.jpg"
      }
    ]
  },
  {
    id: "jinx",
    title: "Gettin' Jinxed!",
    subtitle: { en: "Illustration", pt: "Ilustração" },
    thumb: "images/jinx/thumb.jpg",
    final: "images/jinx/final.jpg",
    process: [
      {
        src: "images/jinx/thumbnails.jpg"
      },
      {
        video: { webm: "images/jinx/process.webm", mp4: "images/jinx/process.mp4" },
        width: 1200,
        height: 638
      }
    ]
  },
  {
    id: "tidehunter",
    title: "Tidehunter",
    subtitle: { en: "Illustration", pt: "Ilustração" },
    thumb: "images/tidehunter/thumb.jpg",
    final: "images/tidehunter/final.jpg",
    process: [
      { src: "images/tidehunter/thumbnails.jpg" },
      { src: "images/tidehunter/color-thumbnails.jpg" },
      {
        video: { webm: "images/tidehunter/process.webm", mp4: "images/tidehunter/process.mp4" },
        width: 1200,
        height: 640
      }
    ]
  },
  {
    id: "ahshala",
    title: "Ah'shala",
    subtitle: { en: "Illustration & concept art", pt: "Ilustração e concept art" },
    category: "illustration",
    thumb: "images/ahshala/thumb.jpg",
    final: "images/ahshala/final.jpg",
    finalHD: "images/ahshala/final-hd.jpg",
    gallery: [
      {
        video: { webm: "images/ahshala/process.webm", mp4: "images/ahshala/process.mp4" },
        width: 1362,
        height: 644
      },
      {
        src: "images/ahshala/thumbnails.jpg",
        size: "fit"
      }
    ],
    sections: [
      {
        title: "Concept",
        images: [
          {
            src: "images/ahshala/concept.jpg"
          },
          {
            src: "images/ahshala/lineart.jpg",
            size: "fit"
          }
        ]
      }
    ]
  }
];
