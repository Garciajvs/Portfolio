// Repositório de mentira, para testar o app sem mexer no GitHub de verdade.
// Só é usado quando o endereço tem "?demo". Lê os projetos de uma cópia local do site
// e guarda os "commits": o texto dos arquivos no localStorage e as imagens no banco da demonstração.
import { gitBlobSha } from './repo.js';
import { blobs } from './db.js';
import { filesOf } from './model.js';
import { parseProjectsFile } from './format.js';
import { sleep } from './util.js';

const KEY = 'send-to-portfolio-demo-repo';
const BLOB = 'demo-file:';

export async function createMockRepo(siteUrl, { projectsPath, hiddenPath }) {
  const files = new Map();
  const res = await fetch(`${siteUrl}/${projectsPath}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Demonstração: não encontrei ${siteUrl}/${projectsPath}`);
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  files.set(projectsPath, { text: saved?.projects ?? await res.text() });
  if (saved?.hidden) files.set(hiddenPath, { text: saved.hidden });
  let head = saved?.head || 'demo0000';
  const delay = () => sleep(120 + Math.random() * 180);
  const textOf = p => files.get(p)?.text;

  return {
    demo: true,
    async info() { await delay(); return { full_name: 'demo/Portfolio', permissions: { push: true } }; },
    async head() { await delay(); return head; },
    async tree() {
      await delay();
      const map = new Map([...files.keys()].map(p => [p, 'x']));
      try { filesOf(parseProjectsFile(textOf(projectsPath)).projects).forEach(p => map.has(p) || map.set(p, 'x')); } catch { /* ignore */ }
      try { filesOf(JSON.parse(textOf(hiddenPath) || '{}').projects || []).forEach(p => map.has(p) || map.set(p, 'x')); } catch { /* ignore */ }
      return map;
    },
    async readText(path) {
      await delay();
      const t = textOf(path);
      return t == null ? null : { sha: await gitBlobSha(t), text: t };
    },
    async readBlob(path) {
      const f = files.get(path);
      if (f?.blob) return f.blob;
      const kept = await blobs.get(BLOB + path).catch(() => null);
      if (kept) return kept;
      const r = await fetch(`${siteUrl}/${path}`);
      if (!r.ok) throw new Error('Arquivo não encontrado: ' + path);
      return r.blob();
    },
    async commit({ parent, files: add, deletes = [], message, onProgress }) {
      if (parent !== head) throw Object.assign(new Error('O GitHub recebeu outra alteração no meio do envio.'), { status: 422 });
      let i = 0;
      for (const f of add) {
        await delay();
        files.set(f.path, f.text != null ? { text: f.text } : { blob: f.blob });
        if (f.blob) await blobs.set(BLOB + f.path, f.blob);
        onProgress?.(++i, add.length);
      }
      for (const p of deletes) { files.delete(p); await blobs.del(BLOB + p).catch(() => {}); }
      head = 'demo' + String(Number(head.slice(4)) + 1).padStart(4, '0');
      const log = { head, message, files: add.map(f => ({ path: f.path, bytes: f.text != null ? f.text.length : f.blob.size })), deletes };
      (window.__demoCommits ||= []).push(log);
      console.info('[demo] commit', log);
      localStorage.setItem(KEY, JSON.stringify({ head, projects: textOf(projectsPath), hidden: textOf(hiddenPath) }));
      return head;
    },
    file(path) { return files.get(path); },
    commitUrl: () => '#',
    actionsUrl: () => '#'
  };
}

export function resetMockRepo() { localStorage.removeItem(KEY); }
