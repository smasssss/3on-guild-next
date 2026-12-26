/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/vip-weekly-import.cjs. */
// 2026-12-26 (user asked "기록은 클라우드 플레어 로그인해서 되돌려줘"): show what changed in 마차·VIP 운영기록
// (documents kind 'carriage') during the last hours, and, only when the data file says so, put it back to one
// automatic backup. Same safety as 관리설정 > 선택한 DB 백업 복구: the current record is backed up first, and the
// change only happens if nobody saved in between (expected revision). Nothing else is touched.
const fs=require('node:fs');
const {remoteD1,loader}=require('./vip-weekly-import.cjs');
const kst=iso=>new Date(Date.parse(iso)+9*3600e3).toISOString().slice(0,16).replace('T',' ')+' KST';
const rec=r=>[r.date,r.type==='insert'?'추가운행':'기본',r.leader||'-',r.vip?'VIP '+r.vip:'VIP 없음'].join(' ');
function describe(a,b){
 const out=[];
 if(a.pointer!==b.pointer)out.push('다음 마차장 순번 '+a.pointer+' → '+b.pointer);
 const before=new Map(a.records.map(r=>[r.id,r])),after=new Map(b.records.map(r=>[r.id,r]));
 for(const [id,r]of after)if(!before.has(id))out.push('기록 추가: '+rec(r));
 for(const [id,r]of before)if(!after.has(id))out.push('기록 삭제: '+rec(r));
 for(const [id,r]of after){const o=before.get(id);if(o&&JSON.stringify(o)!==JSON.stringify(r))out.push('기록 변경: '+rec(o)+'  →  '+rec(r));}
 for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
  if(k==='records'||k==='pointer'||JSON.stringify(a[k])===JSON.stringify(b[k]))continue;
  const x=a[k]||{},y=b[k]||{};
  if(k==='rotationMembers')out.push('마차장 명단: '+(a[k]||[]).map(e=>e.name).join(',')+'  →  '+(b[k]||[]).map(e=>e.name).join(','));
  else if(typeof x==='object'&&typeof y==='object'&&!Array.isArray(x)){const keys=[...new Set([...Object.keys(x),...Object.keys(y)])].filter(q=>JSON.stringify(x[q])!==JSON.stringify(y[q]));out.push(k+' '+keys.length+'건 변경 ('+keys.slice(0,5).map(q=>q.slice(0,12)+':'+JSON.stringify(x[q]??null)+'→'+JSON.stringify(y[q]??null)).join(', ')+(keys.length>5?' …':'')+')');}
  else out.push(k+': '+JSON.stringify(a[k]??null).slice(0,80)+' → '+JSON.stringify(b[k]??null).slice(0,80));
 }
 return out.length?out:['내용 변화 없음'];
}
async function carriageRestore(db,input,{now=Date.now(),actor='carriage-restore',log=console.log,uuid=()=>require('node:crypto').randomUUID()}={}){
 const cur=await db.prepare("SELECT revision,payload,updated_at,actor FROM documents WHERE kind='carriage'").first();
 if(!cur)throw Error('마차 자료가 없습니다.');
 const since=new Date(now-(input.hours||24)*3600e3).toISOString();
 const rows=(await db.prepare("SELECT mutation,revision,payload,saved_at,actor FROM backups WHERE kind='carriage' AND saved_at>=? ORDER BY revision ASC").bind(since).all()).results;
 log('현재 마차 자료: '+cur.revision+'판 · 마지막 저장 '+kst(cur.updated_at)+' · 저장한 사람 '+cur.actor);
 log('최근 '+(input.hours||24)+'시간 저장 '+rows.length+'건 (각 줄: 그 시각 저장으로 무엇이 바뀌었나)');
 for(const [i,r]of rows.entries()){
  const next=rows[i+1]?.revision===r.revision+1?rows[i+1].payload:cur.revision===r.revision+1?cur.payload:null;
  log('— '+kst(r.saved_at)+' · '+r.revision+'판 → '+(r.revision+1)+'판 · 저장한 사람 '+r.actor);
  if(next)for(const line of describe(JSON.parse(r.payload),JSON.parse(next)))log('    '+line);else log('    (다음 판 자료가 없어 비교 못 함)');
 }
 const want=input.restore;
 if(!want){log('CHECK ONLY: nothing was written');return {status:'checked',revision:cur.revision};}
 const target=await db.prepare("SELECT revision,payload,saved_at FROM backups WHERE kind='carriage' AND revision=? ORDER BY saved_at DESC LIMIT 1").bind(want.backupRevision).first();
 if(!target)throw Error('되돌릴 백업('+want.backupRevision+'판)을 찾지 못했습니다.');
 log('되돌릴 시점: '+want.backupRevision+'판 ('+kst(target.saved_at)+' 저장 직전 상태). 지금과의 차이:');
 for(const line of describe(JSON.parse(cur.payload),JSON.parse(target.payload)))log('    '+line);
 if(cur.payload===target.payload){log('이미 그 상태입니다: nothing to change');return {status:'unchanged',revision:cur.revision};}
 if(cur.revision!==want.expectedCurrentRevision)throw Error('그 사이 마차 자료가 다시 저장되었습니다(지금 '+cur.revision+'판, 예상 '+want.expectedCurrentRevision+'판). 다시 확인해 주세요.');
 if(input.apply!==true){log('CHECK ONLY: nothing was written');return {status:'checked',revision:cur.revision};}
 const {validate}=loader({DB:db})('lib/validate.ts'),payload=JSON.stringify(validate('carriage',JSON.parse(target.payload)));
 const stamp=new Date(now).toISOString(),m=uuid();
 const res=await db.batch([
  db.prepare("INSERT INTO backups(mutation,kind,revision,payload,saved_at,actor) SELECT ?,kind,revision,payload,?,? FROM documents WHERE kind='carriage' AND revision=?").bind(m,stamp,actor,cur.revision),
  db.prepare("UPDATE documents SET payload=?,revision=revision+1,updated_at=?,actor=?,last_mutation=? WHERE kind='carriage' AND revision=? AND EXISTS(SELECT 1 FROM backups WHERE mutation=? AND kind='carriage' AND revision=?)").bind(payload,stamp,actor,m,cur.revision,m,cur.revision),
 ]);
 if(res[1].meta.changes!==1)throw Error('그 사이 마차 자료가 바뀌어 되돌리지 않았습니다. 다시 확인해 주세요.');
 log('RESTORED: '+cur.revision+'판 → '+(cur.revision+1)+'판 (내용은 '+want.backupRevision+'판). 되돌리기 전 자료도 백업했습니다.');
 return {status:'restored',revision:cur.revision+1};
}
module.exports={carriageRestore,describe};
if(require.main===module){
 const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const {CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token}=process.env;
 carriageRestore(remoteD1(account,'31e3bbb6-2860-40cb-9390-d989d37f11c2',token),input,{actor:'carriage-restore ('+(input.approval||'check')+')'})
  .then(r=>console.log('Result: '+r.status)).catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
}
