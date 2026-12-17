// Armazenamento no próprio aparelho (IndexedDB): configurações, o trabalho ainda não publicado
// e as imagens novas (originais, prévias e thumbnails recortadas).
let dbp = null;

export function openDb(name) {
  dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv');
      r.result.createObjectStore('blobs');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

export function deleteDb(name) {
  return new Promise(res => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => res(); });
}

function run(store, mode, fn) {
  return dbp.then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Não foi possível salvar neste aparelho (sem espaço?).'));
  }));
}

const api = store => ({
  get: k => run(store, 'readonly', s => s.get(k)),
  set: (k, v) => run(store, 'readwrite', s => s.put(v, k)),
  del: k => run(store, 'readwrite', s => s.delete(k)),
  keys: () => run(store, 'readonly', s => s.getAllKeys())
});

export const kv = api('kv');
export const blobs = api('blobs');
