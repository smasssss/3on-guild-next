/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/vip-weekly-import.cjs. */
// 2026-12-31 (user asked whether the hourly source still does not work). Read only: SELECTs on the stored collection log,
// no external API call, no write.
const {remoteD1}=require('./vip-weekly-import.cjs');
const iso=t=>t?new Date(t).toISOString().slice(0,16):'-';
(async()=>{
 const db=remoteD1(process.env.CLOUDFLARE_ACCOUNT_ID,'31e3bbb6-2860-40cb-9390-d989d37f11c2',process.env.CLOUDFLARE_API_TOKEN);
 const runs=(await db.prepare("SELECT run_id,trigger_kind,called_at,status,http_status,error,source_as_of,length(raw_json) size FROM growth_auto_runs WHERE called_at>=? ORDER BY called_at").bind(Date.parse('2026-12-31T10:00:00Z')).all()).results;
 let prev='',n=0;for(const r of runs){const k=[r.trigger_kind,r.status,r.http_status,r.error,'asOf '+iso(r.source_as_of)].join(' | ');if(k!==prev){if(prev)console.log('    x'+n);console.log(iso(r.called_at)+' '+k);prev=k;n=0;}n++;}console.log('    x'+n+' · last call '+iso(runs.at(-1)?.called_at));
 const last=runs.filter(r=>r.size&&r.trigger_kind!=='user-list').at(-1);
 if(last){const s=JSON.parse((await db.prepare('SELECT raw_json FROM growth_auto_runs WHERE run_id=?').bind(last.run_id).first()).raw_json);console.log('LAST RAW '+iso(last.called_at)+' source '+s.source+' asOf '+iso(s.asOf*1000)+' members '+s.roster.length+' power '+s.power+' filled from gg '+(s.filledFromGg?.length??'-'));}
 const snaps=(await db.prepare('SELECT source_as_of,member_count,guild_power FROM growth_auto_snapshots ORDER BY source_as_of DESC LIMIT 4').all()).results;for(const s of snaps)console.log('SNAPSHOT '+iso(s.source_as_of)+' members '+s.member_count+' power '+s.guild_power);
 for(const c of (await db.prepare('SELECT date,status,member_count,stale_count FROM growth_daily_closes ORDER BY date DESC LIMIT 5').all()).results)console.log('CLOSE '+Object.values(c).join(' '));
 // 2027-01-01: the member count went 91 -> 89; who, when and why (SELECTs only).
 for(const e of (await db.prepare("SELECT kind,status,game_id,source_as_of,created_at,substr(reason,1,160) reason FROM growth_auto_events WHERE created_at>=? OR source_as_of>=? ORDER BY created_at DESC LIMIT 20").bind(Date.parse('2026-12-31T00:00:00Z'),Date.parse('2026-12-31T00:00:00Z')).all()).results)console.log('EVENT '+iso(e.created_at)+' '+[e.kind,e.status,e.game_id,'asOf '+iso(e.source_as_of),e.reason].join(' | '));
 for(const x of (await db.prepare('SELECT source_name,game_id,departed_at FROM growth_external_ids WHERE departed_at>=?').bind(Date.parse('2026-12-28T00:00:00Z')).all()).results)console.log('DEPARTED '+x.source_name+' '+iso(x.departed_at));
 const {loader}=require('./vip-weekly-import.cjs'),r=await loader({DB:db})('lib/vip-weekly.ts').readRoster(db),now=r.members.filter(m=>m.current);
 console.log('ROSTER current '+now.length+' of '+r.members.length+' asOf '+iso(r.sourceAsOf)+' pending '+JSON.stringify(r.pending.map(p=>[p.name,p.change,p.confirmations])));
 const listed=JSON.parse(require('node:fs').readFileSync('data/user-roster/2026-12-27.json','utf8')).rows.map(x=>x.name.trim()),names=new Set(now.map(m=>m.nickname.trim()));
 console.log('IN LIST, NOT CURRENT '+listed.filter(n=>!names.has(n)).join(', '));console.log('CURRENT, NOT IN LIST '+[...names].filter(n=>!listed.includes(n)).join(', '));
 console.log('Result: read only');
})().catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
