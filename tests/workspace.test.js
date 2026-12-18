import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspace, MemoryStorage, validateBackup } from '../src/index.js';
const newWorkspace=()=>createWorkspace({storage:new MemoryStorage()});
test('save profiles, sessions, projects and settings; restore into a fresh workspace',async()=>{
  const a=newWorkspace(), b=newWorkspace();
  await a.saveProfile({id:'athlete-1',data:{label:'Athlete 1'}});
  await a.saveSession({id:'round-1',appId:'reaction-time-cv',profileId:'athlete-1',data:{metrics:{meanMs:420},events:[{ms:410}]}});
  await a.saveProject({id:'project-1',appId:'gameball-studio',data:{blocks:[]}});
  await a.saveSettings({id:'reaction-settings',appId:'reaction-time-cv',data:{duration:30}});
  const backup=await a.exportBackup();
  assert.equal(validateBackup(backup).length,4);
  assert.deepEqual(await b.importBackup(backup),{imported:4,duplicates:0,conflicts:[]});
  assert.deepEqual(await b.list(),await a.list());
  assert.equal((await b.getSessions({appId:'reaction-time-cv',profileId:'athlete-1'}))[0].data.metrics.meanMs,420);
  assert.deepEqual(await b.importBackup(backup),{imported:0,duplicates:4,conflicts:[]});
});
test('merge preserves conflicting local records',async()=>{
  const a=newWorkspace(), b=newWorkspace();
  await a.saveSettings({id:'prefs',appId:'game',data:{volume:0}});
  await b.saveSettings({id:'prefs',appId:'game',data:{volume:1}});
  const result=await b.importBackup(await a.exportBackup());
  assert.deepEqual(result.conflicts,[{type:'settings',id:'prefs'}]);
  assert.equal((await b.get('settings','prefs')).data.volume,1);
});
test('invalid backups are rejected before any writes',async()=>{
  const a=newWorkspace(), b=newWorkspace();
  await a.saveSession({id:'session-1',appId:'game',data:{score:1}});
  const backup=JSON.parse(await a.exportBackup());
  backup.records.push({...backup.records[0],id:'broken',data:[]});
  await assert.rejects(b.importBackup(JSON.stringify(backup)));
  assert.equal((await b.list()).length,0);
  backup.records=[backup.records[0],backup.records[0]];
  await assert.rejects(b.importBackup(JSON.stringify(backup)),/duplicate/);
});
test('reject non-JSON and non-finite data, prevent duplicate session writes',async()=>{
  const a=newWorkspace();
  await assert.rejects(a.saveSession({appId:'game',data:{score:NaN}}));
  await assert.rejects(a.saveSession({appId:'game',data:{video:new Blob(['video'])}}));
  await assert.rejects(a.saveSession({appId:'game',data:JSON.parse('{"__proto__":{"x":1}}')}));
  await a.saveSession({id:'round-1',appId:'game',data:{score:1}});
  await assert.rejects(a.saveSession({id:'round-1',appId:'game',data:{score:2}}));
  assert.equal((await a.get('session','round-1')).data.score,1);
});
test('updates preserve createdAt and cannot reassign app or profile', async()=>{
  const a=newWorkspace();
  const first=await a.saveProject({id:'p1',appId:'studio',data:{name:'1'}});
  const second=await a.saveProject({id:'p1',appId:'studio',data:{name:'2'}});
  assert.equal(first.createdAt,second.createdAt);
  await assert.rejects(a.saveProject({id:'p1',appId:'other',data:{name:'3'}}));
  await a.remove('project','p1');
  assert.equal(await a.get('project','p1'),undefined);
});
