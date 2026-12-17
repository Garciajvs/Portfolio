// Preparo das imagens, no próprio aparelho, nos mesmos tamanhos que o site já usa:
//   imagens do projeto: 2000 px de largura;
//   versão HD da imagem principal: até 4000 px (só se a original for maior que ~2100 px);
//   thumbnail: 900 x 900.
export const MAX_W = 2000;
export const HD_W = 4000;
export const HD_MIN = 2100;
export const THUMB = 900;
const PREVIEW = 1600; // cópia leve, usada só dentro do app

const SUPPORTED = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;

export async function decode(blob) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* tenta pelo <img> */ }
  }
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { throw new Error('Não consegui abrir esta imagem. Use JPG, PNG ou WebP.'); }
  return img;
}

const sizeOf = src => ({ w: src.width || src.naturalWidth, h: src.height || src.naturalHeight });

function canvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toJpeg(c, q) {
  if (c.convertToBlob) return c.convertToBlob({ type: 'image/jpeg', quality: q });
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Falha ao gerar a imagem.'))), 'image/jpeg', q));
}

// Desenha a região (sx, sy, sw, sh) da imagem em w x h. Reduz em etapas de no máximo 2x
// para o resultado ficar nítido. Fundo branco para imagens com transparência.
async function render(src, sx, sy, sw, sh, w, h, q) {
  let cur = src;
  while (sw > w * 2 && sh > h * 2) {
    const nw = Math.round(sw / 2), nh = Math.round(sh / 2);
    const c = canvas(nw, nh);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(cur, sx, sy, sw, sh, 0, 0, nw, nh);
    cur = c; sx = 0; sy = 0; sw = nw; sh = nh;
  }
  const out = canvas(w, h);
  const g = out.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(cur, sx, sy, sw, sh, 0, 0, w, h);
  return toJpeg(out, q);
}

// Ao adicionar uma imagem: confere se abre, mede e faz uma cópia leve para mostrar no app.
export async function importImage(file) {
  if (!/^image\//.test(file.type) && !SUPPORTED.test(file.name)) {
    throw new Error(`“${file.name}” não é uma imagem. Use JPG, PNG ou WebP.`);
  }
  let src;
  try { src = await decode(file); } catch { throw new Error(`Não consegui abrir “${file.name}”. Use JPG, PNG ou WebP.`); }
  const { w, h } = sizeOf(src);
  const s = Math.min(1, PREVIEW / Math.max(w, h));
  const preview = await render(src, 0, 0, w, h, Math.round(w * s), Math.round(h * s), 0.85);
  src.close?.();
  return { w, h, preview };
}

// Versão para o site com no máximo maxW de largura. Um JPG que já está no tamanho e leve
// é enviado como está, sem perder qualidade numa nova compressão.
export async function resizeImage(blob, maxW, q = 0.88) {
  const src = await decode(blob);
  const { w, h } = sizeOf(src);
  if (blob.type === 'image/jpeg' && w <= maxW && blob.size <= 1.5 * 1024 * 1024) { src.close?.(); return blob; }
  const s = Math.min(1, maxW / w);
  const out = await render(src, 0, 0, w, h, Math.round(w * s), Math.round(h * s), q);
  src.close?.();
  return out;
}

// Recorte (rect em frações da imagem: x, y, w, h de 0 a 1).
export async function cropImage(blob, rect, outW, outH, q = 0.9) {
  const src = await decode(blob);
  const { w, h } = sizeOf(src);
  const out = await render(src, rect.x * w, rect.y * h, rect.w * w, rect.h * h, outW, outH, q);
  src.close?.();
  return out;
}

// Recorte inicial: o maior quadrado (ou proporção pedida) no centro da imagem.
export function centerRect(w, h, ratio = 1) {
  let cw = w, ch = w / ratio;
  if (ch > h) { ch = h; cw = h * ratio; }
  return { x: (w - cw) / 2 / w, y: (h - ch) / 2 / h, w: cw / w, h: ch / h };
}
