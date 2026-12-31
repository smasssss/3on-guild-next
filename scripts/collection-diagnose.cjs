/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/vip-weekly-import.cjs. */
// 2027-01-01 (after Release 61). Read only: the newest hourly runs and the member list as the site now reads it.
const fs=require('node:fs'),{remoteD1,loader}=require('./vip-weekly-import.cjs');
const iso=t=>t?new Date(t).toISOString().slice(0,16):'-';
(async()=>{
 const db=remoteD1(process.env.CLOUDFLARE_ACCOUNT_ID,'31e3bbb6-2860-40cb-9390-d989d37f11c2',process.env.CLOUDFLARE_API_TOKEN);
 for(const r of (await db.prepare("SELECT called_at,status,error,source_as_of,json_extract(raw_json,'$.source') source,json_extract(raw_json,'$.rosterPartial') part,json_extract(raw_json,'$.ggStale') stale,json_extract(raw_json,'$.members') members FROM growth_auto_runs ORDER BY called_at DESC LIMIT 5").all()).results)console.log('RUN '+iso(r.called_at)+' '+[r.status,r.error,'asOf '+iso(r.source_as_of),r.source,'members '+r.members,'partial '+r.part,'stale '+r.stale].join(' | '));
 const r=await loader({DB:db})('lib/vip-weekly.ts').readRoster(db),now=r.members.filter(m=>m.current),names=new Set(now.map(m=>m.nickname.trim()));
 console.log('ROSTER current '+now.length+' pending '+JSON.stringify(r.pending.map(p=>[p.name,p.change,p.confirmations])));
 const listed=JSON.parse(fs.readFileSync('data/user-roster/2026-12-27.json','utf8')).rows.map(x=>x.name.trim());
 console.log('IN LIST, NOT CURRENT '+listed.filter(n=>!names.has(n)).join(', '));console.log('CURRENT, NOT IN LIST '+[...names].filter(n=>!listed.includes(n)).join(', '));
 console.log('Result: read only');
})().catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
