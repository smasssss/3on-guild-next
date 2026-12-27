/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/carriage-restore.cjs. */
// 2026-12-27 (user asked "부캐니까 마차 VIP에서 영구 제외 시켜줘"): add people to the permanent VIP exclusion in the carriage
// record. Only adds; existing exclusions and every other field stay. Current record backed up first, revision-guarded.
const fs=require('node:fs'),crypto=require('node:crypto');
const {remoteD1,loader}=require('./vip-weekly-import.cjs');
async function excludeVip(db,input,{now=Date.now(),actor='vip-exclude',log=console.log}={}){
 const load=loader({DB:db}),{validate}=load('lib/validate.ts'),roster=await load('lib/vip-weekly.ts').readRoster(db);
 const people=input.names.map(n=>{const m=roster.members.filter(m=>m.current&&m.nickname.trim()===n);if(m.length!==1)throw Error('지금 명단에서 한 사람으로 찾지 못했습니다: '+n+' ('+m.length+')');return m[0];});
 const cur=await db.prepare("SELECT revision,payload FROM documents WHERE kind='carriage'").first();if(!cur)throw Error('마차 자료가 없습니다.');
 const data=JSON.parse(cur.payload),before=data.vipExcludedMembers||{},add=people.filter(m=>before[m.memberId]!==1);
 log('Excluded now '+Object.keys(before).length+' · already '+people.filter(m=>before[m.memberId]===1).map(m=>m.nickname).join(', ')+' · to add '+add.map(m=>m.nickname).join(', '));
 for(const m of people)if((data.rotationMembers||[]).some(e=>e.memberId===m.memberId))throw Error('기본 마차장 명단에 있는 사람입니다: '+m.nickname);
 if(!add.length)return {status:'unchanged'};
 if(input.apply!==true){log('CHECK ONLY: nothing was written');return {status:'checked'};}
 const payload=JSON.stringify(validate('carriage',{...data,vipExcludedMembers:{...before,...Object.fromEntries(add.map(m=>[m.memberId,1]))}})),stamp=new Date(now).toISOString(),m=crypto.randomUUID();
 const res=await db.batch([
  db.prepare("INSERT INTO backups(mutation,kind,revision,payload,saved_at,actor) SELECT ?,kind,revision,payload,?,? FROM documents WHERE kind='carriage' AND revision=?").bind(m,stamp,actor,cur.revision),
  db.prepare("UPDATE documents SET payload=?,revision=revision+1,updated_at=?,actor=?,last_mutation=? WHERE kind='carriage' AND revision=? AND EXISTS(SELECT 1 FROM backups WHERE mutation=? AND kind='carriage' AND revision=?)").bind(payload,stamp,actor,m,cur.revision,m,cur.revision),
 ]);
 if(res[1].meta.changes!==1)throw Error('그 사이 마차 자료가 바뀌어 저장하지 않았습니다. 다시 실행해 주세요.');
 const saved=JSON.parse((await db.prepare("SELECT payload FROM documents WHERE kind='carriage'").first()).payload);
 log('SAVED: excluded '+Object.keys(before).length+' -> '+Object.keys(saved.vipExcludedMembers).length+' · revision '+cur.revision+' -> '+(cur.revision+1)+' · everything else same: '+(JSON.stringify({...saved,vipExcludedMembers:0})===JSON.stringify({...data,vipExcludedMembers:0})));
 return {status:'saved'};
}
module.exports={excludeVip};
if(require.main===module){
 const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),{CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token}=process.env;
 excludeVip(remoteD1(account,'31e3bbb6-2860-40cb-9390-d989d37f11c2',token),input).then(r=>console.log('Result: '+r.status)).catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
}
