import { keyOf, equivalent } from './schema.js';
// Explicit ephemeral adapter for unit tests and simulation only.
export class MemoryStorage {
  #rows = new Map();
  async get(type,id) { return structuredClone(this.#rows.get(keyOf({type,id}))); }
  async list(type) { return structuredClone([...this.#rows.values()].filter(r => !type || r.type===type)); }
  async write(record,{createOnly=false}={}) {
    const key=keyOf(record), old=this.#rows.get(key);
    if(old && createOnly) throw new Error('Record already exists');
    if(old && (old.appId!==record.appId || old.profileId!==record.profileId)) throw new Error('Record ownership cannot change');
    const next=old?{...record,createdAt:old.createdAt,updatedAt:record.updatedAt < old.createdAt ? old.createdAt : record.updatedAt}:record;
    this.#rows.set(key,structuredClone(next)); return structuredClone(next);
  }
  async remove(type,id) { this.#rows.delete(keyOf({type,id})); }
  async merge(records) {
    const result={imported:0,duplicates:0,conflicts:[]};
    for(const record of records) {
      const key=keyOf(record), old=this.#rows.get(key);
      if(!old) {this.#rows.set(key,structuredClone(record)); result.imported++;}
      else if(equivalent(old,record)) result.duplicates++;
      else result.conflicts.push({type:record.type,id:record.id});
    }
    return result;
  }
  async close() {}
}
