export const SCHEMA_VERSION = 1;
export const BACKUP_FORMAT = 'opensportsense-workspace';
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
const MAX_RECORD_BYTES = 2 * 1024 * 1024;
const TYPES = new Set(['session', 'profile', 'project', 'settings']);
const encoder = new TextEncoder();
function fail(message) { throw new TypeError(message); }
export function identifier(value, name) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(value)) fail('Invalid ' + name);
  return value;
}
function date(value, name) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
    !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) fail('Invalid ' + name);
  return value;
}
function plain(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
export function jsonCopy(value, depth = 0, seen = new Set()) {
  if (depth > 40) fail('JSON nesting limit exceeded');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (!Array.isArray(value) && !plain(value)) fail('Data must contain only finite JSON values');
  if (seen.has(value)) fail('Circular data is not supported');
  seen.add(value);
  let result;
  if (Array.isArray(value)) {
    result = Array.from(value, item => jsonCopy(item, depth + 1, seen));
  } else {
    result = {};
    for (const [key, item] of Object.entries(value)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) fail('Unsafe JSON key');
      result[key] = jsonCopy(item, depth + 1, seen);
    }
  }
  seen.delete(value);
  return result;
}
export function validateRecord(input) {
  if (!plain(input) || !TYPES.has(input.type) || input.schemaVersion !== SCHEMA_VERSION) fail('Unsupported record type or schema');
  const id = identifier(input.id, 'record ID');
  const appId = input.type === 'profile' ? null : identifier(input.appId, 'app ID');
  if (input.type === 'profile' && input.appId !== null) fail('Profiles are workspace-wide');
  const profileId = input.profileId === null ? null : identifier(input.profileId, 'profile ID');
  if (input.type === 'profile' && profileId !== null) fail('Profiles cannot reference another profile');
  if (!plain(input.data)) fail('Record data must be an object');
  const record = {schemaVersion: SCHEMA_VERSION, type: input.type, id, appId, profileId,
    createdAt: date(input.createdAt, 'createdAt'), updatedAt: date(input.updatedAt, 'updatedAt'),
    data: jsonCopy(input.data)};
  if (record.createdAt > record.updatedAt) fail('updatedAt is before createdAt');
  if (encoder.encode(JSON.stringify(record)).length > MAX_RECORD_BYTES) fail('Record exceeds 2 MiB; split recordings or export separately');
  return record;
}
export function keyOf(r) { return JSON.stringify([r.type, r.id]); }
export function equivalent(a,b) {
  const stable = x => Array.isArray(x) ? x.map(stable) : plain(x) ?
    Object.fromEntries(Object.keys(x).sort().map(k => [k, stable(x[k])])) : x;
  return JSON.stringify(stable(a)) === JSON.stringify(stable(b));
}
export function validateBackup(text) {
  if (typeof text !== 'string') fail('Backup must be JSON text');
  if (text.length > MAX_BACKUP_BYTES || encoder.encode(text).length > MAX_BACKUP_BYTES) fail('Backup exceeds 25 MiB');
  const backup = JSON.parse(text);
  if (!plain(backup) || backup.format !== BACKUP_FORMAT || backup.schemaVersion !== SCHEMA_VERSION ||
    !Array.isArray(backup.records)) fail('Unsupported backup format or version');
  date(backup.exportedAt, 'exportedAt');
  const keys = new Set();
  const records = backup.records.map(r => {
    const record = validateRecord(r);
    if (keys.has(keyOf(record))) fail('Backup contains duplicate record IDs');
    keys.add(keyOf(record));
    return record;
  });
  return records;
}
