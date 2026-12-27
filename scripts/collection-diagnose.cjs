/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/vip-weekly-import.cjs. */
// 2026-12-27 (user asked "살펴봐"): why the hourly collection is refused. Read only: SELECT statements on the stored
// collection log, no external API call. Prints statuses, reasons and which stored rows break which rule.
const {remoteD1}=require('./vip-weekly-import.cjs');
const ok=(n,max=999_999_999_999)=>Number.isSafeInteger(n)&&n>=0&&n<=max,iso=t=>t?new Date(t).toISOString().slice(0,16):'-';
(async()=>{
 const db=remoteD1(process.env.CLOUDFLARE_ACCOUNT_ID,'31e3bbb6-2860-40cb-9390-d989d37f11c2',process.env.CLOUDFLARE_API_TOKEN);
 const runs=(await db.prepare('SELECT run_id,called_at,status,http_status,error,length(raw_json) size FROM growth_auto_runs WHERE called_at>=? ORDER BY called_at').bind(Date.parse('2026-12-24T12:00:00Z')).all()).results;
 let prev='',n=0;for(const r of runs){const k=[r.status,r.http_status,r.error].join(' | ');if(k!==prev){if(prev)console.log('    ×'+n);console.log(iso(r.called_at)+' '+k+' | bytes '+r.size);prev=k;n=0;}n++;}console.log('    ×'+n);
 const bad=runs.filter(r=>r.status==='invalid'&&r.size);
 for(const r of [bad[0],bad.at(-1)].filter(Boolean)){
  const s=JSON.parse((await db.prepare('SELECT raw_json FROM growth_auto_runs WHERE run_id=?').bind(r.run_id).first()).raw_json);
  console.log('RUN '+iso(r.called_at)+' keys '+Object.keys(s).join(',')+' · '+JSON.stringify({id:s.id,server:s.server,tag:s.tag,asOf:s.asOf,asOfTime:ok(s.asOf)?iso(s.asOf*1000):null,power:s.power,members:s.members,roster:s.roster?.length,source:s.source,filled:s.filledFromGg?.length}));
  const ids=new Set();let shown=0;for(const p of s.roster||[]){const why=[];
   if(typeof p.id!=='string'||!/^\d{1,24}$/.test(p.id))why.push('id');if(ids.has(p.id))why.push('duplicate id');ids.add(p.id);
   if(typeof p.name!=='string'||!p.name.trim()||p.name.length>100)why.push('name');if(!ok(p.power))why.push('power');if(!ok(p.castle,999)||p.castle<1)why.push('castle');
   if(p.rank!=null&&(!Number.isInteger(p.rank)||p.rank<1||p.rank>5))why.push('rank');if(p.activity!=null&&!ok(p.activity))why.push('activity');if(p.kills!=null&&!ok(p.kills))why.push('kills');
   if(p.joined!=null&&p.joined!==-1&&(!ok(p.joined,9_999_999_999_999)||p.joined>r.called_at+300_000))why.push('joined');
   if(why.length&&shown++<8)console.log('  BAD '+why.join(',')+' '+JSON.stringify(p));}
  console.log('  rows breaking a rule: '+shown);
 }
 // Same frozen tracker time: which stored rows still changed, and did they come from .gg?
 const load=async r=>JSON.parse((await db.prepare('SELECT raw_json FROM growth_auto_runs WHERE run_id=?').bind(r.run_id).first()).raw_json);
 const picks=[0,.2,.4,.6,.8,1].map(f=>bad[Math.round(f*(bad.length-1))]).filter((r,i,a)=>r&&a.indexOf(r)===i);let was=null;
 for(const r of picks){const s=await load(r),gg=new Set(s.filledFromGg||[]),now=new Map(s.roster.map(p=>[p.id,p]));
  if(was){const ch=[...now.values()].filter(p=>was.now.has(p.id)&&JSON.stringify(was.now.get(p.id))!==JSON.stringify(p)),of=l=>l.filter(p=>gg.has(p.id)).length+' from .gg, '+l.filter(p=>!gg.has(p.id)).length+' from tracker';
   console.log(iso(was.at)+' -> '+iso(r.called_at)+' changed: '+of(ch)+' · power changed: '+of(ch.filter(p=>p.power!==was.now.get(p.id).power))+' · joined: '+[...now.values()].filter(p=>!was.now.has(p.id)).map(p=>p.name).join(', ')+' · left: '+[...was.now.values()].filter(p=>!now.has(p.id)).map(p=>p.name).join(', '));}
  was={at:r.called_at,now};}
 console.log('Result: read only');
})().catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
