// Lê e escreve o arquivo js/projects.js do site.
// O arquivo é JavaScript ("const PROJECTS = [ ... ];"), não JSON: as chaves não têm aspas e pode
// haver comentários. Por isso há um leitor próprio, que entende só valores literais (nada é executado).

export function parseProjectsFile(text) {
  const m = /const\s+PROJECTS\s*=\s*/.exec(text);
  if (!m) throw new Error('Não encontrei "const PROJECTS = [" no arquivo de projetos do site.');
  const r = new Reader(text, m.index + m[0].length);
  const projects = r.value();
  if (!Array.isArray(projects)) r.fail('PROJECTS precisa ser uma lista [ ... ]');
  const tail = text.slice(r.i).replace(/^[ \t]*;?/, '');
  return { header: text.slice(0, m.index), projects, tail };
}

// O comentário do topo do arquivo (instruções) é mantido como está.
export function writeProjectsFile({ header, tail }, projects) {
  return `${header}const PROJECTS = ${literal(projects)};${tail && tail.trim() ? tail : '\n'}`;
}

class Reader {
  constructor(s, i) { this.s = s; this.i = i; }

  fail(msg) {
    const line = this.s.slice(0, this.i).split('\n').length;
    throw new Error(`Erro ao ler o arquivo de projetos (linha ${line}): ${msg}`);
  }

  ws() {
    const s = this.s;
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '﻿' || c === ' ') this.i++;
      else if (c === '/' && s[this.i + 1] === '/') { const n = s.indexOf('\n', this.i); this.i = n < 0 ? s.length : n + 1; }
      else if (c === '/' && s[this.i + 1] === '*') { const n = s.indexOf('*/', this.i + 2); if (n < 0) this.fail('comentário sem fim'); this.i = n + 2; }
      else break;
    }
  }

  value() {
    this.ws();
    const c = this.s[this.i];
    if (c === '[') return this.array();
    if (c === '{') return this.object();
    if (c === '"' || c === "'" || c === '`') return this.string();
    if (c === '-' || c === '+' || c === '.' || (c >= '0' && c <= '9')) return this.number();
    const id = this.ident();
    if (id === 'true') return true;
    if (id === 'false') return false;
    if (id === 'null') return null;
    if (id === 'undefined') return undefined;
    this.fail(id ? `valor inesperado "${id}"` : `caractere inesperado "${c ?? 'fim do arquivo'}"`);
  }

  array() {
    this.i++;
    const out = [];
    for (;;) {
      this.ws();
      if (this.s[this.i] === ']') { this.i++; return out; }
      out.push(this.value());
      this.ws();
      const c = this.s[this.i++];
      if (c === ']') return out;
      if (c !== ',') { this.i--; this.fail('esperava "," ou "]"'); }
    }
  }

  object() {
    this.i++;
    const out = {};
    for (;;) {
      this.ws();
      const c = this.s[this.i];
      if (c === '}') { this.i++; return out; }
      const key = c === '"' || c === "'" ? this.string() : this.ident();
      if (!key) this.fail('esperava o nome de um campo');
      this.ws();
      if (this.s[this.i] !== ':') this.fail('esperava ":"');
      this.i++;
      const v = this.value();
      if (v !== undefined) out[key] = v;
      this.ws();
      const d = this.s[this.i++];
      if (d === '}') return out;
      if (d !== ',') { this.i--; this.fail('esperava "," ou "}"'); }
    }
  }

  ident() {
    const m = /^[A-Za-z_$][\w$]*/.exec(this.s.slice(this.i, this.i + 100));
    if (!m) return '';
    this.i += m[0].length;
    return m[0];
  }

  number() {
    const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(this.s.slice(this.i, this.i + 40));
    if (!m) this.fail('número inválido');
    this.i += m[0].length;
    return Number(m[0]);
  }

  string() {
    const s = this.s, q = s[this.i++];
    let out = '';
    for (;;) {
      if (this.i >= s.length) this.fail('texto sem as aspas de fechamento');
      const c = s[this.i++];
      if (c === q) return out;
      if (q === '`' && c === '$' && s[this.i] === '{') this.fail('textos com ${...} não são suportados');
      if (c === '\n' && q !== '`') this.fail('quebra de linha dentro de um texto');
      if (c !== '\\') { out += c; continue; }
      const e = s[this.i++];
      if (e === 'n') out += '\n';
      else if (e === 't') out += '\t';
      else if (e === 'r') out += '\r';
      else if (e === 'b') out += '\b';
      else if (e === 'f') out += '\f';
      else if (e === 'v') out += '\v';
      else if (e === '0' && !/[0-9]/.test(s[this.i])) out += '\0';
      else if (e === 'x') { out += String.fromCharCode(parseInt(s.substr(this.i, 2), 16)); this.i += 2; }
      else if (e === 'u') {
        if (s[this.i] === '{') {
          const end = s.indexOf('}', this.i);
          out += String.fromCodePoint(parseInt(s.slice(this.i + 1, end), 16));
          this.i = end + 1;
        } else {
          out += String.fromCharCode(parseInt(s.substr(this.i, 4), 16));
          this.i += 4;
        }
      }
      else if (e === '\r') { if (s[this.i] === '\n') this.i++; } // continuação de linha
      else if (e === '\n') { /* continuação de linha */ }
      else out += e;
    }
  }
}

// Escreve no mesmo estilo do arquivo original: chaves sem aspas, 2 espaços,
// itens curtos numa linha só ({ src: "..." }). Cada projeto fica sempre em várias linhas.
const IDENT = /^[A-Za-z_$][\w$]*$/;
const key = k => (IDENT.test(k) ? k : JSON.stringify(k));
const flat = v => v && typeof v === 'object' && !Array.isArray(v) &&
  Object.values(v).every(x => x === null || typeof x !== 'object');

export function literal(v, ind = '', depth = 0) {
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    const inner = ind + '  ';
    return `[\n${v.map(x => inner + literal(x, inner, depth + 1)).join(',\n')}\n${ind}]`;
  }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v).filter(k => v[k] !== undefined);
    if (!keys.length) return '{}';
    if (depth >= 2 && keys.every(k => v[k] === null || typeof v[k] !== 'object' || flat(v[k]))) {
      const one = `{ ${keys.map(k => `${key(k)}: ${literal(v[k], ind, depth + 1)}`).join(', ')} }`;
      if (ind.length + one.length <= 100) return one;
    }
    const inner = ind + '  ';
    return `{\n${keys.map(k => `${inner}${key(k)}: ${literal(v[k], inner, depth + 1)}`).join(',\n')}\n${ind}}`;
  }
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number' || typeof v === 'boolean' || v === null) return String(v);
  return 'null';
}
