/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-27: adding permanent VIP exclusions only adds, keeps a backup and everything else, and refuses unknown names.
const assert=require('node:assert/strict');
const f=require('./vip-fixture.cjs')(),{excludeVip}=require('../scripts/vip-exclude.cjs');
f.addSnapshot('new');for(const [id,n]of [['a','부캐하나'],['b','부캐둘'],['c','본캐']]){f.seedMember(id,n);f.observe('new',id,n);}f.confirm('new');
const old={pointer:0,records:[],vipExcludedMembers:{a:1,z:1}};
f.sql.prepare("INSERT OR REPLACE INTO documents(kind,revision,payload,updated_at,actor,last_mutation) VALUES('carriage',7,?,'x','a','m7')").run(JSON.stringify(old));
const doc=()=>{const r=f.sql.prepare("SELECT revision,payload FROM documents WHERE kind='carriage'").get();return {revision:r.revision,data:JSON.parse(r.payload)};},opt={log(){}};
(async()=>{
 assert.equal((await excludeVip(f.db,{names:['부캐둘']},opt)).status,'checked');assert.equal(doc().revision,7);
 await assert.rejects(excludeVip(f.db,{names:['없는사람'],apply:true},opt),/찾지 못했습니다/);
 assert.equal((await excludeVip(f.db,{names:['부캐하나','부캐둘'],apply:true},opt)).status,'saved');
 assert.deepEqual(doc().data.vipExcludedMembers,{a:1,z:1,b:1});assert.equal(doc().revision,8);assert.deepEqual({...doc().data,vipExcludedMembers:0},{...f.load('lib/validate.ts').validate('carriage',old),vipExcludedMembers:0});
 assert.deepEqual(JSON.parse(f.sql.prepare("SELECT payload FROM backups WHERE kind='carriage' AND revision=7").get().payload),old);
 assert.equal((await excludeVip(f.db,{names:['부캐둘'],apply:true},opt)).status,'unchanged');
 console.log('PASS: permanent VIP exclusions are only added, with a backup');
})().catch(e=>{console.error(e);process.exitCode=1;});
