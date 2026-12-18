# Data contract v1

Each workspace record is a JSON object:

| Field | Meaning |
| --- | --- |
| schemaVersion | 1 |
| type | session, profile, project or settings |
| id | globally unique within its type; SDK generates a random ID if omitted |
| appId | stable app identifier; null for workspace-wide profiles |
| profileId | optional local profile ID, or null |
| createdAt, updatedAt | ISO UTC timestamps, millisecond precision |
| data | app-specific JSON object; finite numbers, arrays, strings, booleans, null, nested objects |

Define units in metric names or within the payload (e.g. meanReactionMs, speedMps). Use elapsed time relative to session start for event timing; device timestamps should include a clock source and units. Record software/model version and trial settings whenever results depend on them. The SDK validates the envelope and JSON compatibility, not sport-specific measurement correctness.

## Backup

The versioned `*.oss.json` file is JSON text:

```json
{
  "format": "opensportsense-workspace",
  "schemaVersion": 1,
  "exportedAt": "2026-01-01T12:00:00.000Z",
  "records": []
}
```

Exports include all SDK records in the selected database, not other arbitrary browser data. Import validates every record before mutating storage, rejects unsupported versions and duplicate IDs inside a file, and uses one IndexedDB transaction. Identical existing records are counted as duplicates. Different records with the same type and ID are conflicts; local data wins and the caller can show the list. Export a backup before clearing or moving a workspace.

## API

`createWorkspace({ dbName?, storage? })` creates a workspace. Default browser database: opensportsense-workspace. A custom name isolates a separate workspace on the same origin.

- `saveSession({ id?, appId, profileId?, data })`: create-only, returns persisted record.
- `saveProfile({ id?, data })`: save/update a profile; no cloud identity.
- `saveProject({ id?, appId, profileId?, data })`: save/update a project.
- `saveSettings({ id?, appId, profileId?, data })`: save/update settings. Use a stable ID for later updates.
- `list({ type?, appId?, profileId? })`, `getSessions({ appId?, profileId? })`: newest created first.
- `get(type,id)`, `remove(type,id)`: read/delete one record. Removal is explicit and not cascaded.
- `exportBackup()`: returns JSON text, including all records in workspace.
- `importBackup(text)`: returns { imported, duplicates, conflicts }.
- `requestPersistence()`, `estimateStorage()`: browser-level persistence request and origin-level usage estimate, not a guarantee of durable storage.
- `close()`: close adapter connection.

Each operation returns a promise. Catch failures, e.g. permission/quota/transaction failures. The caller controls auto-save timing and the backup UI.

## Adapter interface

An adapter implements asynchronous get(type,id), list(type?), write(record,{createOnly}), remove(type,id), merge(records), close(). Writes preserve original creation time and reject changes to app/profile association. Merge must be atomic and local-wins for conflicting IDs. The memory adapter is deliberately ephemeral; the real default uses IndexedDB. A future hub adapter may call a local authenticated API; it must follow the same semantics and must not transmit data without intentional configuration.

Use pinned SDK versions per app. The database and backup schemas are versioned independently of the package version. Future schema upgrades will require migration logic.
