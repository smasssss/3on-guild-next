/* eslint-disable @typescript-eslint/no-require-imports -- Existing SQLite fixture harness. */
// 2026-12-27: a complete list from the user is checked first, stored as one more observation, confirms only the listed leavers,
// keeps every earlier row, is not overwritten by the older hourly source, and a second run changes nothing.
const assert=require('node:assert/strict'),fs=require('node:fs');
const f=require('./vip-fixture.cjs')(),auto=f.load('lib/growth-automation.ts'),{importRoster}=require('../scripts/user-roster-import.cjs');
const base=JSON.parse(fs.readFileSync('tests/fixtures/lastasylum-50373046.json','utf8'));
(async()=>{
 let t=Date.parse('2026-11-06T00:00:00Z');const send=p=>{t+=3_600_000;return auto.fixture(f.db,JSON.stringify(p),t);};
 const frozen={...structuredClone(base),asOf:Math.floor(t/1000)+3000};
 for(let i=0;i<3;i++){const p={...structuredClone(base),asOf:Math.floor(t/1000)+3000};assert.equal((await send(p)).status,'accepted');frozen.asOf=p.asOf;}
 // The source is stuck: same time, one more person. The site refuses it, but its raw text names the newcomer.
 const newcomer={...base.roster[0],id:'999000111',name:'새로온사람',power:5000000,joined:-1};
 assert.equal((await send({...structuredClone(frozen),members:frozen.members+1,roster:[...structuredClone(frozen.roster),newcomer]})).status,'invalid');
 const ext=new Map(f.sql.prepare('SELECT game_id,member_id FROM growth_external_ids').all().map(r=>[r.game_id,r.member_id]));
 const [gone,renamed,...rest]=base.roster,rows=[{name:'바뀐이름',rename:'바뀐이름',memberId:ext.get(renamed.id),rank:renamed.rank??1,power:renamed.power+1000},...rest.map(r=>({name:r.name,gameId:r.id,rank:r.rank??1,power:r.power+1000})),{name:'새로온사람',new:true,rank:1,power:5000000}];
 const now=t+7_200_000,opt={now,log(){}},input={source:'시험',asOf:new Date(now-3_600_000).toISOString(),guildPower:rows.reduce((s,r)=>s+r.power,0),leavers:[{name:gone.name,memberId:ext.get(gone.id)}],rows};
 const count=q=>f.sql.prepare(q).get().n,before=f.sql.prepare('SELECT * FROM growth_hourly_observations ORDER BY rowid').all();
 assert.equal((await importRoster(f.db,input,opt)).status,'checked');assert.equal(count('SELECT COUNT(*) n FROM growth_hourly_observations'),before.length,'check writes nothing');
 await assert.rejects(importRoster(f.db,{...input,apply:true,leavers:[]},opt),/탈퇴 목록과 다릅니다/);
 await assert.rejects(importRoster(f.db,{...input,apply:true,guildPower:1},opt),/합계/);
 await assert.rejects(importRoster(f.db,{...input,apply:true,rows:[...rows,{name:'모르는사람',rank:1,power:1}]},opt),/찾지 못했습니다/);
 assert.equal(count('SELECT COUNT(*) n FROM growth_hourly_observations'),before.length,'refusals write nothing');
 const r=await importRoster(f.db,{...input,apply:true},opt);assert.equal(r.status,'saved');assert.equal(r.current,base.roster.length,'the user list settles one leaver and one newcomer at once');
 {const now3=await f.load('lib/growth-roster.ts').completeRoster(f.db);assert.deepEqual(now3.pending,[]);assert(!now3.gameIds.includes(gone.id)&&now3.gameIds.includes('999000111'));}
 assert.deepEqual(f.sql.prepare('SELECT * FROM growth_hourly_observations ORDER BY rowid').all().slice(0,before.length),before,'earlier rows untouched');
 assert.equal(count('SELECT COUNT(*) n FROM growth_external_ids WHERE departed_at IS NOT NULL'),1);
 assert.equal(f.sql.prepare('SELECT display_name n FROM growth_members WHERE member_id=?').get(ext.get(renamed.id)).n,'바뀐이름');
 assert.equal((await importRoster(f.db,{...input,apply:true},opt)).status,'unchanged');
 t=now;const {completeRoster}=f.load('lib/growth-roster.ts'),members=async()=>(await completeRoster(f.db)).members.map(m=>m.member_id).sort(),kept=await members();
 const stuck={...structuredClone(frozen),members:frozen.members+1,roster:[...structuredClone(frozen.roster),newcomer]};
 for(let i=0;i<4;i++)assert.equal((await send(structuredClone(stuck))).status,'stale','the stuck source cannot overwrite the newer list');
 for(let i=0;i<4;i++)assert.equal((await send(structuredClone(frozen))).status,'duplicate');
 assert.deepEqual(await members(),kept,'old data arriving again does not change the roster');
 {const once=t+3_600_000,p={...structuredClone(frozen),asOf:Math.floor(once/1000)-60,roster:frozen.roster.filter(r=>r.id!==gone.id),members:frozen.members-1};await send(p);assert((await members()).includes('game_50373046_999000111'),'one later absence does not remove a listed person');}
 // The source recovers with newer data that still lists the departed person: the person stays out until an admin reviews it.
 for(let i=0;i<4;i++)await send({...structuredClone(stuck),asOf:Math.floor(t/1000)+3000});
 assert(!(await members()).includes(ext.get(gone.id)));assert((await members()).includes('game_50373046_999000111'),'the newcomer stays');
 console.log('PASS: user roster import checks first, adds one observation, confirms only the listed leavers and keeps history');
})().catch(e=>{console.error(e);process.exitCode=1;});
