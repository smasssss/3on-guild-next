/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-26: the carriage restore runner shows each recent save, writes nothing in check mode, refuses when someone
// saved in between, and restores one backup after backing up the current record.
const assert=require('node:assert/strict');
const f=require('./vip-fixture.cjs')(),{carriageRestore}=require('../scripts/carriage-restore.cjs');
const quiet={now:Date.parse('2026-12-26T03:00:00Z'),log(){},actor:'test-restore'};
const base={pointer:0,records:[{id:'r1',date:'2026-12-20',weekKey:'2026-12-14',type:'base',leader:'테스트A',vip:''}],vipCarry:{}};
const broken={...base,pointer:1,records:[]};
const doc=()=>f.sql.prepare("SELECT revision,payload FROM documents WHERE kind='carriage'").get();
const put=(rev,data,at)=>{f.sql.prepare("INSERT OR REPLACE INTO documents(kind,revision,payload,updated_at,actor,last_mutation) VALUES('carriage',?,?,?,?,?)").run(rev,JSON.stringify(data),at,'someone','m'+rev);};
f.sql.prepare("DELETE FROM backups WHERE kind='carriage'").run();
put(10,base,'2026-12-26T00:00:00Z');
f.sql.prepare("INSERT INTO backups(mutation,kind,revision,payload,saved_at,actor) VALUES('b10','carriage',10,?,'2026-12-26T01:30:00Z','someone')").run(JSON.stringify(base));
put(11,broken,'2026-12-26T01:30:00Z');
(async()=>{
 const lines=[];await carriageRestore(f.db,{hours:24},{...quiet,log:l=>lines.push(l)});
 assert.ok(lines.some(l=>l.includes('기록 삭제: 2026-12-20')),'shows the deleted record');assert.ok(lines.some(l=>l.includes('순번 0 → 1')));
 assert.equal((await carriageRestore(f.db,{restore:{backupRevision:10,expectedCurrentRevision:11}},quiet)).status,'checked');assert.equal(doc().revision,11,'check writes nothing');
 await assert.rejects(carriageRestore(f.db,{apply:true,restore:{backupRevision:10,expectedCurrentRevision:12}},quiet),/다시 저장/);
 await assert.rejects(carriageRestore(f.db,{apply:true,restore:{backupRevision:3,expectedCurrentRevision:11}},quiet),/찾지 못했/);
 assert.equal((await carriageRestore(f.db,{apply:true,restore:{backupRevision:10,expectedCurrentRevision:11}},quiet)).status,'restored');
 assert.equal(doc().revision,12);assert.deepEqual(JSON.parse(doc().payload).records.map(r=>r.id),['r1']);
 assert.deepEqual(JSON.parse(f.sql.prepare("SELECT payload FROM backups WHERE kind='carriage' AND revision=11").get().payload),broken,'state before the restore is backed up');
 assert.equal((await carriageRestore(f.db,{apply:true,restore:{backupRevision:10,expectedCurrentRevision:12}},quiet)).status,'unchanged','running again changes nothing');
 console.log('PASS: carriage restore shows recent saves, checks first, guards the revision and keeps a backup');
})().catch(e=>{console.error(e);process.exitCode=1;});
