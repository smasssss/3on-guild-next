/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/vip-weekly-import.cjs. */
// 2027-01-01 (user approved fixing the stale .gg filling). Read only: who the tracker list left out over time, and why people are not current.
const fs=require('node:fs'),{remoteD1,loader}=require('./vip-weekly-import.cjs');
const iso=t=>t?new Date(t).toISOString().slice(0,16):'-';
(async()=>{
 const db=remoteD1(process.env.CLOUDFLARE_ACCOUNT_ID,'31e3bbb6-2860-40cb-9390-d989d37f11c2',process.env.CLOUDFLARE_API_TOKEN);
 const rows=(await db.prepare("SELECT run_id,called_at,status,source_as_of,raw_json FROM growth_auto_runs WHERE trigger_kind<>'user-list' AND status IN('accepted','partial','invalid') AND raw_json IS NOT NULL AND called_at>=? ORDER BY called_at DESC LIMIT 60").bind(Date.parse('2026-12-20T00:00:00Z')).all()).results;
 const pick=rows.filter((r,i)=>i<4||i%8===0),list=new Set(JSON.parse(fs.readFileSync('data/user-roster/2026-12-27.json','utf8')).rows.map(x=>x.name.trim()));
 for(const r of pick){const s=JSON.parse(r.raw_json);if(!s?.roster)continue;const f=new Set(s.filledFromGg||[]),name=p=>(p.name||'').trim();
  console.log('RUN '+iso(r.called_at)+' '+r.status+' '+s.source+' asOf '+iso(s.asOf*1000)+' roster '+s.roster.length+(s.rosterPartial?' partial-roster':'')+' · filled: '+s.roster.filter(p=>f.has(String(p.id))).map(p=>name(p)+(list.has(name(p))?'(IN USER LIST)':'')).join(', '));}
 const r=await loader({DB:db})('lib/vip-weekly.ts').readRoster(db);console.log('ROSTER current '+r.members.filter(m=>m.current).length+' pending '+JSON.stringify(r.pending.map(p=>[p.name,p.change,p.confirmations])));
 for(const n of ['3ON고정무기고','tenJedyny','시고르','죠팝','Orange111']){const x=await db.prepare('SELECT game_id,member_id,status,departed_at FROM growth_external_ids WHERE TRIM(source_name)=?').bind(n).first();if(!x){console.log('NO ID '+n);continue;}
  const o=(await db.prepare('SELECT source_as_of,source_name,power,status,reason FROM growth_hourly_observations WHERE game_id=? ORDER BY source_as_of DESC LIMIT 4').bind(x.game_id).all()).results;console.log('PERSON '+n+' '+x.status+' departed '+iso(x.departed_at)+' '+o.map(v=>iso(v.source_as_of)+' '+v.power+' '+v.status+' '+(v.reason||'')).join(' / '));}
 console.log('Result: read only');
})().catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
