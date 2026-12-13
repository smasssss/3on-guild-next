/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/vip-weekly-import.cjs. */
// 2026-12-13 (user-approved "저장하고 고쳐"): correct a member's shown nickname when the site's saved name is
// wrong. Only growth_members.display_name changes; the member ID, the game ID link and every record stay.
// The old name is kept as a confirmed alias so anything written with it still finds the same person.
// Each fix runs only if the current name is exactly "from"; a fix already done is skipped.
const fs=require('node:fs');
async function fixNicknames(db,input,{now=Date.now(),log=console.log}={}){
 const stamp=new Date(now).toISOString(),todo=[];
 for(const f of input.fixes){
  const m=await db.prepare('SELECT m.member_id,m.display_name,e.source_name FROM growth_members m LEFT JOIN growth_external_ids e USING(member_id) WHERE m.member_id=?').bind(f.memberId).first();
  if(!m)throw Error('회원을 찾지 못했습니다: '+f.memberId);
  log(f.memberId+' · shown '+JSON.stringify(m.display_name)+' · game source '+JSON.stringify(m.source_name??null)+' · wanted '+JSON.stringify(f.to));
  if(m.display_name===f.to){log('  already correct: skipped');continue;}
  if(m.display_name!==f.from)throw Error('지금 이름이 예상과 다릅니다: '+m.display_name+' (예상 '+f.from+')');
  const clash=await db.prepare('SELECT member_id FROM growth_members WHERE display_name=? AND member_id<>?').bind(f.to,f.memberId).first();
  if(clash)throw Error('같은 이름을 쓰는 다른 회원이 있습니다: '+f.to);
  todo.push(f);
 }
 if(!todo.length){log('Nothing to change');return {status:'unchanged'};}
 if(input.apply!==true){log('CHECK ONLY: nothing was written');return {status:'checked'};}
 const revision=(await db.prepare("SELECT value FROM growth_meta WHERE key='identity_revision'").first()).value,same="(SELECT value FROM growth_meta WHERE key='identity_revision')=?";
 const statements=[];
 for(const f of todo){
  statements.push(db.prepare(`INSERT OR IGNORE INTO growth_identity_decisions(decision_id,identity_revision,raw_value,decision_kind,member_id,display_name,source,status,created_at) SELECT ?,?,?,'alias',?,?,'user-nickname-fix','confirmed',? WHERE ${same}`).bind('idec_fix_'+now+'_'+f.memberId,Number(revision)+1,f.from,f.memberId,f.to,stamp,revision));
  statements.push(db.prepare(`UPDATE growth_members SET display_name=? WHERE member_id=? AND display_name=? AND ${same}`).bind(f.to,f.memberId,f.from,revision));
 }
 statements.push(db.prepare(`UPDATE growth_meta SET value=CAST(value AS INTEGER)+1,updated_at=? WHERE key='identity_revision' AND value=?`).bind(stamp,revision));
 const results=await db.batch(statements),changed=results.filter((r,i)=>i%2===1&&i<statements.length-1).reduce((n,r)=>n+(r.meta.changes||0),0);
 if(changed!==todo.length)throw Error('명단이 그 사이 바뀌어 일부만 반영됐을 수 있습니다. 다시 실행해 확인해 주세요. ('+changed+'/'+todo.length+')');
 log('SAVED: '+changed+' nickname(s) corrected, identity revision '+revision+' -> '+(Number(revision)+1));
 return {status:'saved',changed};
}
module.exports={fixNicknames};
if(require.main===module){
 const {remoteD1}=require('./vip-weekly-import.cjs'),input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const {CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token}=process.env;
 fixNicknames(remoteD1(account,'31e3bbb6-2860-40cb-9390-d989d37f11c2',token),input)
  .then(r=>console.log('Result: '+r.status)).catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
}
