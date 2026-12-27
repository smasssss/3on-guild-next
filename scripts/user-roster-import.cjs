/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/canyon-import.cjs. */
// 2026-12-27 (user asked "협곡전투, 길드전, 투력수치 모두 반영해줘"): the hourly source stopped on 2026-12-25, so a complete member
// list the user sent (names, ranks, total power) is stored as one more observation through the site's own ingestStored,
// with the time of that list as its source time. Then the people the user's list and change log show as gone are confirmed as
// departures exactly like 관리자 > 탈퇴 확정 (app/api/growth/automation route). Nothing stored before is changed or removed.
// Refuses unless: every row is one known person (or marked new), the missing people are exactly the listed leavers, the sum
// fits the guild total, and no value would be held for review. "apply": false only checks and prints.
const fs=require('node:fs'),crypto=require('node:crypto');
const {remoteD1,loader}=require('./vip-weekly-import.cjs');
const {strip}=(()=>{const mod={exports:{}};new Function('module',fs.readFileSync(require('node:path').resolve(__dirname,'../public/canyon-roster.js'),'utf8'))(mod);return mod.exports;})();
const clean=n=>String(n||'').replace(/[\u200b\ufeff\u115f\u1160\u3164\s]/g,'');

async function importRoster(db,input,{now=Date.now(),actor='user-roster-import',log=console.log}={}){
 const load=loader({DB:db}),auto=load('lib/growth-automation.ts'),{completeRoster}=load('lib/growth-roster.ts');
 const asOf=Math.floor(Date.parse(input.asOf)/1000),all=async(sql,...v)=>(await db.prepare(sql).bind(...v).all()).results;
 const last=await db.prepare('SELECT snapshot_id,source_as_of FROM growth_auto_snapshots ORDER BY source_as_of DESC LIMIT 1').first();
 if(!last)throw Error('저장된 명단이 없습니다.');
 const done=await db.prepare('SELECT snapshot_id FROM growth_auto_snapshots WHERE source_as_of=?').bind(asOf*1000).first();
 if(done){const r=await load('lib/vip-weekly.ts').readRoster(db),now=r.members.filter(m=>m.current);log('Already saved: nothing to do · current members '+now.length+' · new ones current: '+input.rows.filter(x=>x.new).map(x=>x.name+' '+now.some(m=>clean(m.nickname)===clean(x.name))).join(', ')+' · leavers still current: '+now.filter(m=>input.leavers.some(l=>l.memberId===m.memberId)).length+' · pending '+r.pending.length);return {status:'unchanged'};}
 const roster=await completeRoster(db),ids=new Map((await all('SELECT game_id,member_id,source_name,status,departed_at FROM growth_external_ids')).map(r=>[r.game_id,r]));
 const seen=new Map((await all('SELECT game_id,source_name,power,level,rank FROM growth_hourly_observations WHERE snapshot_id=?',last.snapshot_id)).map(r=>[r.game_id,r]));
 // Newest raw response: only for the game ID, sanctuary level and join time of people the site has not stored yet.
 const run=await db.prepare('SELECT raw_json FROM growth_auto_runs WHERE raw_json IS NOT NULL AND called_at>=? ORDER BY called_at DESC LIMIT 1').bind(now-86400e3*3).first();
 const raw=new Map((run?JSON.parse(run.raw_json).roster:[]).map(r=>[String(r.id),r]));
 const one=(list,name,what)=>{if(list.length!==1)throw Error(what+': '+name+' ('+list.length+'명 일치)');return list[0];};
 const confirmed=new Set(roster.gameIds),known=[...ids.values()].filter(r=>confirmed.has(r.game_id)&&!r.departed_at);
 const people=input.rows.map(r=>{
  if(r.new){const p=one([...raw.values()].filter(x=>clean(x.name)===clean(r.name)),r.name,'새 회원을 찾지 못했습니다');if(ids.has(String(p.id)))throw Error('이미 등록된 회원입니다: '+r.name);return {r,id:String(p.id),name:p.name,level:p.castle,joined:p.joined??null};}
  const byName=()=>{const exact=known.filter(k=>clean(k.source_name)===clean(r.name));return exact.length?exact:known.filter(k=>strip(k.source_name)===strip(r.name));};
  const k=r.memberId?one(known.filter(k=>k.member_id===r.memberId),r.name,'회원 번호를 찾지 못했습니다'):r.gameId?one(known.filter(k=>k.game_id===r.gameId),r.name,'게임 번호를 찾지 못했습니다'):one(byName(),r.name,'회원을 하나로 찾지 못했습니다');
  if(r.gameId&&k.game_id!==r.gameId)throw Error('게임 번호가 다릅니다: '+r.name);
  if(!r.rename&&strip(clean(k.source_name))!==strip(clean(r.name)))throw Error('이름이 다릅니다: '+r.name+' / '+k.source_name);
  const old=seen.get(k.game_id)||roster.latest.get(k.game_id);
  return {r,id:k.game_id,name:r.rename||k.source_name,level:Math.max(r.level||0,raw.get(k.game_id)?.castle||0,old?.level||0),joined:raw.get(k.game_id)?.joined??null,old:seen.get(k.game_id)};
 });
 const inList=new Set(people.map(p=>p.id));if(inList.size!==people.length)throw Error('같은 회원이 두 번 들어 있습니다.');
 const gone=known.filter(k=>!inList.has(k.game_id)),expected=new Set(input.leavers.map(l=>l.memberId));
 log('Rows '+people.length+' · on the site now '+known.length+' · leaving '+gone.length+' ('+gone.map(g=>g.source_name).join(', ')+') · new '+people.filter(p=>p.r.new).map(p=>p.r.name).join(', '));
 if(gone.length!==expected.size||gone.some(g=>!expected.has(g.member_id)))throw Error('명단에서 빠진 사람이 탈퇴 목록과 다릅니다. 저장하지 않았습니다.');
 const total=people.reduce((s,p)=>s+p.r.power,0);log('Sum '+total+' · guild total '+input.guildPower);
 if(Math.abs(total-input.guildPower)>1000*people.length)throw Error('전투력 합계가 길드 총합과 다릅니다.');
 if(asOf*1000<=last.source_as_of)throw Error('저장된 자료보다 오래된 명단입니다.');
 const held=people.filter(p=>p.old&&auto.anomaly({castle:p.level,power:p.r.power},p.old));if(held.length)throw Error('검토가 필요한 값: '+held.map(p=>p.name).join(', '));
 const diffs=people.filter(p=>p.old).map(p=>[p.name,p.r.power-p.old.power]).sort((a,b)=>a[1]-b[1]);
 log('Power vs '+new Date(last.source_as_of).toISOString()+': up '+diffs.filter(d=>d[1]>0).length+' · down '+diffs.filter(d=>d[1]<0).length+' · lowest '+diffs.slice(0,5).map(d=>d.join(' ')).join(', ')+' · highest '+diffs.slice(-5).map(d=>d.join(' ')).join(', '));
 for(const p of people)if(p.r.rename)log('Rename '+ids.get(p.id).source_name+' -> '+p.r.rename);
 const body=JSON.stringify({id:50373046,server:295,tag:'3ON',members:people.length,power:input.guildPower,asOf,source:'user-list: '+input.source,roster:people.map(p=>({id:p.id,name:p.name,rank:p.r.rank,power:p.r.power,kills:null,castle:p.level,activity:null,joined:p.joined}))});
 auto.validateSnapshot(JSON.parse(body),now);
 if(input.apply!==true){log('CHECK ONLY: nothing was written');return {status:'checked'};}
 const runId='user_list_'+crypto.randomUUID();
 await db.prepare("INSERT INTO growth_auto_runs(run_id,trigger_kind,called_at,received_at,status,raw_json,raw_hash) VALUES(?,'user-list',?,?,'received',?,?)").bind(runId,now,now,body,crypto.createHash('sha256').update(body).digest('hex')).run();
 const saved=await auto.ingestStored(db,runId,now);log('Stored: '+JSON.stringify(saved));
 if(saved.status!=='accepted')throw Error('명단이 정상 저장되지 않았습니다: '+saved.status);
 // Same three writes as the admin's 탈퇴 확정, one guarded batch per person.
 for(const g of gone){
  await db.batch([
   db.prepare("INSERT INTO growth_tx_guards VALUES(?,CASE WHEN EXISTS(SELECT 1 FROM growth_external_ids WHERE game_id=? AND departed_at IS NULL) THEN 1 ELSE NULL END,?)").bind('review_'+crypto.randomUUID(),g.game_id,new Date(now).toISOString()),
   db.prepare('UPDATE growth_external_ids SET departed_at=?,updated_at=? WHERE game_id=?').bind(now,now,g.game_id),
   db.prepare("UPDATE growth_auto_events SET status='resolved',actor=?,reason=COALESCE(reason,'')||?,after_json=json_set(COALESCE(after_json,'{}'),'$.decision','confirm_departure') WHERE kind='departure_candidate' AND game_id=? AND status='pending'").bind(actor,' / 사용자가 보낸 전체 명단과 변동 내역으로 탈퇴 확정',g.game_id),
  ]);
 }
 const after=await load('lib/vip-weekly.ts').readRoster(db),current=after.members.filter(m=>m.current);
 log('SAVED: current members '+current.length+' · waiting to be confirmed as joined: '+after.pending.filter(p=>p.change==='join').map(p=>p.name+' '+p.confirmations+'/'+p.required).join(', ')+' · leavers still shown as current: '+current.filter(m=>expected.has(m.memberId)).length);
 return {status:'saved',current:current.length};
}
module.exports={importRoster};
if(require.main===module){
 const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),{CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token}=process.env;
 importRoster(remoteD1(account,'31e3bbb6-2860-40cb-9390-d989d37f11c2',token),input).then(r=>console.log('Result: '+r.status)).catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
}
