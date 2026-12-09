/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-06 user decision: administrator tools.
// 1) "AI용 지시문 복사": a prompt that carries the current roster, so any administrator can paste it with screenshots into their own AI
//    and get the weekly guild-war points JSON (or 협곡대전 "닉네임 | 투력" lines) back. The site calls no AI itself (no cost); the pasted
//    JSON goes through the existing review before it can be saved.
// 2) "VIP 기록 조정": an administrator changes one member's last-VIP date (baseline) and total count. Only that member's two values in
//    the carriage document change, the document before the change is backed up, and ride records are never touched.
const assert=require('node:assert/strict'),fs=require('node:fs');
const f=require('./vip-fixture.cjs')(),route=f.load('app/api/carriage/adjust/route.ts'),store=f.load('lib/store.ts'),lib=f.load('lib/vip-adjust.ts'),weekly=f.load('lib/vip-weekly.ts');
const origin='http://localhost:8790',token='e'.repeat(64),HYUNE='bef3a272-5cf6-5732-b059-b58c9acd2f0c';
const post=(body,auth=true)=>route.POST(new Request(origin+'/api/carriage/adjust',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}));
const carriage=()=>f.sql.prepare("SELECT revision,payload,actor FROM documents WHERE kind='carriage'").get();
(async()=>{
 // 1) The pure change: only the named member's baseline / extra count changes; the input is not modified
 const base={pointer:0,records:[{id:'r1'}],vipCarry:{a:1},vipBaseline:{x:'2026-11-12'},vipResolution:{y:2}};
 let next=lib.applyVipAdjust(base,'m1','홍길동',{baseline:'2026-11-27'},'2026-12-06');
 assert.deepEqual(next.vipBaseline,{x:'2026-11-12',m1:'2026-11-27'});assert.deepEqual(next.vipResolution,{y:2});assert.deepEqual(next.records,base.records);assert.deepEqual(base.vipBaseline,{x:'2026-11-12'},'the input is not modified');
 next=lib.applyVipAdjust(base,'x','홍길동',{baseline:null,resolution:5},'2026-12-06');assert.deepEqual(next.vipBaseline,{});assert.deepEqual(next.vipResolution,{y:2,'홍길동':5});
 assert.deepEqual(lib.applyVipAdjust(base,'m1','y',{resolution:null},'2026-12-06').vipResolution,{});
 for(const [change,why] of [[{},/바꿀 내용/],[{baseline:'2026-12-07'},/기준일/],[{baseline:'2026-02-30'},/기준일/],[{baseline:'어제'},/기준일/],[{baseline:'2019-12-31'},/기준일/],[{resolution:-1},/횟수/],[{resolution:1.5},/횟수/],[{resolution:10000},/횟수/]])assert.throws(()=>lib.applyVipAdjust(base,'m1','홍길동',change,'2026-12-06'),why,JSON.stringify(change));
 assert.throws(()=>lib.applyVipAdjust(base,'__proto__','홍길동',{resolution:1},'2026-12-06'),/길드원/);assert.equal(lib.kstToday(Date.parse('2026-12-05T15:00:00Z')),'2026-12-06','today is counted in Korean time');
 // 2) The route: admin only, a known member only, one backup per change, every other document and every ride record untouched
 const others=()=>JSON.stringify(f.sql.prepare("SELECT * FROM documents WHERE kind<>'carriage' ORDER BY kind").all()),before=others(),start=carriage(),startData=JSON.parse(start.payload);
 const backups=()=>f.sql.prepare("SELECT count(*) n FROM backups WHERE kind='carriage'").get().n,b0=backups();
 let r=await post({mutation:'a'.repeat(32),memberId:HYUNE,baseline:'2026-11-27'},false);assert.equal(r.status,401,'not an admin');assert.equal(carriage().revision,start.revision);
 f.sql.prepare('INSERT INTO credentials VALUES(?,?,?,?,?)').run(await store.hash(token),'password-session-v1','admin',await store.hash(f.env.ADMIN_PASSWORD_HASH),Date.now()+86400000);
 r=await post({mutation:'a'.repeat(32),memberId:'no-such-member',baseline:'2026-11-27'});assert.equal(r.status,404,'unknown member');
 r=await post({mutation:'a'.repeat(32),memberId:HYUNE,baseline:'2999-01-01'});let body=await r.json();assert.equal(r.status,400);assert.match(body.error,/기준일/);
 r=await post({mutation:'a'.repeat(32),memberId:HYUNE});assert.equal(r.status,400,'nothing to change');assert.equal(carriage().revision,start.revision);assert.equal(backups(),b0);
 r=await post({mutation:'a'.repeat(32),memberId:HYUNE,baseline:'2026-11-27',resolution:3});body=await r.json();assert.equal(r.status,200,JSON.stringify(body));assert.equal(body.canonical,'HyunE');
 let now=carriage(),data=JSON.parse(now.payload);assert.equal(now.revision,start.revision+1);assert.equal(now.actor,'admin');assert.equal(data.vipBaseline[HYUNE],'2026-11-27');assert.equal(data.vipResolution.HyunE,3);
 assert.deepEqual(data.records,startData.records,'ride records are untouched');assert.deepEqual(data.vipCarry,startData.vipCarry);assert.equal(data.pointer,startData.pointer);
 assert.equal(backups(),b0+1,'the document before the change is backed up');assert.equal(f.sql.prepare("SELECT payload FROM backups WHERE mutation=?").get('a'.repeat(32)).payload,start.payload);
 r=await post({mutation:'a'.repeat(32),memberId:HYUNE,baseline:'2026-11-27',resolution:3});body=await r.json();assert.equal(body.duplicate,true,'the same request is applied once');assert.equal(carriage().revision,start.revision+1);
 // A normal save cannot change or drop the baseline; this route is the one place that can (change, then remove)
 const kept={records:[],vipBaseline:{[HYUNE]:'2020-01-01'}};weekly.protectExclusions(data,kept);assert.equal(kept.vipBaseline[HYUNE],'2026-11-27','a normal save keeps the stored baseline');
 r=await post({mutation:'b'.repeat(32),memberId:HYUNE,baseline:'2026-12-01'});assert.equal(r.status,200);assert.equal(JSON.parse(carriage().payload).vipBaseline[HYUNE],'2026-12-01');
 r=await post({mutation:'c'.repeat(32),memberId:HYUNE,baseline:null,resolution:null});assert.equal(r.status,200);data=JSON.parse(carriage().payload);assert.equal(data.vipBaseline[HYUNE],undefined);assert.equal(data.vipResolution.HyunE,undefined);
 assert.deepEqual(data.records,startData.records);assert.equal(others(),before,'no other document is touched');assert.equal(backups(),b0+3);
 // 3) The prompts carry the current roster and the exact output shape the site accepts
 const m={exports:{}};new Function('module',fs.readFileSync('public/ops-admin-tools.js','utf8'))(m);const ui=m.exports;
 const members=[{memberId:'id-1',nickname:'llllllliii³ᴼᴺ'},{memberId:'id-2',nickname:'화나'}],sat=Date.parse('2026-12-05T03:00:00Z'),wed=Date.parse('2026-12-09T03:00:00Z');
 assert.deepEqual(ui.weeklyDates(sat),{providedOn:'2026-12-05',appliesOn:'2026-12-07'});assert.deepEqual(ui.weeklyDates(wed),{providedOn:'2026-12-05',appliesOn:'2026-12-07'},'the most recent Saturday and the Monday after it');
 const wp=ui.weeklyPrompt(members,sat);for(const s of ['id-1 | llllllliii³ᴼᴺ','id-2 | 화나','"providedOn":"2026-12-05","appliesOn":"2026-12-07","coverage":"partial"','"memberId"','"nickname"','"points"','[확인 필요]','2명 · 2026-12-05 12:00 기준'])assert.ok(wp.includes(s),s);
 const cp=ui.canyonPrompt(members,sat);for(const s of ['llllllliii³ᴼᴺ','화나','닉네임 | 투력','[확인 필요]'])assert.ok(cp.includes(s),s);assert.ok(!cp.includes('id-1'),'the 협곡대전 prompt needs nicknames only');
 // The JSON an AI returns (with a code fence and extra words) passes the same shape the existing review reads
 const answer='정리했습니다.\n```json\n{"providedOn":"2026-12-05","appliesOn":"2026-12-07","coverage":"partial","rows":[{"memberId":"id-2","nickname":"화나","points":61234567}]}\n```\n[확인 필요] 없음';
 assert.deepEqual(JSON.parse(ui.extractJson(answer)).rows,[{memberId:'id-2',nickname:'화나',points:61234567}]);assert.equal(ui.extractJson('JSON 없음'),'');
 assert.equal(ui.extraFor(5,2,true),2);assert.equal(ui.extraFor(1,2,false),-1,'the total cannot go below the ride records');
 // 3b) 2026-12-09 user request: warn before saving when an AI shifted a row (a score read from another line) or skipped people.
 assert.ok(wp.includes('"rank":1,"memberId"')&&wp.includes('순위 번호를 "rank"로'),'the prompt asks for the screenshot rank on every row');
 const R=(rank,nickname,points)=>({rank,memberId:'x'+rank,nickname,points});
 assert.deepEqual(ui.rankWarnings([R(1,'a',300),R(2,'b',200),R(3,'c',100)]),[],'a clean list has no warning');
 let w=ui.rankWarnings([R(75,'포세이돈',15540278),R(76,'Natasha21',13873390),R(85,'문도치즈',11052037),R(78,'Marflrs',10258119),R(84,'야옹이고정',6060461)]);
 assert.ok(w.some(x=>x.includes('84위 야옹이고정')&&x.includes('85위 문도치즈')),'a score shifted from another line breaks the rank order');assert.ok(w.some(x=>x.includes(', 77, 79, 80, 81, 82, 83위')),'missing ranks are listed');
 w=ui.rankWarnings([R(1,'a',300),R(1,'b',200)]);assert.ok(w.some(x=>x.includes('1위가 두 번')));
 assert.deepEqual(ui.rankWarnings([{nickname:'a',points:1},{nickname:'b',points:2}]).length,1,'without ranks the given order is checked');
 assert.deepEqual(ui.rankWarnings(null),[]);
 // 4) Wiring: loaded after the other scripts; the pasted JSON is handed to the existing review; saving goes through the adjust route
 const html=fs.readFileSync('public/legacy.html','utf8'),js=fs.readFileSync('public/ops-admin-tools.js','utf8');
 assert.match(html,/<script src="\/kvk\.js\?v=\d+" defer><\/script><script src="\/ops-admin-tools\.js\?v=\d+" defer><\/script><\/body>/);
 assert.match(js,/await reviewVipSnapshot\(event\)/);assert.match(js,/file\.onchange=event=>reviewWithWarnings\(event\)/);assert.match(js,/reviewWithWarnings\(\{target:\{files:\[new File/);assert.match(js,/sharedRequest\('\/api\/carriage\/adjust',\{method:'POST'/);assert.match(js,/ensureAdmin/);assert.ok(!/fetch\(|api\.openai|anthropic/.test(js),'the site itself calls no AI');
 for(const id of ['vipWeeklyPrompt','vipWeeklyPaste','vipWeeklyPasteReview','canyonPrompt','vipAdjustCard','vipAdjustMember','vipAdjustDate','vipAdjustCount','vipAdjustSave','vipAdjustClear'])assert.ok(js.includes(id),id);
 assert.ok(html.includes('id="canyonWeekFields"')&&fs.readFileSync('public/carriage-vip.js','utf8').includes("panel.id='vipWeeklyPanel'"),'the cards the tools attach to exist');
 console.log('PASS: admin tools — VIP adjustment changes only one member with a backup (admin only), prompts carry the roster and the accepted JSON shape, pasted JSON uses the existing review');
})().catch(e=>{console.error(e);process.exitCode=1;});
