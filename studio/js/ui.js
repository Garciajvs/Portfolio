// Janelas (modais), confirmações e avisos rápidos (toasts).
import { esc } from './util.js';
import { I } from './icons.js';

const stack = [];

// actions: [{ label, primary, danger, onClick }]. onClick pode ser assíncrono;
// se devolver false, a janela continua aberta.
export function modal({ title, body = '', actions = [], wide = false, onClose, dismissable = true }) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `
    <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head"><h2>${esc(title)}</h2><button class="btn icon ghost" data-close aria-label="Fechar">${I.x}</button></div>
      <div class="modal-body"></div>
      <div class="modal-foot"></div>
    </div>`;
  const el = back.querySelector('.modal');
  const bodyEl = back.querySelector('.modal-body');
  const foot = back.querySelector('.modal-foot');
  let closed = false, locked = !dismissable;

  const api = {
    el, body: bodyEl,
    close() {
      if (closed) return;
      closed = true;
      back.remove();
      stack.splice(stack.indexOf(api), 1);
      if (!stack.length) document.documentElement.classList.remove('has-modal');
      onClose?.();
    },
    setBody(html) { bodyEl.innerHTML = html; },
    setActions(list) {
      foot.innerHTML = list.map((a, i) =>
        `<button class="btn ${a.primary ? 'primary' : ''} ${a.danger ? 'danger-solid' : ''}" data-i="${i}">${a.label}</button>`).join('');
      foot.hidden = !list.length;
      foot.querySelectorAll('[data-i]').forEach(b => {
        b.onclick = async () => {
          const a = list[b.dataset.i];
          if (a.href) { window.open(a.href, '_blank', 'noopener'); return; }
          if (a.onClick) {
            b.disabled = true;
            try {
              if ((await a.onClick(api)) === false) { b.disabled = false; return; }
            } catch (e) {
              b.disabled = false;
              toast(e.message || String(e), 'error');
              return;
            }
          }
          api.close();
        };
      });
    },
    lock(v) { locked = v; back.querySelector('[data-close]').hidden = v; }
  };

  api.setBody(body);
  api.setActions(actions);
  api.lock(locked);
  back.querySelector('[data-close]').onclick = () => !locked && api.close();
  let downOnBack = false;
  back.addEventListener('pointerdown', e => { downOnBack = e.target === back; });
  back.addEventListener('click', e => { if (e.target === back && downOnBack && !locked) api.close(); });
  document.body.appendChild(back);
  document.documentElement.classList.add('has-modal');
  stack.push(api);
  requestAnimationFrame(() => {
    const f = el.querySelector('[autofocus], .modal-body input:not([type=hidden]), .modal-body textarea') || foot.querySelector('.primary');
    f?.focus({ preventScroll: true });
  });
  api.isLocked = () => locked;
  return api;
}

addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !stack.length) return;
  const top = stack[stack.length - 1];
  if (!top.isLocked()) top.close();
});

export function confirmDlg({ title, body, ok = 'OK', cancel = 'Cancelar', danger = false }) {
  return new Promise(resolve => {
    let v = false;
    modal({
      title,
      body: `<p class="confirm-text">${body}</p>`,
      actions: [{ label: cancel }, { label: ok, primary: !danger, danger, onClick: () => { v = true; } }],
      onClose: () => resolve(v)
    });
  });
}

// Aviso rápido no rodapé. Com "action", mostra um botão (ex.: Desfazer).
export function toast(msg, kind = '', { action, onAction, ms = 4200 } = {}) {
  const box = document.getElementById('toasts');
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="toast-btn">${esc(action)}</button>` : ''}`;
  box.appendChild(t);
  let gone = false;
  const close = () => {
    if (gone) return;
    gone = true;
    t.classList.add('out');
    setTimeout(() => t.remove(), 200);
  };
  if (action) t.querySelector('button').onclick = () => { close(); onAction?.(); };
  setTimeout(close, kind === 'error' ? Math.max(ms, 7000) : ms);
  return close;
}
