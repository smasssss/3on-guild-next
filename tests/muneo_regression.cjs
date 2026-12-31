/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-31 user request: 니니의 무너 월드 in the 추첨 게임 tab. The server picks the winner with secure randomness and stores it first;
// admins only; 2-60 current members; redraws add a row with a reason and keep the old one; only the new table muneo_draws is written.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const f=require('./vip-fixture.cjs')();
f.addSnapshot('new');const people=Array.from({length:70},(_,i)=>['m'+i,i===1?'길드원0':'길드원'+i]);
for(const [id,n]of people){f.seedMember(id,n,id);f.observe('new',id,n);}f.confirm('new');
f.sql.prepare("UPDATE growth_external_ids SET departed_at=1 WHERE member_id='m69'").run();
const route=f.load('app/api/muneo/route.ts'),store=f.load('lib/store.ts'),lib=f.load('lib/muneo.ts');
const origin='http://localhost:8790',token='e'.repeat(64);let n=0;
const post=(over={},auth=true,from=origin)=>route.POST(new Request(origin+'/api/muneo',{method:'POST',headers:{Origin:from,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({requestId:String(++n).padStart(32,'0'),revision:0,mode:'duel',duration:60,prize:'마차장',memberIds:['m0','m1','m2'],...over})}));
const rows=()=>f.sql.prepare('SELECT * FROM muneo_draws ORDER BY seq').all();
const others=()=>JSON.stringify(f.sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT IN('muneo_draws','credentials') ORDER BY name").all().map(t=>[t.name,f.sql.prepare('SELECT * FROM "'+t.name+'"').all()]));
(async()=>{
 const before=others();
 // 1) Only a signed-in admin of this site can draw
 let r=await post({},false);assert.equal(r.status,401);r=await post({},true);assert.equal(r.status,401,'an unknown token is refused');r=await post({},true,'https://evil.example');assert.equal(r.status,403);assert.equal(rows().length,0);
 f.sql.prepare('INSERT INTO credentials VALUES(?,?,?,?,?)').run(await store.hash(token),'password-session-v1','admin',await store.hash(f.env.ADMIN_PASSWORD_HASH),Date.now()+86400000);
 // 2) Bad requests store nothing
 for(const [over,why]of [[{memberIds:['m0']},/인원/],[{memberIds:people.slice(0,61).map(p=>p[0])},/60명/],[{memberIds:['m0','m0']},/명단/],[{memberIds:['m0','m69']},/현역/],[{memberIds:['m0','nobody']},/현역/],[{mode:'x'},/게임/],[{duration:10},/시간/],[{prize:'  '},/상품/],[{prize:'x'.repeat(61)},/상품/],[{requestId:'x'},/요청/],[{redrawOf:1,reason:' '},/사유/]]){
  r=await post(over);assert.equal(r.status,400,JSON.stringify(over).slice(0,60));assert.match((await r.json()).error,why);}
 assert.equal(rows().length,0);
 // 3) Rapid double clicks: the same request, or two requests at once, store one draw
 const same='a'.repeat(32),[a,b]=await Promise.all([post({requestId:same}),post({requestId:same})]);assert.equal(a.status,200);assert.equal(b.status,200);
 const A=await a.json(),B=await b.json();assert.deepEqual(A.draw,B.draw,'the same request always gets the same winner');assert.equal(rows().length,1);
 assert.deepEqual(A.draw.participants.map(p=>p.name),['길드원0','길드원0 (2)','길드원2'],'names come from the server roster; equal nicknames are told apart');assert(['m0','m1','m2'].includes(A.draw.winner.memberId));assert.equal(A.draw.actor,'admin');assert.equal(A.draw.prize,'마차장');assert(A.draw.at);
 const many=await Promise.all(Array.from({length:8},()=>post({revision:1})));assert.deepEqual(many.map(x=>x.status).sort(),[200,409,409,409,409,409,409,409]);assert.equal(rows().length,2);
 assert.equal((await post({revision:0})).status,409,'a screen that has not seen the latest draw is refused');
 // 4) Redraw: a new row with the reason, the old row unchanged, and only once per record
 const old=JSON.stringify(rows());r=await post({revision:2,redrawOf:1,reason:'당첨자 불참'});assert.equal(r.status,200);let body=await r.json();assert.equal(body.draw.redrawOf,1);assert.equal(body.draw.reason,'당첨자 불참');
 assert.equal(JSON.stringify(rows().slice(0,2)),old);assert.equal((await post({revision:3,redrawOf:1,reason:'또'})).status,409);assert.equal((await post({revision:3,redrawOf:99,reason:'없음'})).status,404);assert.equal(rows().length,3);
 // 5) Anyone can read; who ran it is shown to admins only
 body=await(await route.GET(new Request(origin+'/api/muneo'))).json();assert.equal(body.revision,3);assert.equal(body.draws.length,3);assert(!('actor'in body.draws[0]));
 body=await(await route.GET(new Request(origin+'/api/muneo',{headers:{Authorization:'Bearer '+token}}))).json();assert.equal(body.draws[0].actor,'admin');
 assert.equal(others(),before,'no existing table is touched');
 const source=fs.readFileSync('app/api/muneo/route.ts','utf8')+fs.readFileSync('lib/muneo.ts','utf8');assert.doesNotMatch(source,/\b(UPDATE|DELETE|DROP)\b|Math\.random/);
 // 6) Secure pick: even, and the uneven tail of the range is thrown away
 const count=Array(7).fill(0);for(let i=0;i<70000;i++)count[lib.secureIndex(7)]++;for(const c of count)assert(Math.abs(c-10000)<600,String(count));
 const feed=[4294967295,4294967292,5];assert.equal(lib.secureIndex(7,x=>{x[0]=feed.shift();return x;}),5);
 // 7) The original show always ends with the stored winner: every game, 2 to 60 people
 const node=()=>new Proxy(function(){},{get:(t,k)=>k in t?t[k]:k==='children'?[]:k===Symbol.toPrimitive?()=>'':k==='value'?'':node(),set:(t,k,v)=>{t[k]=v;return true;},apply:()=>node()});
 const src=fs.readFileSync('public/muneo/world.js','utf8'),cut=src.lastIndexOf('makeSprites();buildMenu();');assert(cut>0);
 const els={},c=vm.createContext({console,crypto,location:{origin},performance:{now:()=>0},localStorage:{getItem:()=>null,setItem(){}},matchMedia:()=>({matches:c.narrow}),devicePixelRatio:1,setTimeout(){},clearTimeout(){},requestAnimationFrame(){},narrow:false,
  document:{getElementById:id=>els[id]??=node(),createElement:()=>node(),querySelectorAll:()=>[],addEventListener(){},body:node()}});
 c.window=c;c.parent={postMessage(){}};c.addEventListener=()=>{};
 for(const file of ['rules','link','scenes'])vm.runInContext(fs.readFileSync('public/muneo/'+file+'.js','utf8'),c);
 // Play one stored draw to the end without the clock: run its events in order, as update() does.
 vm.runInContext(src.slice(0,cut)+`globalThis.show=d=>{W=narrow?540:1000;H=narrow?760:650;play(d);if(state!=='countdown')throw Error('not started');state='running';if(race){finish(race.winner)}else for(const ev of events){for(let i=0;i<3;i++)burst(1,1,'#fff');warning(ev);resolve(ev,0);if(state==='finished')break}return state==='finished'&&result.name};globalThis.modes=MODES.map(m=>m.id)})();`,c);
 assert.deepEqual([...c.modes].sort(),[...lib.MUNEO_MODES].sort());const ui={exports:{}};new Function('module',fs.readFileSync('public/muneo-draw.js','utf8'))(ui);assert.deepEqual(Object.keys(ui.exports.GAMES).sort(),[...lib.MUNEO_MODES].sort());
 let shown=0;for(const mode of lib.MUNEO_MODES)for(const size of [2,3,17,60])for(let k=0;k<4;k++){
  c.narrow=k%2===1;const participants=Array.from({length:size},(_,i)=>({memberId:'x'+i,name:'사람'+i})),winner=participants[(k*13+size-1)%size],draw={mode,duration:[30,45,60,90][k],prize:'상품',participants,winner,seed:lib.secureIndex(0x100000000).toString(16).padStart(8,'0')};
  assert.equal(c.show(draw),winner.name,mode+' '+size+' '+draw.seed);shown++;}
 assert.equal(shown,208);
 // 8) Original rules, arenas and design are byte-identical; nothing is sent outside; the game is wired into the tab
 const hash=x=>require('node:crypto').createHash('sha256').update(fs.readFileSync('public/muneo/'+x)).digest('hex');
 assert.equal(hash('rules.js'),'fea0b8bdaf61c3fd379161c89f0e82a64a45278cf383573a56f12e9c1c00e492');assert.equal(hash('scenes.js'),'c0e69050fb8848b2fb5e708db2f34f0a8dbbe3ff65fb9d57b7ce509491abce21');assert.equal(hash('style.css'),'da437f5c3f6e8d53b33e6f7e6050f46fcb65ca2062ec7af3f9deef8703174599');
 for(const x of ['world.js','link.js','rules.js','scenes.js','play.html','3on.css'])assert.doesNotMatch(fs.readFileSync('public/muneo/'+x,'utf8'),/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|https?:\/\/|eval\(/,x);
 assert.match(fs.readFileSync('public/legacy.html','utf8'),/<script src="\/race-game\.js\?v=\d+" defer><\/script><script src="\/muneo-draw\.js\?v=\d+" defer><\/script>/);
 console.log('PASS: 무너 월드 — admin-only secure server draw stored first, one draw per click storm, 2-60 current members, redraw keeps the old record with a reason, 208 shows end with the stored winner, no other table touched');
})().catch(e=>{console.error(e);process.exitCode=1;});
