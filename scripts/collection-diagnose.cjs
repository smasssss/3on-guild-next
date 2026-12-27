/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/vip-weekly-import.cjs. */
// 2026-12-27 (user asked whether .gg is stuck at the same point as our last stored roster). One .gg request, then
// only SELECTs: compares .gg's total power now with the last raw roster we received. Writes nothing.
const {remoteD1}=require('./vip-weekly-import.cjs');
const iso=t=>t?new Date(t).toISOString().slice(0,16):'-';
(async()=>{
 const db=remoteD1(process.env.CLOUDFLARE_ACCOUNT_ID,'31e3bbb6-2860-40cb-9390-d989d37f11c2',process.env.CLOUDFLARE_API_TOKEN);
 const run=await db.prepare("SELECT called_at,raw_json FROM growth_auto_runs WHERE raw_json IS NOT NULL AND called_at>=? ORDER BY called_at DESC LIMIT 1").bind(Date.now()-86400e3).first();
 const ours=JSON.parse(run.raw_json),filled=new Set(ours.filledFromGg||[]),mine=new Map(ours.roster.map(p=>[p.id,p]));
 const res=await fetch('https://lastasylum.gg/api/alliance/50373046',{headers:{Accept:'application/json','User-Agent':'Mozilla/5.0 (compatible; guild-roster-check)'},signal:AbortSignal.timeout(25000)});
 console.log('.gg HTTP '+res.status);if(!res.ok)throw Error('gg unavailable');
 const gg=await res.json();
 console.log('ours: run '+iso(run.called_at)+' asOf '+iso(ours.asOf*1000)+' members '+ours.roster.length+' power '+ours.power);
 console.log('.gg: keys '+Object.keys(gg).join(',')+' · asOf '+gg.asOf+' '+iso(gg.asOf*1000)+' members '+gg.roster.length+' power '+gg.power+' · row keys '+Object.keys(gg.roster[0]).join(','));
 const both=gg.roster.filter(p=>mine.has(String(p.id))).map(p=>({name:p.name,gg:p.power,our:mine.get(String(p.id)).power,fromGg:filled.has(String(p.id))}));
 for(const [label,list]of [['people whose stored value came from the tracker',both.filter(p=>!p.fromGg)],['people whose stored value came from .gg',both.filter(p=>p.fromGg)]]){
  const up=list.filter(p=>p.gg>p.our),down=list.filter(p=>p.gg<p.our);
  console.log(label+': '+list.length+' · same '+(list.length-up.length-down.length)+' · .gg higher '+up.length+' · .gg lower '+down.length);
  for(const p of [...up,...down].sort((a,b)=>Math.abs(b.gg-b.our)-Math.abs(a.gg-a.our)).slice(0,8))console.log('   '+p.name+' ours '+p.our+' .gg '+p.gg+' ('+(p.gg-p.our)+')');
 }
 console.log('only in .gg: '+gg.roster.filter(p=>!mine.has(String(p.id))).map(p=>p.name).join(', ')+' · only in ours: '+ours.roster.filter(p=>!gg.roster.some(q=>String(q.id)===p.id)).map(p=>p.name).join(', '));
 // When did .gg's own values last move for people stored from .gg? (accepted snapshots, last 10 days)
 const ids=[...filled];const rows=(await db.prepare("SELECT game_id,source_as_of,power FROM growth_hourly_observations WHERE game_id IN(SELECT value FROM json_each(?)) AND source_as_of>=? ORDER BY game_id,source_as_of").bind(JSON.stringify(ids),Date.now()-10*86400e3).all()).results;
 const lastMove=new Map();let p=null;for(const r of rows){if(p&&p.game_id===r.game_id&&p.power!==r.power)lastMove.set(r.game_id,r.source_as_of);p=r;}
 console.log('last power change of the people stored from .gg: '+ids.map(i=>(mine.get(i)?.name||i)+' '+iso(lastMove.get(i))).join(' | '));
 console.log('Result: read only');
})().catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
