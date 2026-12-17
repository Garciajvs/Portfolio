// Reordenar arrastando, com mouse ou com o dedo.
//   Mouse: clique e arraste qualquer parte do item.
//   Toque: arraste pela alça (.drag-handle) ou segure o item por um instante e arraste.
// Os outros itens deslizam para abrir espaço; ao soltar, onSort(de, para) recebe as posições.
let active = null; // arraste em andamento (só um por vez)
let lastEnd = 0;

// Enquanto arrasta com o dedo, a página não rola sozinha.
addEventListener('touchmove', e => { if (active?.started) e.preventDefault(); }, { passive: false });

const SKIP = 'input, textarea, select, button, a[href], label, summary, [contenteditable], .no-drag';

export function makeSortable(container, { items, handle = '.drag-handle', axis = 'grid', longPress = 380, onSort }) {
  container.addEventListener('pointerdown', e => {
    if (active || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const item = e.target.closest(items);
    if (!item || !container.contains(item)) return;
    const onHandle = !!e.target.closest(handle);
    if (!onHandle && e.target.closest(SKIP)) return;
    const d = active = {
      container, item, items, axis, onSort,
      x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY,
      id: e.pointerId, type: e.pointerType, started: false, timer: 0, raf: 0
    };
    if (e.pointerType === 'mouse') e.preventDefault(); // evita selecionar texto
    else if (onHandle) { e.preventDefault(); begin(d); }
    else d.timer = setTimeout(() => begin(d), longPress);
    addEventListener('pointermove', move, { passive: false });
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  });
  // O clique que termina um arraste não abre o item.
  container.addEventListener('click', e => {
    if (performance.now() - lastEnd < 350) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  // Segurar o dedo no Android abre o menu da imagem: não durante o arraste.
  container.addEventListener('contextmenu', e => {
    if (active || performance.now() - lastEnd < 800) e.preventDefault();
  });
}

function move(e) {
  const d = active;
  if (!d || e.pointerId !== d.id) return;
  d.lx = e.clientX; d.ly = e.clientY;
  if (!d.started) {
    const dist = Math.hypot(d.lx - d.x, d.ly - d.y);
    if (d.type === 'mouse') { if (dist > 5) begin(d); }
    else if (dist > 10) finish(); // o dedo andou antes do tempo: é rolagem da página
    return;
  }
  e.preventDefault();
  place(d);
  hitTest(d);
  autoScroll(d);
}

function up(e) {
  if (active && e.pointerId === active.id) finish();
}

function begin(d) {
  if (d.started || active !== d) return;
  clearTimeout(d.timer);
  d.started = true;
  const r = d.item.getBoundingClientRect();
  d.ox = d.x - r.left;
  d.oy = d.y - r.top;
  const g = d.ghost = d.item.cloneNode(true);
  g.classList.add('drag-ghost');
  g.removeAttribute('id');
  g.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
  Object.assign(g.style, {
    position: 'fixed', left: '0', top: '0', margin: '0', zIndex: '1000', pointerEvents: 'none',
    width: r.width + 'px', height: r.height + 'px', boxSizing: 'border-box'
  });
  document.body.appendChild(g);
  d.item.classList.add('drag-source');
  d.from = indexIn(d);
  document.documentElement.classList.add('dragging');
  if (d.type !== 'mouse') navigator.vibrate?.(12);
  place(d);
}

function place(d) {
  d.ghost.style.translate = `${d.lx - d.ox}px ${d.ly - d.oy}px`;
}

// Posição do item na página sem contar animações em andamento (evita "tremer").
function box(container, el) {
  const cr = container.getBoundingClientRect();
  return { l: cr.left + el.offsetLeft, t: cr.top + el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
}

function hitTest(d) {
  const { container, item } = d;
  const els = [...container.querySelectorAll(d.items)];
  const others = els.filter(el => el !== item);
  let target = null, after = false;
  for (const el of others) {
    const b = box(container, el);
    if (d.axis === 'y') {
      if (d.ly >= b.t && d.ly <= b.t + b.h) { target = el; after = d.ly > b.t + b.h / 2; break; }
    } else if (d.lx >= b.l && d.lx <= b.l + b.w && d.ly >= b.t && d.ly <= b.t + b.h) {
      target = el; after = d.lx > b.l + b.w / 2; break;
    }
  }
  if (!target && d.axis === 'y' && others.length) {
    const first = box(container, others[0]), last = box(container, others[others.length - 1]);
    if (d.ly < first.t) { target = others[0]; after = false; }
    else if (d.ly > last.t + last.h) { target = others[others.length - 1]; after = true; }
  }
  if (!target) return;
  if (after ? target.nextElementSibling === item : item.nextElementSibling === target) return;

  const before = new Map(els.map(el => [el, el.getBoundingClientRect()]));
  if (after) target.after(item); else target.before(item);
  for (const el of others) {
    const a = before.get(el), b = el.getBoundingClientRect();
    const dx = a.left - b.left, dy = a.top - b.top;
    if (dx || dy) {
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  }
}

// Rola a página quando o item chega perto da borda de cima ou de baixo.
function autoScroll(d) {
  cancelAnimationFrame(d.raf);
  const top = 70 + 64, bottom = innerHeight - 70;
  let v = 0;
  if (d.ly < top) v = -Math.min(24, Math.ceil((top - d.ly) / 5));
  else if (d.ly > bottom) v = Math.min(24, Math.ceil((d.ly - bottom) / 5));
  if (!v) return;
  const step = () => {
    if (active !== d) return;
    const y = scrollY;
    scrollBy(0, v);
    if (scrollY !== y) hitTest(d);
    d.raf = requestAnimationFrame(step);
  };
  d.raf = requestAnimationFrame(step);
}

function indexIn(d) {
  return [...d.container.querySelectorAll(d.items)].indexOf(d.item);
}

function finish() {
  const d = active;
  active = null;
  clearTimeout(d.timer);
  cancelAnimationFrame(d.raf);
  removeEventListener('pointermove', move);
  removeEventListener('pointerup', up);
  removeEventListener('pointercancel', up);
  if (!d.started) return;
  lastEnd = performance.now();
  document.documentElement.classList.remove('dragging');
  const to = indexIn(d);
  const r = d.item.getBoundingClientRect();
  const g = d.ghost;
  const done = () => {
    g.remove();
    d.item.classList.remove('drag-source');
    if (to !== d.from) d.onSort(d.from, to);
  };
  const anim = g.animate(
    [{ translate: g.style.translate, scale: '1.03' }, { translate: `${r.left}px ${r.top}px`, scale: '1' }],
    { duration: 170, easing: 'ease-out', fill: 'forwards' }
  );
  anim.onfinish = done;
  anim.oncancel = done;
}
