import { equivalent } from './schema.js';
const STORE = 'records';
function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function complete(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('Database transaction aborted'));
    tx.onerror = () => {}; // onabort provides final transaction result
  });
}
export class IndexedDBStorage {
  constructor({ name = 'opensportsense-workspace', factory = globalThis.indexedDB } = {}) {
    if (!factory) throw new Error('IndexedDB unavailable in this environment');
    this.name = name; this.factory = factory; this.opening = null;
  }
  async open() {
    if (!this.opening) {
      this.opening = new Promise((resolve,reject) => {
        const req = this.factory.open(this.name, 1);
        let blocked = false;
        req.onupgradeneeded = () => {
          const store = req.result.createObjectStore(STORE,{ keyPath: ['type','id'] });
          store.createIndex('type','type');
        };
        req.onblocked = () => { blocked = true; reject(new Error('Close other workspace tabs and retry')); };
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          if (blocked) { db.close(); return; }
          db.onversionchange = () => { db.close(); this.opening = null; };
          resolve(db);
        };
      }).catch(error => { this.opening = null; throw error; });
    }
    return this.opening;
  }
  async run(mode, fn) {
    const db = await this.open();
    const tx = db.transaction(STORE, mode);
    const done = complete(tx);
    try {
      const value = await fn(tx.objectStore(STORE));
      await done;
      return value;
    } catch(error) {
      try { tx.abort(); } catch {}
      await done.catch(() => {});
      throw error;
    }
  }
  get(type,id) { return this.run('readonly', s => request(s.get([type,id]))); }
  list(type) { return this.run('readonly', s => request(type ? s.index('type').getAll(type) : s.getAll())); }
  write(record,{ createOnly=false }={}) {
    return this.run('readwrite', async s => {
      const old = await request(s.get([record.type,record.id]));
      if (old && createOnly) throw new Error('Record already exists');
      if (old && (old.appId !== record.appId || old.profileId !== record.profileId)) throw new Error('Record ownership cannot change');
      const next = old ? {...record,createdAt:old.createdAt,updatedAt:record.updatedAt < old.createdAt ? old.createdAt : record.updatedAt} : record;
      await request(s.put(next));
      return next;
    });
  }
  remove(type,id) { return this.run('readwrite', s => request(s.delete([type,id]))); }
  merge(records) {
    return this.run('readwrite', async s => {
      const result = { imported:0, duplicates:0, conflicts:[] };
      for (const record of records) {
        const old = await request(s.get([record.type,record.id]));
        if (!old) { await request(s.add(record)); result.imported++; }
        else if (equivalent(old,record)) result.duplicates++;
        else result.conflicts.push({type:record.type,id:record.id});
      }
      return result;
    });
  }
  async close() { if(this.opening) { const db=await this.opening; db.close(); this.opening=null; } }
}
