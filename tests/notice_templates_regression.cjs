/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-09 user decision: 길드 공지 템플릿 on the public notice page. Each person makes their own ID and password; anyone reads and
// copies, a logged-in person saves, only the maker edits, deletes (to a 7-day trash) and restores. Templates are grouped in freely
// named 묶음; the guild notice writer's Mon–Fri notices start in '요일 공지'. Passwords and login keys are stored only as one-way
// hashes and never sent back. Everything lives in its own document kind 'notice'; no other document is touched.
const assert=require('node:assert/strict');
const f=require('./vip-fixture.cjs')(),route=f.load('app/api/notice/route.ts'),lib=f.load('lib/notice-templates.ts');
const origin='http://localhost:8790';
const call=async(body,token,ip='1.1.1.1')=>{const r=await route.POST(new Request(origin+'/api/notice',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':ip,...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()};};
const get=async token=>(await route.GET(new Request(origin+'/api/notice',{headers:token?{Authorization:'Bearer '+token}:{}}))).json();
(async()=>{
 const others=()=>JSON.stringify(f.sql.prepare("SELECT * FROM documents WHERE kind<>'notice' ORDER BY kind").all()),before=others();
 // 1) Before anything is saved: the Mon–Fri notices are there for everyone, time lines use the auto-fill slot
 let v=await get();assert.equal(v.schema,'3on-notice-v1');assert.deepEqual(v.templates.map(t=>t.title),['월요일','화요일','수요일','목요일','금요일']);
 assert.ok(v.templates.every(t=>t.folder==='요일 공지'&&t.owner==='기본'&&!t.mine));assert.deepEqual(v.folders,['요일 공지','상시 사용']);
 assert.ok(v.templates[0].body.includes('{시간 22:00}')&&v.templates[2].body.includes('{시간 12:00}')&&!v.templates[0].body.includes('서버시간 11:00'),'hand-written times replaced (the writer had them wrong)');
 assert.equal(v.me,null);assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM documents WHERE kind='notice'").get().n,0,'reading writes nothing');
 // 2) Accounts: rules, duplicate, wrong password, hashes only
 assert.equal((await call({action:'signup',id:'a',password:'123456'})).status,400,'ID too short');
 assert.equal((await call({action:'signup',id:'공지쟁이',password:'123'})).status,400,'password too short');
 let r=await call({action:'signup',id:'공지쟁이',password:'secret-1'});assert.equal(r.status,200,JSON.stringify(r.body));const t1=r.body.token;assert.match(t1,/^[a-f0-9]{64}$/);assert.equal(r.body.me,'공지쟁이');
 assert.equal((await call({action:'signup',id:'공지쟁이',password:'other-12'})).status,409,'the ID is taken');
 r=await call({action:'signup',id:'Kiwi',password:'kiwi-pass'});const t2=r.body.token;assert.equal(r.body.me,'Kiwi');
 assert.equal((await call({action:'signup',id:'kiwi',password:'kiwi-pass'})).status,409,'IDs ignore upper/lower case');
 assert.equal((await call({action:'login',id:'공지쟁이',password:'wrong-pw'})).status,401);
 r=await call({action:'login',id:'KIWI',password:'kiwi-pass'});assert.equal(r.status,200);const t2b=r.body.token;assert.notEqual(t2b,t2,'a new key per login');
 const raw=f.sql.prepare("SELECT payload FROM documents WHERE kind='notice'").get().payload;
 assert.ok(!raw.includes('secret-1')&&!raw.includes('kiwi-pass')&&!raw.includes(t1)&&!raw.includes(t2),'no password or login key in plain text');
 assert.ok(!JSON.stringify(await get(t1)).match(/salt|hash|sessions/),'hashes are never sent');
 // 3) Templates: save needs login, edit/delete only by the maker, trash and restore
 assert.equal((await call({action:'save',template:{title:'x',body:'y'}})).status,401);
 r=await call({action:'save',template:{title:'토요일',folder:'요일 공지',body:'<b>토요일 공지</b>'}},t1);assert.equal(r.status,200,JSON.stringify(r.body));const mine=r.body.saved;
 v=await get(t1);const saved=v.templates.find(t=>t.id===mine);assert.equal(saved.owner,'공지쟁이');assert.equal(saved.mine,true);
 assert.equal((await get(t2)).templates.find(t=>t.id===mine).mine,false);assert.equal((await get()).templates.find(t=>t.id===mine).mine,false,'anyone reads it');
 r=await call({action:'save',id:mine,template:{title:'토요일',folder:'요일 공지',body:'남이 고침'}},t2);assert.equal(r.status,403,'only the maker edits');
 assert.equal((await call({action:'delete',id:mine},t2)).status,403,'only the maker deletes');
 assert.equal((await call({action:'delete',id:'seed-1'},t1)).status,403,'the starting notices cannot be deleted by a user');
 r=await call({action:'save',id:mine,template:{title:'토요일(수정)',folder:'요일 공지',body:'고침'}},t1);assert.equal(r.status,200);assert.equal((await get()).templates.find(t=>t.id===mine).title,'토요일(수정)');
 r=await call({action:'save',template:{title:'새 묶음 템플릿',folder:'이벤트',body:'이벤트 공지'}},t2);assert.ok(r.body.folders.includes('이벤트'),'a new 묶음 appears when used');
 r=await call({action:'delete',id:mine},t1);assert.equal(r.status,200);assert.ok(!r.body.templates.some(t=>t.id===mine),'gone from the list');assert.equal(r.body.trash[0].id,mine,'in my trash');
 assert.deepEqual((await get(t2)).trash,[],'others do not see my trash');
 r=await call({action:'restore',id:mine},t1);assert.ok(r.body.templates.some(t=>t.id===mine)&&!r.body.trash.length,'restored');
 // trash older than 7 days is cleared on the next save
 const data=JSON.parse(f.sql.prepare("SELECT payload FROM documents WHERE kind='notice'").get().payload);const now=Date.now();
 const tr={...data.templates[0],id:'old',owner:'공지쟁이',deletedAt:new Date(now-8*86400000).toISOString()},tr2={...tr,id:'recent',deletedAt:new Date(now-6*86400000).toISOString()};
 assert.equal(lib.tidy({...data,templates:[tr,tr2]},now).templates.map(t=>t.id).join(),'recent');
 assert.throws(()=>lib.cleanTemplate({title:'',body:'x'}),/이름/);assert.throws(()=>lib.cleanTemplate({title:'a',body:'x'.repeat(3001)}),/내용/);assert.equal(lib.cleanTemplate({title:'a',body:'b'}).folder,'상시 사용');
 // 4) Logout ends only that key; an unknown key is not logged in
 r=await call({action:'logout'},t2b);assert.equal(r.status,200);assert.equal((await get(t2b)).me,null);assert.equal((await get(t2)).me,'Kiwi','the other login still works');
 assert.equal((await call({action:'save',template:{title:'a',body:'b'}},'f'.repeat(64))).status,401);
 // 5) Too many login tries from one place are slowed down, separately from the admin login limit
 for(let i=0;i<10;i++)await call({action:'login',id:'nobody',password:'wrong-pw'},'','9.9.9.9');
 assert.equal((await call({action:'login',id:'Kiwi',password:'kiwi-pass'},'','9.9.9.9')).status,429);
 assert.ok(f.sql.prepare("SELECT COUNT(*) n FROM auth_attempts WHERE scope LIKE 'ip:%'").get().n===0,'the admin login counter is not used');
 // 7) 2026-12-09 user decision: 공지 계정 관리 in the admin page — admins list the IDs and reset a forgotten password (that ID's logins end,
 //    its templates stay); nobody else can, and no password value is ever listed.
 const store=f.load('lib/store.ts'),admin='e'.repeat(64);
 assert.equal((await call({action:'admin-users'},t1)).status,401,'a notice login is not an admin');
 f.sql.prepare('INSERT INTO credentials VALUES(?,?,?,?,?)').run(await store.hash(admin),'password-session-v1','admin',await store.hash(f.env.ADMIN_PASSWORD_HASH),Date.now()+86400000);
 r=await call({action:'admin-users'},admin);assert.equal(r.status,200,JSON.stringify(r.body));assert.deepEqual(r.body.accounts.map(a=>a.id),['공지쟁이','Kiwi']);
 assert.equal(r.body.accounts[0].templates,1);assert.ok(!JSON.stringify(r.body).match(/salt|hash|secret-1/),'no password values');
 assert.equal((await call({action:'admin-reset',id:'nobody',password:'new-pass1'},admin)).status,404);
 r=await call({action:'admin-reset',id:'공지쟁이',password:'new-pass1'},admin);assert.equal(r.status,200);assert.equal(r.body.reset,'공지쟁이');
 assert.equal((await get(t1)).me,null,'old logins end');assert.equal((await call({action:'login',id:'공지쟁이',password:'secret-1'},'','5.5.5.5')).status,401,'old password no longer works');
 r=await call({action:'login',id:'공지쟁이',password:'new-pass1'},'','5.5.5.5');assert.equal(r.status,200);assert.ok(r.body.templates.some(t=>t.id===mine&&t.mine),'templates stay with the ID');
 // 6) Backups are kept for the notice document only; no other document changes
 assert.ok(f.sql.prepare("SELECT COUNT(*) n FROM backups WHERE kind='notice'").get().n>0);assert.equal(others(),before,'no other document is touched');
 console.log('PASS: 길드 공지 템플릿 — admin password reset, own accounts (hashed), anyone reads, maker-only edit/delete, 7-day trash, 묶음, Mon–Fri starting notices');
})().catch(e=>{console.error(e);process.exit(1);});
