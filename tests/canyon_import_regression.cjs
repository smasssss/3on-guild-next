/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-27: the 협곡대전 list runner checks first, links people by member ID, adds one date, keeps the other dates and a
// backup, refuses an unknown person or a different list on a saved date, and a second run changes nothing.
const assert=require('node:assert/strict');
const f=require('./vip-fixture.cjs')(),{importCanyon}=require('../scripts/canyon-import.cjs');
f.addSnapshot('old');f.addSnapshot('new');for(const [id,n]of [['p1','테스트하나³ᴼᴺ'],['p2','테스트둘']]){f.seedMember(id,n);f.observe('old',id,n);f.observe('new',id,n);}f.confirm('new');
const old={version:1,weeks:[{date:'2026-12-01',source:'예전',members:[{id:'guild:옛사람',nickname:'옛사람',power:5,rank:1}]}]};
f.sql.prepare("INSERT OR REPLACE INTO documents(kind,revision,payload,updated_at,actor,last_mutation) VALUES('power',4,?,'x','a','m4')").run(JSON.stringify(old));
const doc=()=>{const r=f.sql.prepare("SELECT revision,payload FROM documents WHERE kind='power'").get();return {revision:r.revision,data:JSON.parse(r.payload)};};
const quiet={now:Date.parse('2026-10-28T04:00:00Z'),log(){}},input={date:'2026-12-26',source:'시험',rows:[{name:'테스트둘',power:10},{name:'테스트하나',power:20}]};
(async()=>{
 assert.equal((await importCanyon(f.db,{inspect:true},quiet)).status,'checked');
 assert.equal((await importCanyon(f.db,input,quiet)).status,'checked');assert.equal(doc().revision,4,'check writes nothing');
 await assert.rejects(importCanyon(f.db,{...input,apply:true,rows:[{name:'모르는사람',power:1}]},quiet),/찾지 못했습니다/);
 await assert.rejects(importCanyon(f.db,{...input,apply:true,rows:[...input.rows,{name:'중복',memberId:'p1',power:1}]},quiet),/두 번/);
 assert.equal((await importCanyon(f.db,{...input,apply:true},quiet)).status,'saved');
 const d=doc();assert.equal(d.revision,5);assert.deepEqual(d.data.weeks[1],old.weeks[0],'other dates kept');
 assert.deepEqual(d.data.weeks[0].members.map(m=>[m.id,m.power,m.rank]),[['guild:@p1',20,1],['guild:@p2',10,2]]);
 assert.deepEqual(JSON.parse(f.sql.prepare("SELECT payload FROM backups WHERE kind='power' AND revision=4").get().payload),old);
 assert.equal((await importCanyon(f.db,{...input,apply:true},quiet)).status,'unchanged');
 await assert.rejects(importCanyon(f.db,{...input,apply:true,rows:[{name:'테스트둘',power:11}]},quiet),/이미 있습니다/);assert.equal(doc().revision,5);
 console.log('PASS: canyon list import checks first, links by member ID, adds one date and keeps everything else');
})().catch(e=>{console.error(e);process.exitCode=1;});
