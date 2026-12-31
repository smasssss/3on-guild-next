/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/vip-weekly-import.cjs. */
// 2027-01-01 (user approved the stale .gg fix). Read only: whom the tracker list left out while .gg was still fresh, and whether its own count told.
const {remoteD1}=require('./vip-weekly-import.cjs');
const iso=t=>t?new Date(t).toISOString().slice(0,13):'-';
(async()=>{
 const db=remoteD1(process.env.CLOUDFLARE_ACCOUNT_ID,'31e3bbb6-2860-40cb-9390-d989d37f11c2',process.env.CLOUDFLARE_API_TOKEN);
 const rows=(await db.prepare("SELECT called_at,status,raw_json FROM growth_auto_runs WHERE called_at>=? AND called_at<? AND raw_json IS NOT NULL ORDER BY called_at").bind(Date.parse('2026-11-13T00:00:00Z'),Date.parse('2027-01-01T12:00:00Z')).all()).results;
 const seen=new Map();let n=0,last='';
 for(const r of rows){const s=JSON.parse(r.raw_json);if(!s?.filledFromGg)continue;n++;const f=new Set(s.filledFromGg),names=s.roster.filter(p=>f.has(String(p.id)));
  for(const p of names){const e=seen.get(p.id)||{name:p.name,first:r.called_at,n:0};e.n++;e.last=r.called_at;seen.set(p.id,e);}
  const key=names.map(p=>p.name).sort().join(',');if(key!==last){console.log('FILL '+iso(r.called_at)+' '+r.status+' tracker '+(s.roster.length-f.size)+' + '+f.size+': '+key.slice(0,260));last=key;}}
 console.log('RUNS with a fill record '+n+' of '+rows.length);
 for(const [id,e] of seen){const x=await db.prepare('SELECT departed_at FROM growth_external_ids WHERE game_id=?').bind(String(id)).first();console.log('WHO '+e.name+' '+e.n+'x '+iso(e.first)+' ~ '+iso(e.last)+' departed '+iso(x?.departed_at));}
 console.log('Result: read only');
})().catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
