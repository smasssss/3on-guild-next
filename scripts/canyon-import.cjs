/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/vip-weekly-import.cjs. */
// 2026-12-27 (user asked "두 자료 각각 업데이트 시켜줘"): save one 협곡대전 list (nickname and squad power from the
// user's screenshots) as a new dated list. Same rules as 관리설정 > 협곡대전 전투력 입력: people are linked by member ID
// ('guild:@id', public/canyon-roster.js), the site's own validation runs, the record before the change is backed up,
// and the save only happens if nobody saved in between. Other dates and all memos are never touched.
// An already saved date with a different list is refused. "apply": false only checks and prints.
const fs=require('node:fs'),crypto=require('node:crypto');
const {remoteD1,loader}=require('./vip-weekly-import.cjs');
// The page script itself (package type is module, so it is evaluated as CommonJS here).
const {makeResolver}=(()=>{const mod={exports:{}};new Function('module',fs.readFileSync(require('node:path').resolve(__dirname,'../public/canyon-roster.js'),'utf8'))(mod);return mod.exports;})();

async function inspect(db,log){ // who is on the roster now, and who changed name since about a week ago
 const last=await db.prepare('SELECT snapshot_id,source_as_of FROM growth_auto_snapshots ORDER BY source_as_of DESC LIMIT 1').first();
 const old=await db.prepare('SELECT snapshot_id,source_as_of FROM growth_auto_snapshots WHERE source_as_of<=? ORDER BY source_as_of DESC LIMIT 1').bind(last.source_as_of-7*86400e3).first();
 const q='SELECT o.game_id,o.member_id,o.source_name,m.display_name FROM growth_hourly_observations o LEFT JOIN growth_members m ON m.member_id=o.member_id WHERE o.snapshot_id=?';
 const now=(await db.prepare(q).bind(last.snapshot_id).all()).results,then=new Map(old?(await db.prepare(q).bind(old.snapshot_id).all()).results.map(r=>[r.game_id,r]):[]);
 log('ROSTER '+now.length+' at '+new Date(last.source_as_of).toISOString()+' (compared with '+(old?new Date(old.source_as_of).toISOString():'-')+')');
 for(const r of now){const o=then.get(r.game_id);log('  '+[r.member_id||'(unlinked '+r.game_id+')',r.source_name,'site: '+(r.display_name||'-'),!o?'NEW':o.source_name!==r.source_name?'WAS '+o.source_name:''].join(' | '));}
}

async function importCanyon(db,input,{now=Date.now(),actor='canyon-import',log=console.log}={}){
 const load=loader({DB:db}),{validate}=load('lib/validate.ts'),{readRoster}=load('lib/vip-weekly.ts');
 const cur=await db.prepare("SELECT revision,payload FROM documents WHERE kind='power'").first();
 if(!cur)throw Error('협곡대전 자료를 읽지 못했습니다.');
 const data=JSON.parse(cur.payload);
 log('Saved lists (revision '+cur.revision+'): '+data.weeks.map(w=>w.date+' '+w.members.length+'명').join(' · '));
 if(input.inspect){for(const w of data.weeks.slice(0,2))log('  '+w.date+' ['+(w.source||'')+']: '+w.members.map(m=>m.nickname+'<'+m.id+'>').join(', '));await inspect(db,log);}
 if(input.runs)for(const r of (await db.prepare('SELECT called_at,status FROM growth_auto_runs ORDER BY called_at DESC LIMIT 6').all()).results)log('  hourly collection '+new Date(r.called_at).toISOString()+' '+r.status);
 if(!input.rows?.length)return {status:'checked'};
 const roster=await readRoster(db),people=makeResolver(roster.members,[]),known=new Set(roster.members.filter(m=>m.current).map(m=>m.memberId)),missing=[],seen=new Map();
 const members=input.rows.map(r=>{const id=r.memberId?(known.has(r.memberId)?r.memberId:null):people.identify(r.name);if(!id){missing.push(r.name);return null;}
  if(seen.has(id))throw Error('같은 회원이 두 번 들어 있습니다: '+seen.get(id)+', '+r.name);seen.set(id,r.name);return {id:'guild:@'+id,nickname:r.name,power:r.power};}).filter(Boolean);
 log('Screenshot rows '+input.rows.length+' · matched '+members.length+' · not on the current roster '+missing.length+(missing.length?' ('+missing.join(', ')+')':''));
 if(missing.length)throw Error('사진의 일부 회원을 지금 명단에서 찾지 못했습니다.');
 const week=validate('power',{version:1,weeks:[{date:input.date,members,updatedAt:new Date(now).toISOString(),source:input.source}]}).weeks[0];
 const plain=w=>JSON.stringify(w.members.map(m=>[m.id,m.power])),old=data.weeks.find(w=>w.date===input.date);
 if(old&&plain(old)===plain(week)){log('Already saved: nothing to do');return {status:'unchanged'};}
 if(old)throw Error(input.date+' 날짜에 다른 명단이 이미 있습니다. 기존 자료를 보존했습니다.');
 if(input.apply!==true){log('CHECK ONLY: nothing was written');return {status:'checked'};}
 const payload=JSON.stringify(validate('power',{...data,weeks:[...data.weeks,week]})),stamp=new Date(now).toISOString(),m=crypto.randomUUID();
 const res=await db.batch([
  db.prepare("INSERT INTO backups(mutation,kind,revision,payload,saved_at,actor) SELECT ?,kind,revision,payload,?,? FROM documents WHERE kind='power' AND revision=?").bind(m,stamp,actor,cur.revision),
  db.prepare("UPDATE documents SET payload=?,revision=revision+1,updated_at=?,actor=?,last_mutation=? WHERE kind='power' AND revision=? AND EXISTS(SELECT 1 FROM backups WHERE mutation=? AND kind='power' AND revision=?)").bind(payload,stamp,actor,m,cur.revision,m,cur.revision),
 ]);
 if(res[1].meta.changes!==1)throw Error('그 사이 협곡대전 자료가 바뀌어 저장하지 않았습니다. 다시 실행해 주세요.');
 log('SAVED: '+input.date+' '+week.members.length+'명 · revision '+cur.revision+' -> '+(cur.revision+1)+' (previous version backed up)');
 return {status:'saved'};
}
module.exports={importCanyon};
if(require.main===module){
 const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),{CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token}=process.env;
 importCanyon(remoteD1(account,'31e3bbb6-2860-40cb-9390-d989d37f11c2',token),input).then(r=>console.log('Result: '+r.status)).catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
}
