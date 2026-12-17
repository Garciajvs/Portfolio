// Recorte da thumbnail: um quadro fixo sobre a imagem; você arrasta a imagem e dá zoom
// (rodinha do mouse, controle deslizante ou dois dedos). Ao lado, a prévia do card como no site.
import { esc } from './util.js';
import { I } from './icons.js';
import { modal } from './ui.js';

// sources: [{ uid, display (endereço para mostrar), path?, label }]
// initial: { sourceUid, x, y, w, h } em frações da imagem (recorte anterior), ou null.
// onApply({ sourceUid, rect }) gera a thumbnail; pode demorar (é assíncrono).
export function openCropper({ sources, startUid, initial, ratio = 1, title, subtitle, onApply }) {
  let src = sources.find(s => s.uid === startUid) || sources[0];
  const dlg = modal({
    title: 'Recortar thumbnail',
    wide: true,
    body: `
      <div class="crop">
        <div class="crop-main">
          <div class="crop-stage" id="cs">
            <img id="ci" alt="" draggable="false">
            <div class="crop-frame" id="cf"><i></i><i></i><i></i><i></i></div>
            <div class="crop-loading" id="cl"><span class="spinner"></span></div>
          </div>
          <div class="zoom-row">
            <button type="button" class="btn icon ghost" id="czo" aria-label="Diminuir zoom">${I.zoomOut}</button>
            <input type="range" id="cz" min="0" max="1000" value="0" aria-label="Zoom">
            <button type="button" class="btn icon ghost" id="czi" aria-label="Aumentar zoom">${I.zoomIn}</button>
            <button type="button" class="btn ghost" id="cfit">Enquadrar tudo</button>
          </div>
          <p class="hint small">Arraste a imagem para posicionar. Zoom com a rodinha do mouse, com o controle acima ou com dois dedos.</p>
        </div>
        <div class="crop-side">
          <span class="label">Como fica no site</span>
          <div class="crop-card" id="cc" style="aspect-ratio:${ratio}">
            <div class="crop-card-img"><img id="cpi" alt=""></div>
            <div class="crop-card-info"><h3>${esc(title || 'Sem título')}</h3><span>${esc(subtitle || '')}</span></div>
          </div>
          ${sources.length > 1 ? `
          <span class="label">Imagem de origem</span>
          <div class="sources" id="csrc">${sources.map(s => `
            <button type="button" data-uid="${esc(s.uid)}" class="${s === src ? 'on' : ''}" title="${esc(s.label || '')}">
              <img src="${esc(s.display)}" ${s.path ? `data-path="${esc(s.path)}"` : ''} alt="" draggable="false">
            </button>`).join('')}
          </div>` : ''}
        </div>
      </div>`,
    actions: [
      { label: 'Cancelar' },
      {
        label: `${I.check} Aplicar recorte`, primary: true,
        onClick: async () => {
          if (!ready) return false;
          await onApply({ sourceUid: src.uid, rect: rect() });
        }
      }
    ],
    onClose: () => removeEventListener('resize', onResize)
  });

  const $ = id => dlg.el.querySelector('#' + id);
  const stage = $('cs'), im = $('ci'), frame = $('cf'), loading = $('cl'), zoom = $('cz'), pim = $('cpi'), card = $('cc');
  let nw = 1, nh = 1, s = 1, cx = 0, cy = 0, minS = 1, maxS = 8, ready = false;
  let SW = 0, SH = 0, FW = 0, FH = 0;

  function layout() {
    SW = stage.clientWidth; SH = stage.clientHeight;
    const pad = Math.min(40, SW * 0.06);
    const maxW = SW - pad * 2, maxH = SH - pad * 2;
    if (ratio >= maxW / maxH) { FW = maxW; FH = maxW / ratio; } else { FH = maxH; FW = maxH * ratio; }
    Object.assign(frame.style, { left: (SW - FW) / 2 + 'px', top: (SH - FH) / 2 + 'px', width: FW + 'px', height: FH + 'px' });
    minS = Math.max(FW / nw, FH / nh);
    maxS = minS * 8;
  }

  function clamp() {
    s = Math.min(maxS, Math.max(minS, s));
    const hw = FW / 2 / s, hh = FH / 2 / s;
    cx = Math.min(nw - hw, Math.max(hw, cx));
    cy = Math.min(nh - hh, Math.max(hh, cy));
  }

  function rect() {
    const w = FW / s, h = FH / s;
    return { x: (cx - w / 2) / nw, y: (cy - h / 2) / nh, w: w / nw, h: h / nh };
  }

  function setRect(r) {
    s = FW / (r.w * nw);
    cx = (r.x + r.w / 2) * nw;
    cy = (r.y + r.h / 2) * nh;
  }

  let raf = 0;
  function draw() {
    clamp();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      im.style.width = nw + 'px';
      im.style.height = nh + 'px';
      im.style.transform = `translate(${SW / 2 - cx * s}px, ${SH / 2 - cy * s}px) scale(${s})`;
      zoom.value = maxS > minS ? Math.round(1000 * Math.log(s / minS) / Math.log(maxS / minS)) : 0;
      // prévia do card
      const r = rect(), cw = card.clientWidth, k = cw / (r.w * nw);
      pim.style.width = nw * k + 'px';
      pim.style.height = nh * k + 'px';
      pim.style.transform = `translate(${-r.x * nw * k}px, ${-r.y * nh * k}px)`;
    });
  }

  function zoomAt(px, py, ns) {
    const b = stage.getBoundingClientRect();
    const ox = px - b.left - SW / 2, oy = py - b.top - SH / 2;
    const ix = cx + ox / s, iy = cy + oy / s;
    s = Math.min(maxS, Math.max(minS, ns));
    cx = ix - ox / s;
    cy = iy - oy / s;
  }
  const zoomCenter = ns => { const b = stage.getBoundingClientRect(); zoomAt(b.left + SW / 2, b.top + SH / 2, ns); draw(); };

  function load(source) {
    ready = false;
    loading.hidden = false;
    const init = initial && initial.sourceUid === source.uid ? initial : null;
    im.onload = () => {
      nw = im.naturalWidth; nh = im.naturalHeight;
      pim.src = im.src;
      layout();
      if (init) setRect(init); else { s = minS; cx = nw / 2; cy = nh / 2; }
      ready = true;
      loading.hidden = true;
      draw();
    };
    delete im.dataset.fb;
    if (source.path) im.dataset.path = source.path; else delete im.dataset.path;
    im.src = source.display;
  }

  // Arrastar e pinçar
  const pts = new Map();
  stage.addEventListener('pointerdown', e => {
    if (!ready) return;
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.classList.add('grabbing');
  });
  stage.addEventListener('pointermove', e => {
    const prev = pts.get(e.pointerId);
    if (!prev || !ready) return;
    const cur = { x: e.clientX, y: e.clientY };
    if (pts.size === 1) {
      cx -= (cur.x - prev.x) / s;
      cy -= (cur.y - prev.y) / s;
    } else if (pts.size === 2) {
      const other = [...pts.entries()].find(([id]) => id !== e.pointerId)[1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(cur.x - other.x, cur.y - other.y);
      const m0 = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
      const m1 = { x: (cur.x + other.x) / 2, y: (cur.y + other.y) / 2 };
      cx -= (m1.x - m0.x) / s;
      cy -= (m1.y - m0.y) / s;
      if (d0 > 0) zoomAt(m1.x, m1.y, s * d1 / d0);
    }
    pts.set(e.pointerId, cur);
    draw();
  });
  const release = e => { pts.delete(e.pointerId); if (!pts.size) stage.classList.remove('grabbing'); };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    if (!ready) return;
    zoomAt(e.clientX, e.clientY, s * Math.exp(-e.deltaY * 0.0015));
    draw();
  }, { passive: false });

  zoom.addEventListener('input', () => ready && zoomCenter(minS * Math.pow(maxS / minS, zoom.value / 1000)));
  $('czi').onclick = () => ready && zoomCenter(s * 1.25);
  $('czo').onclick = () => ready && zoomCenter(s / 1.25);
  $('cfit').onclick = () => { if (!ready) return; s = minS; cx = nw / 2; cy = nh / 2; draw(); };

  dlg.el.querySelector('#csrc')?.addEventListener('click', e => {
    const b = e.target.closest('button[data-uid]');
    if (!b) return;
    src = sources.find(x => x.uid === b.dataset.uid);
    dlg.el.querySelectorAll('#csrc button').forEach(x => x.classList.toggle('on', x === b));
    load(src);
  });

  const onResize = () => {
    if (!ready) return;
    const r = rect();
    layout();
    setRect(r);
    draw();
  };
  addEventListener('resize', onResize);

  requestAnimationFrame(() => load(src));
}
