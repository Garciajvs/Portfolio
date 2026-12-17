// Conversa com o GitHub pela API REST, direto do aparelho.
// O token fica salvo só neste aparelho e só é enviado para api.github.com.
//
// Publicar = um único commit com todos os arquivos (imagens + projects.js), feito pela "Git Data API":
// cria os arquivos, monta a nova árvore de pastas, cria o commit e move o branch para ele.
const API = 'https://api.github.com';
const enc = p => String(p).split('/').map(encodeURIComponent).join('/');
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm', js: 'text/javascript', json: 'application/json' };

export class GitHubRepo {
  constructor({ owner, repo, branch, token }) {
    Object.assign(this, { owner, repo, branch, token });
    this.base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  }

  async req(method, path, body, { accept, raw, okStatuses = [] } = {}) {
    let res;
    try {
      res = await fetch(API + path, {
        method,
        cache: 'no-store',
        headers: {
          Accept: accept || 'application/vnd.github+json',
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch {
      throw Object.assign(new Error('Sem conexão com o GitHub. Verifique a internet.'), { offline: true });
    }
    if (okStatuses.includes(res.status)) return null;
    if (!res.ok) {
      let msg = '';
      try { msg = (await res.json()).message || ''; } catch { /* sem corpo */ }
      throw Object.assign(new Error(explain(res, msg)), { status: res.status });
    }
    if (raw) return res.blob();
    return res.status === 204 ? null : res.json();
  }

  info() { return this.req('GET', this.base); }

  async head() {
    const r = await this.req('GET', `${this.base}/git/ref/heads/${enc(this.branch)}`);
    return r.object.sha;
  }

  // Todos os arquivos do repositório nesse commit: caminho -> sha.
  async tree(commit) {
    const c = await this.req('GET', `${this.base}/git/commits/${commit}`);
    const t = await this.req('GET', `${this.base}/git/trees/${c.tree.sha}?recursive=1`);
    const map = new Map();
    for (const e of t.tree) if (e.type === 'blob') map.set(e.path, e.sha);
    return map;
  }

  async readText(path, ref) {
    const r = await this.req('GET', `${this.base}/contents/${enc(path)}?ref=${encodeURIComponent(ref || this.branch)}`, null, { okStatuses: [404] });
    if (!r) return null;
    if (Array.isArray(r)) throw new Error(`${path} é uma pasta, não um arquivo.`);
    let text;
    if (r.encoding === 'base64' && r.content) text = b64ToText(r.content);
    else text = await (await this.readBlob(path, ref)).text(); // arquivos acima de 1 MB
    return { sha: r.sha, text };
  }

  async readBlob(path, ref) {
    const q = ref ? `?ref=${encodeURIComponent(ref)}` : '';
    const b = await this.req('GET', `${this.base}/contents/${enc(path)}${q}`, null, { accept: 'application/vnd.github.raw+json', raw: true });
    // O GitHub responde com um tipo genérico; o tipo certo vem da extensão do arquivo.
    const type = MIME[String(path).split('.').pop().toLowerCase()];
    return type ? new Blob([b], { type }) : b;
  }

  // files: [{ path, text } | { path, blob }], deletes: [path]
  async commit({ parent, files, deletes = [], message, onProgress }) {
    const pc = await this.req('GET', `${this.base}/git/commits/${parent}`);
    const tree = [];
    let done = 0;
    await pool(files, 3, async f => {
      if (f.text != null) {
        tree.push({ path: f.path, mode: '100644', type: 'blob', content: f.text });
      } else {
        const content = await blobToBase64(f.blob);
        const b = await this.req('POST', `${this.base}/git/blobs`, { content, encoding: 'base64' });
        tree.push({ path: f.path, mode: '100644', type: 'blob', sha: b.sha });
      }
      onProgress?.(++done, files.length);
    });
    for (const p of deletes) tree.push({ path: p, mode: '100644', type: 'blob', sha: null });
    const nt = await this.req('POST', `${this.base}/git/trees`, { base_tree: pc.tree.sha, tree });
    const nc = await this.req('POST', `${this.base}/git/commits`, { message, tree: nt.sha, parents: [parent] });
    await this.req('PATCH', `${this.base}/git/refs/heads/${enc(this.branch)}`, { sha: nc.sha, force: false });
    return nc.sha;
  }

  commitUrl(sha) { return `https://github.com/${this.owner}/${this.repo}/commit/${sha}`; }
  actionsUrl() { return `https://github.com/${this.owner}/${this.repo}/actions`; }
}

function explain(res, msg) {
  const s = res.status;
  if (s === 401) return 'O GitHub recusou o token (inválido ou expirado). Crie um novo e cole nas Configurações.';
  if (s === 403 && res.headers.get('x-ratelimit-remaining') === '0') return 'Limite de uso da API do GitHub atingido. Tente de novo em alguns minutos.';
  if (s === 403) return 'O token não tem permissão para isso. Ele precisa de acesso a este repositório com “Contents: Read and write”.';
  if (s === 404) return 'Repositório, branch ou arquivo não encontrado. Confira o nome do repositório e se o token tem acesso a ele.';
  if (s === 409) return 'O repositório está vazio ou em conflito.';
  if (s === 422 && /fast.?forward/i.test(msg)) return 'O GitHub recebeu outra alteração no meio do envio. Tente publicar de novo.';
  return `Erro do GitHub (${s})${msg ? ': ' + msg : ''}`;
}

function b64ToText(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}

export function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

// O mesmo "sha" que o Git dá a um arquivo de texto: serve para saber se ele mudou.
export async function gitBlobSha(text) {
  const body = new TextEncoder().encode(text);
  const head = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(head.length + body.length);
  all.set(head);
  all.set(body, head.length);
  const h = await crypto.subtle.digest('SHA-1', all);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
