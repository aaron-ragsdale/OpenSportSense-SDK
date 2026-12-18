import { IndexedDBStorage } from './indexeddb.js';
import { BACKUP_FORMAT, SCHEMA_VERSION, validateRecord, validateBackup, identifier } from './schema.js';

function newId() {
  if (!globalThis.crypto?.getRandomValues) throw new Error('Secure random generator unavailable');
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n=>n.toString(16).padStart(2,'0')).join('');
}
export function createWorkspace({ dbName, storage } = {}) {
  const adapter = storage ?? new IndexedDBStorage({ name: dbName });
  async function save(type, input, createOnly = false) {
    const now = new Date().toISOString();
    const record = validateRecord({schemaVersion:SCHEMA_VERSION,type,id:input.id ?? newId(),
      appId:type==='profile'?null:input.appId, profileId:type==='profile'?null:input.profileId??null,
      createdAt:now,updatedAt:now,data:input.data});
    return adapter.write(record,{createOnly});
  }
  async function list({type, appId, profileId}={}) {
    const rows = await adapter.list(type);
    return rows.filter(r => (appId===undefined || r.appId===appId) &&
      (profileId===undefined || r.profileId===profileId)).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  }
  async function exportBackup() {
    const records=await adapter.list();
    const text=JSON.stringify({format:BACKUP_FORMAT,schemaVersion:SCHEMA_VERSION,exportedAt:new Date().toISOString(),records});
    validateBackup(text); // don't produce backups that cannot be restored
    return text;
  }
  return Object.freeze({
    saveSession: input => save('session',input,true),
    saveProfile: input => save('profile',input),
    saveProject: input => save('project',input),
    saveSettings: input => save('settings',input),
    list,
    getSessions: filters => list({...filters,type:'session'}),
    get: (type,id) => adapter.get(type,identifier(id,'record ID')),
    remove: (type,id) => adapter.remove(type,identifier(id,'record ID')),
    exportBackup,
    importBackup: async text => adapter.merge(validateBackup(text)),
    close: () => adapter.close(),
    requestPersistence: async () => globalThis.navigator?.storage?.persist ? navigator.storage.persist() : false,
    estimateStorage: async () => globalThis.navigator?.storage?.estimate ? navigator.storage.estimate() : null
  });
}
