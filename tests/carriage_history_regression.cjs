/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-26 user request "복구하는 기능 한번 손좀 봐줘": 마차관리 > 최근 변경 내역 · 되돌리기.
// 1) Each carriage save is shown in plain words (added/deleted/edited rides, next driver order, VIP maps).
// 2) /api/carriage/restore puts the carriage document back to one chosen automatic backup: admin only, the current record is
//    backed up first, a stale revision changes nothing, a repeated request runs once, and no other document is touched.
const assert=require('node:assert/strict'),fs=require('node:fs');
const f=require('./vip-fixture.cjs')(),route=f.load('app/api/carriage/restore/route.ts'),store=f.load('lib/store.ts');
require('../public/carriage-history.js');const {describe,timeline}=globalThis.carriageHistory;
const origin='http://localhost:8790',token='c'.repeat(64);
const post=(body,auth=true)=>route.POST(new Request(origin+'/api/carriage/restore',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}));
const doc=kind=>f.sql.prepare('SELECT revision,payload,actor FROM documents WHERE kind=?').get(kind);
const ride=(id,date,leader,vip)=>({id,date,weekKey:'2026-12-21',type:'base',leader,vip});
const good={pointer:4,records:[ride('a','2026-12-22','테스트갑','테스트VIP')],vipCarry:{}};
const bad={pointer:6,records:[ride('a','2026-12-22','테스트갑','테스트다른VIP'),ride('b','2026-12-24','테스트을','')],vipCarry:{x:1}};
(async()=>{
 // plain-words summary
 const lines=describe(good,bad);
 assert.ok(lines.includes('다음 기본 마차장 순서가 바뀜 (5번째 → 7번째)'));
 assert.ok(lines.some(l=>l.startsWith('운행 기록 추가: 2026-12-24 · 기본 운행 · 마차장 테스트을 · VIP 없음')));
 assert.ok(lines.some(l=>l.startsWith('운행 기록 수정: ')&&l.includes('VIP 테스트VIP')&&l.includes('VIP 테스트다른VIP')));
 assert.ok(lines.includes('더해 준 VIP 횟수 1명 변경'));
 assert.deepEqual(describe(good,good),['바뀐 내용 없음 (같은 내용으로 다시 저장)']);
 const t=timeline([{id:'m2',revision:2,data:bad},{id:'m1',revision:1,data:good}],{revision:3,data:good});
 assert.deepEqual(t.map(x=>x.changes.length>0),[true,true]);assert.ok(t[1].changes.includes('운행 기록 추가: 2026-12-24 · 기본 운행 · 마차장 테스트을 · VIP 없음'));
 // restore route
 f.sql.prepare('INSERT INTO credentials VALUES(?,?,?,?,?)').run(await store.hash(token),'password-session-v1','admin',await store.hash(f.env.ADMIN_PASSWORD_HASH),Date.now()+86400000);
 f.sql.prepare("INSERT OR REPLACE INTO documents(kind,revision,payload,updated_at,actor,last_mutation) VALUES('carriage',21,?,'2026-12-26T01:54:00Z','administrator','x21')").run(JSON.stringify(bad));
 f.sql.prepare("INSERT INTO backups(mutation,kind,revision,payload,saved_at,actor) VALUES('bk20','carriage',20,?,'2026-12-26T01:39:00Z','administrator')").run(JSON.stringify(good));
 const power=JSON.stringify(doc('power')??null),mutation='1'.repeat(32);
 assert.equal((await post({backupId:'bk20',revision:21,mutation},false)).status,401,'admin only');
 assert.equal((await post({backupId:'nope',revision:21,mutation})).status,404);
 assert.equal((await post({backupId:'bk20',revision:20,mutation})).status,409,'stale revision changes nothing');assert.equal(doc('carriage').revision,21);
 const r=await post({backupId:'bk20',revision:21,mutation});assert.equal(r.status,200);
 assert.equal(doc('carriage').revision,22);assert.deepEqual(JSON.parse(doc('carriage').payload).records.map(x=>x.id),['a']);assert.equal(JSON.parse(doc('carriage').payload).pointer,4);
 assert.deepEqual(JSON.parse(f.sql.prepare('SELECT payload FROM backups WHERE mutation=?').get(mutation).payload),bad,'the record before the restore is kept');
 assert.equal((await (await post({backupId:'bk20',revision:21,mutation})).json()).duplicate,true,'a repeated request runs once');assert.equal(doc('carriage').revision,22);
 assert.equal(JSON.stringify(doc('power')??null),power,'other documents untouched');
 // page wiring
 const page=fs.readFileSync('public/legacy.html','utf8');assert.ok(/<script src="\/carriage-history\.js\?v=\d+" defer><\/script>/.test(page));
 const ui=fs.readFileSync('public/carriage-history.js','utf8');assert.ok(ui.includes("'/api/carriage/restore'")&&ui.includes("'/api/backups?kind=carriage'")&&!ui.includes('sharedWrite'));
 console.log('PASS: carriage history explains each save and restores one backup safely');
})().catch(e=>{console.error(e);process.exitCode=1;});
