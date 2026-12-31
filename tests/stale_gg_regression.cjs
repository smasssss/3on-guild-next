/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2027-01-01 user approval: .gg stopped on 2026-12-12 but still filled the tracker list, putting back people who had left. Older than 3 days,
// .gg no longer fills the roster and counts as not received; the rows already filled that way stay stored but do not count as presence.
const assert=require('node:assert/strict'),fs=require('node:fs');
const f=require('./vip-fixture.cjs')(),auto=f.load('lib/growth-automation.ts'),roster=f.load('lib/growth-roster.ts');
const gg=JSON.parse(fs.readFileSync('tests/fixtures/lastasylum-50373046.json','utf8')),H=3_600_000,sec=t=>Math.floor(t/1000);
const [gone,left,...rest]=gg.roster,joined={...rest.pop(),id:'999000222',name:'새사람'},FROZEN=sec(Date.parse('2026-12-12T00:00:00Z'));
const snap=(asOf,people,extra={})=>({...gg,asOf,members:people.length,roster:people,...extra});
const tracker=(asOf,people)=>({union_id:50373046,sid:295,name:gg.name,abbr:'3ON',power:gg.power,member_count:people.length,updated_at:asOf,members:people.map(r=>({uid:Number(r.id),nick_name:r.name,power:r.power,lv:r.castle,rank_code:100+r.rank,kills:r.kills,active:r.activity,joined_at:null}))});
const reply=body=>({ok:true,status:200,text:async()=>JSON.stringify(body)});
(async()=>{
 const T=Date.parse('2026-12-31T15:00:00Z');f.sql.prepare('INSERT INTO growth_auto_control VALUES(1,1,?,NULL,NULL,NULL,1)').run('2026-10-17');
 let people=[...rest,joined],asOf=sec(T)-1200,ggAsOf=FROZEN;
 const collect=async t=>{await auto.collect({DB:f.db,GROWTH_AUTO_MODE:'production',TRACKER_API_KEY:'test-key'},'cron',t,async url=>reply(url===auto.TRACKER_URL?tracker(asOf,people):{...gg,asOf:ggAsOf}));return f.sql.prepare('SELECT * FROM growth_auto_runs ORDER BY called_at DESC,rowid DESC LIMIT 1').get();};
 const ids=async()=>new Set((await roster.completeRoster(f.db)).gameIds);
 // The user's list: `left` is on it, `gone` had already left before it.
 await auto.fixture(f.db,JSON.stringify(snap(sec(T)-90000,[left,...rest])),T-80000_000);f.sql.prepare("UPDATE growth_auto_runs SET trigger_kind='user-list'").run();
 // What Production stored at 15:00: the tracker list plus `gone` and `left` from the frozen .gg data (no ggAsOf recorded then).
 const mixed=snap(asOf,[...people,{...gone,castle:1},{...left,castle:1}],{source:'lastasylumtracker+gg',filledFromGg:[gone.id,left.id]});
 await auto.fixture(f.db,JSON.stringify(mixed),T);const before=JSON.stringify(f.sql.prepare('SELECT * FROM growth_hourly_observations ORDER BY snapshot_id,game_id').all());
 let r=await roster.completeRoster(f.db),now=new Set(r.gameIds);assert(now.has(left.id)&&!now.has(gone.id)&&!now.has(joined.id));
 assert.deepEqual(r.pending.map(p=>[p.game_id,p.change,p.confirmations]).sort(),[[joined.id,'join',1],[left.id,'leave',1]].sort(),'a stale .gg row is no sign of presence: nobody who left comes back');
 assert.equal(r.latest.get(left.id).status,'valid','details come from the newest real observation, not the stale row');
 // Hours with stale .gg data: nobody is filled in, power is stored, and the tracker list alone decides no join or leave
 // (it has left out real members for a day at a time), exactly like an hour without .gg (2026-11-15 user decision).
 for(let h=1;h<=5;h++){asOf=sec(T+h*H)-60;people=[{...rest[0],power:rest[0].power+h},...rest.slice(1),joined];const run=await collect(T+h*H),raw=JSON.parse(run.raw_json);
  assert.deepEqual(raw.filledFromGg,[]);assert.equal(raw.ggStale,true);assert.equal(raw.ggAsOf,FROZEN);assert.equal(raw.rosterPartial,true);assert.equal(raw.roster.length,people.length);assert.match(run.error,/gg stale: asOf 2026-12-12/);
  r=await roster.completeRoster(f.db);now=new Set(r.gameIds);assert(now.has(left.id)&&!now.has(gone.id)&&!now.has(joined.id));assert(r.pending.every(p=>p.confirmations===1));}
 assert.equal(f.sql.prepare('SELECT power FROM growth_hourly_observations WHERE game_id=? ORDER BY source_as_of DESC LIMIT 1').get(rest[0].id).power,rest[0].power+5,'power keeps coming in');
 assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM growth_auto_events WHERE source_as_of>? AND kind IN('departure_candidate','rejoin_candidate','roster_leave','roster_join')").get((sec(T)-1200)*1000).n,0);
 // .gg works again without `left`: two more hours of both sources settle it, and it fills people the tracker misses.
 const ggLive=gg.roster;gg.roster=[...rest,joined];people=[...rest.slice(1),joined];
 for(let h=6;h<=7;h++){asOf=ggAsOf=sec(T+h*H)-60;const raw=JSON.parse((await collect(T+h*H)).raw_json);assert.deepEqual(raw.filledFromGg,[rest[0].id]);assert.equal(raw.rosterPartial,undefined);now=await ids();assert(now.has(rest[0].id));assert.equal(now.has(left.id),h<7);assert.equal(now.has(joined.id),h>=7);}
 gg.roster=ggLive;
 const kept=f.sql.prepare('SELECT * FROM growth_hourly_observations WHERE source_as_of<=? ORDER BY snapshot_id,game_id').all((sec(T)-1200)*1000);assert.equal(JSON.stringify(kept),before,'stored rows are not rewritten');
 console.log('PASS: stale .gg data (over 3 days) never fills the roster and such hours decide no join or leave, earlier stale fills are ignored without rewriting them, fresh .gg fills as before');
})().catch(e=>{console.error(e);process.exitCode=1;});
