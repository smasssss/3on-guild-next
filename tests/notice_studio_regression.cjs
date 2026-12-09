/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-09 user request: a "길드 공지 만들기" card in 관리설정 that builds the game's notice text (the game's tags <align> <size>
// <cspace> <color> <link> <u>). Server numbers become in-game links with the coordinates the user asked for: 500,500 (not 200,300).
// Written for this site; it reads and changes no site data.
const assert=require('node:assert/strict'),fs=require('node:fs');
const m={exports:{}};new Function('module',fs.readFileSync('public/notice-studio.js','utf8'))(m);const ns=m.exports;
// 1) One line per item: the first HH:MM is the time, 3-digit numbers after 비밀퀘스트 are servers, 치즈 defaults to 19:00
// 2026-12-09: minutes are chosen in 10-minute steps, so a typed time is rounded down (9:35 → 09:30)
const items=ns.parse('치즈\n비약쟁탈전 20:00\n\n비밀퀘스트 248 249\n좀비포위전 9:35 집결');
assert.deepEqual(items.map(i=>[i.name,i.time,i.servers,i.color]),[['치즈','19:00',[],'#FF4D6D'],['비약쟁탈전','20:00',[],'#8877B8'],['비밀퀘스트 약탈','',['248','249'],'#328F8A'],['좀비포위전 집결','09:30',[],'#328F8A']]);
assert.equal(ns.utcOf('20:00'),'11:00');assert.equal(ns.utcOf('05:30'),'20:30','Korean time minus 9 hours');assert.equal(ns.mskOf('20:00'),'14:00');assert.equal(ns.mskOf('03:10'),'21:10','Moscow time is Korean time minus 6 hours');assert.equal(ns.snap('7:59'),'07:50');
assert.deepEqual(ns.serverList('248, 249 12 1000 250'),['248','249','250'],'only 3-digit server numbers');
// 2) The game code: title line, items, server links at 500,500, closing tag; angle brackets in typed text cannot break the tags
const n=ns.blank();n.items=ns.parse('비약쟁탈전 20:00\n비밀퀘스트 248 249');n.title='오늘<b>의 일정';
const c=ns.code(n),lines=c.split('\n');
assert.equal(lines[0],'<align=center><size=120%><cspace=2px><color=#30343B>오늘b의 일정</color></cspace></size>');
assert.ok(c.includes('<size=120%><color=#8877B8>비약쟁탈전</color></size>'));assert.ok(c.includes('<size=100%>20:00 (MSK 14:00, UTC 11:00)</size>'),'Korean time with MSK and UTC in brackets (2026-12-09 user decision)');
assert.ok(c.includes('<link=500&500&248><color=#0066CC><u>248서버</u></color></link> <link=500&500&249><color=#0066CC><u>249서버</u></color></link>'));
assert.ok(!c.includes('200&300'),'the coordinates are 500,500');assert.equal(lines[lines.length-1],'</align>');
n.utc=false;assert.ok(ns.code(n).includes('<size=100%>20:00</size>'));
n.items[0].align='left';assert.ok(ns.code(n).includes('</align><align=left>'),'an item may have its own alignment');
n.sortByTime=true;n.items=[{name:'B',time:'21:00',servers:[],color:'#111111',desc:''},{name:'A',time:'19:00',servers:[],color:'#111111',desc:''}];assert.ok(ns.code(n).indexOf('>A<')<ns.code(n).indexOf('>B<'),'sorted by start time');
assert.equal(ns.LIMIT,1000);
const js0=fs.readFileSync('public/notice-studio.js','utf8');assert.ok(js0.includes("MINS=['00','10','20','30','40','50']")&&!js0.includes('type="time"'),'hours and 10-minute steps are chosen from lists');
// 3) Wiring: loaded on the page, no site data read or written
const html=fs.readFileSync('public/legacy.html','utf8'),js=fs.readFileSync('public/notice-studio.js','utf8');
assert.match(html,/<script src="\/notice-studio\.js\?v=\d+" defer><\/script>/);assert.ok(!/sharedRequest|fetch\(|saveState/.test(js),'no site data is read or written');
// 4) 2026-12-09 user decision: its own page anyone can open without the admin password; the button to the guild management goes to
//    관리설정 (#settings), which asks for the admin password as before. The page loads no site data.
const page=fs.readFileSync('public/notice.html','utf8');
assert.ok(page.includes('<div id="noticeStandalone"></div>')&&/<script src="\/notice-studio\.js\?v=\d+" defer><\/script>/.test(page));
assert.ok(page.includes('href="/legacy.html#settings"'),'the link to the guild management asks for the admin password');
assert.ok(!/sharedRequest|fetch\(|\/api\//.test(page),'the page reads no site data');assert.ok(js.includes("standalone=$('noticeStandalone')"));
console.log('PASS: 길드 공지 만들기 builds the game notice code (server links at 500,500), parses one item per line, sorts and shows UTC');
