/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS runner, like scripts/vip-exclude.cjs. */
// 무너 월드 release steps (2026-12-31). create: adds the one new table; check: real draws, Staging only; cleanup: removes only this run's own
// test rows, Staging only. Production (user-approved 2027-01-01 "Production에 배포") gets only `create` and the read-only `live`.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {remoteD1}=require('./vip-weekly-import.cjs');
const TARGET=process.argv[3]||'staging',DB={staging:'9c3667a6-e510-40a6-b4e6-4852515fdb3a',production:'31e3bbb6-2860-40cb-9390-d989d37f11c2'}[TARGET],ORIGIN='https://3on-guild-'+TARGET+'.295server.workers.dev',TAG='[시험] '+(process.env.GITHUB_RUN_ID||'local');
const db=()=>remoteD1(process.env.CLOUDFLARE_ACCOUNT_ID,DB,process.env.CLOUDFLARE_API_TOKEN);
const schema=async d=>JSON.stringify((await d.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE tbl_name<>'muneo_draws' ORDER BY type,name").all()).results);
const call=async(path,{token,body,raw}={})=>{const r=await fetch(ORIGIN+path,{method:body?'POST':'GET',headers:{Origin:ORIGIN,'User-Agent':'3ON-release-verification','Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:raw?Buffer.from(await r.arrayBuffer()):await r.json()};};
const stagingOnly=()=>assert.equal(TARGET,'staging','Staging only');
async function assets(){for(const f of ['muneo/play.html','muneo/world.js','muneo/rules.js','muneo/link.js','muneo/scenes.js','muneo/style.css','muneo/3on.css','muneo-draw.js']){const r=await call('/'+f,{raw:true});assert.equal(r.status,200,f);assert(r.data.equals(fs.readFileSync('dist/client/'+f)),f);}}
const actions={
 async create(){
  const d=db(),before=await schema(d),sql=fs.readFileSync('drizzle/0006_muneo_draws.sql','utf8').replace(/^--.*$/gm,'').trim().replace(/;$/,'');
  assert.match(sql,/^CREATE TABLE IF NOT EXISTS muneo_draws \(/);assert(!sql.includes(';'));
  await d.prepare(sql).run();assert.equal(await schema(d),before,'existing tables changed');
  console.log('Table muneo_draws ready · rows '+(await d.prepare('SELECT COUNT(*) n FROM muneo_draws').first()).n+' · every other table definition unchanged');
 },
 async check(){
  stagingOnly();await assets();
  const vip=(await call('/api/carriage/vip')).data.members.filter(m=>m.current),ids=vip.slice(0,60).map(m=>m.memberId);assert(ids.length>=2,'needs two current members');
  let rev=(await call('/api/muneo')).data.revision;const count=async()=>(await db().prepare('SELECT COUNT(*) n FROM muneo_draws WHERE prize=?').bind(TAG).first()).n;
  const req=over=>({requestId:crypto.randomUUID(),revision:rev,mode:'horse',duration:30,prize:TAG,memberIds:ids,...over});
  assert.equal((await call('/api/muneo',{body:req()})).status,401);assert.equal((await call('/api/muneo',{body:req(),token:'0'.repeat(64)})).status,401);assert.equal(await count(),0);console.log('PASS: not signed in -> refused, nothing stored');
  const login=await call('/api/session',{body:{password:process.env.STAGING_ADMIN_PASSWORD}});assert.equal(login.status,200);const token=login.data.token;
  const same=req(),a=await Promise.all(Array.from({length:6},()=>call('/api/muneo',{token,body:same})));assert(a.every(r=>r.status===200));assert.equal(new Set(a.map(r=>r.data.draw.winner.memberId)).size,1);assert.equal(await count(),1);console.log('PASS: the same click sent 6 times at once -> 1 draw, 1 winner');
  rev=a[0].data.draw.seq;const b=await Promise.all(Array.from({length:6},()=>call('/api/muneo',{token,body:req()})));assert.deepEqual(b.map(r=>r.status).sort(),[200,409,409,409,409,409]);assert.equal(await count(),2);console.log('PASS: 6 different clicks at once -> 1 draw, 5 refused');
  rev++;const r=await call('/api/muneo',{token,body:req({redrawOf:rev-1,reason:'시험 재추첨'})});assert.equal(r.status,200);const open=(await call('/api/muneo')).data.draws;
  const first=open.find(d=>d.seq===rev-1);assert.deepEqual(first.winner,a[0].data.draw.winner);assert.equal(open[0].reason,'시험 재추첨');assert(!('actor'in open[0]));assert.equal(r.data.draw.actor,'administrator');console.log('PASS: redraw kept the first record and its reason; who ran it is hidden from visitors');
  await call('/api/session',{token,body:{action:'logout'}});
 },
 async cleanup(){
  stagingOnly();
  const d=db();await d.prepare('DELETE FROM muneo_draws WHERE prize=?').bind(TAG).run();assert.equal((await d.prepare('SELECT COUNT(*) n FROM muneo_draws WHERE prize=?').bind(TAG).first()).n,0);console.log('Test rows of this run removed · rows left '+(await d.prepare('SELECT COUNT(*) n FROM muneo_draws').first()).n);
 },
 // Read only: the game's files are live, records open, and a request without sign-in is refused.
 async live(){
  await assets();const a=await call('/api/muneo');assert.equal(a.status,200);assert.equal((await call('/api/muneo',{body:{}})).status,401);const b=await call('/api/muneo');assert.equal(b.data.revision,a.data.revision);
  console.log('PASS: 무너 월드 live on '+TARGET+' · records '+b.data.draws.length+' · current members '+((await call('/api/carriage/vip')).data.members||[]).filter(m=>m.current).length+' · draw without sign-in refused');
 },
 async members(){console.log('Staging current members now: '+((await call('/api/carriage/vip')).data.members||[]).filter(m=>m.current).length);},
};
assert(DB,'unknown target');actions[process.argv[2]]().catch(e=>{console.error('FAIL: '+e.message);process.exitCode=1;});
