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
assert.ok(c.includes('<size=120%><color=#8877B8>비약쟁탈전</color></size>'));// 2026-12-09 user decision: MSK and UTC go on their own (slightly smaller) line under the Korean time so the line does not overflow
assert.ok(c.includes('\n20:00\n<size=85%>(MSK 14:00 · UTC 11:00)</size>'),'Korean time, then MSK and UTC on the next line (100% size needs no tag)');
assert.ok(c.includes('<link=500&500&248><color=#0066CC><u>248서버</u></color></link> <link=500&500&249><color=#0066CC><u>249서버</u></color></link>'));
assert.ok(!c.includes('200&300'),'the coordinates are 500,500');assert.equal(lines[lines.length-1],'</align>');
n.utc=false;assert.ok(ns.code(n).includes('\n20:00\n')&&!ns.code(n).includes('MSK'));
n.items[0].align='left';assert.ok(ns.code(n).includes('</align><align=left>'),'an item may have its own alignment');
n.sortByTime=true;n.items=[{name:'B',time:'21:00',servers:[],color:'#111111',desc:''},{name:'A',time:'19:00',servers:[],color:'#111111',desc:''}];assert.ok(ns.code(n).indexOf('>A<')<ns.code(n).indexOf('>B<'),'sorted by start time');
assert.equal(ns.LIMIT,1000);
const js0=fs.readFileSync('public/notice-studio.js','utf8');assert.ok(js0.includes("MINS=['00','10','20','30','40','50']")&&!js0.includes('type="time"'),'hours and 10-minute steps are chosen from lists');
// 3) Wiring: loaded on the page, no site data read or written
const html=fs.readFileSync('public/legacy.html','utf8'),js=fs.readFileSync('public/notice-studio.js','utf8');
assert.match(html,/<script src="\/notice-studio\.js\?v=\d+" defer><\/script>/);assert.ok(!/sharedRequest|fetch\(|saveState/.test(js),'no site data is read or written');
// 3b) 2026-12-09 user decision: a notice date (Korean date). The title is followed by the date and weekday; MSK/UTC in brackets get
//     their own date and weekday only when they fall on another day (no daylight saving: KST, MSK since 2011 and UTC are fixed).
assert.equal(ns.dayLabel('2026-12-10'),'12/10(목)');
assert.equal(ns.timeText('03:00',true,'2026-12-10'),'03:00 (MSK 12/9(수) 21:00 · UTC 12/9(수) 18:00)','early morning in Korea is the day before in MSK and UTC');
assert.equal(ns.timeText('08:30',true,'2026-12-10'),'08:30 (MSK 02:30 · UTC 12/9(수) 23:30)','only UTC is still the day before');
assert.equal(ns.timeText('20:00',true,'2026-12-10'),'20:00 (MSK 14:00 · UTC 11:00)','the same day shows times only');
assert.equal(ns.timeText('03:00',true,'2027-01-01'),'03:00 (MSK 12/31(목) 21:00 · UTC 12/31(목) 18:00)','across the year end');
assert.equal(ns.timeText('03:00',true,''),'03:00 (MSK 전날 21:00 · UTC 전날 18:00)','without a date only "전날" is shown');
{const d=ns.blank();assert.match(d.date,/^\d{4}-\d{2}-\d{2}$/,'today (Korean date) by default');d.date='2026-12-10';d.items=ns.parse('치즈 03:00');const L=ns.code(d).split('\n');assert.equal(L[1],'12/10(목)');
 d.date='';assert.ok(!ns.code(d).includes('(목)'),'no date line without a date');}
// 3c) 2026-12-09 user decision: empty fields leave no tags behind and default formats (size 100%, letter spacing 0) are not written,
//     so the 1000-character notice box is not used up. (Expectations above changed from '<size=100%>…</size>' to the bare text for this.)
{const e=ns.blank();e.title='  ';e.date='';e.items=[{name:'따봉서버',desc:'',time:'',servers:['289'],color:'#328F8A'},{name:'',desc:'',time:'',servers:[],color:'#111111'}];const c2=ns.code(e);
 assert.equal(c2,'<align=center><size=120%><color=#328F8A>따봉서버</color></size>\n<size=50%> </size>\n<link=500&500&289><color=#0066CC><u>289서버</u></color></link>\n</align>','no empty title line, no empty item');
 e.design.spacing=0;e.title='제목';assert.ok(!ns.code(e).includes('cspace'),'no letter-spacing tag at 0');e.items=[];e.title='';assert.equal(ns.code(e),'','nothing to paste when everything is empty');}
// 3d) 2026-12-09 user decision: a "공지에 시간 넣기" checkbox per item; unchecked keeps the chosen time but leaves it out of the notice
{const t=ns.blank();t.title='';t.date='2026-12-10';t.items=ns.parse('비약쟁탈전 20:00');assert.ok(ns.code(t).includes('\n20:00\n'));
 t.items[0].showTime=false;const c3=ns.code(t);assert.ok(!c3.includes('20:00')&&!c3.includes('MSK'),'the time is left out');assert.equal(t.items[0].time,'20:00','the chosen time is kept');
 t.items[0].name='';assert.ok(!ns.code(t).includes('<color=#8877B8>'),'an item with only a hidden time is dropped');
 assert.ok(js0.includes('data-t="show"')&&js0.includes('공지에 시간 넣기'));}
// 3e) 2026-12-09 user decision: 따봉 비밀퀘스트 서버 rotate every day A(289·294·300·304) → B(290·291·292) → C(298·299·303) → A …
// 2026-12-11 user decision: 302 joins group B (290·291·292·302).
//     regardless of the month (the notice writer's 3n labels were only names); 2026-12-09 is C; in the game the day changes at 11:00 KST,
//     but the notice is written ahead, so it moves to the next day at KST midnight (user decision, replacing an 11:00 cut the same day);
//     the tab writes today's notice automatically (one day per notice, as the user posts it) in the format the guild's notice writer used.
//     (An earlier draft the same day used day-of-month mod 3 with a January warning; the user then explained it is one continuous rotation.)
{assert.deepEqual(ns.ttabongServers('2026-12-09'),['298','299','303']);assert.deepEqual(ns.ttabongServers('2026-12-10'),['289','294','300','304']);
 assert.deepEqual(ns.ttabongServers('2026-12-11'),['290','291','292','302']);assert.deepEqual(ns.ttabongServers('2026-12-12'),['298','299','303']);
 assert.deepEqual(ns.ttabongServers('2026-12-08'),['290','291','292','302'],'days before the anchor rotate backwards');
 assert.equal(ns.ttabongGroup('2026-12-31'),0);assert.equal(ns.ttabongGroup('2027-01-01'),1,'the rotation continues across the month end');
 assert.equal(ns.ttabongDay(Date.parse('2026-12-09T14:59:00Z')),'2026-12-09','23:59 KST is still the day');
 assert.equal(ns.ttabongDay(Date.parse('2026-12-09T15:00:00Z')),'2026-12-10','KST midnight writes the next day');
 // 2026-12-11 user decision: the servers go on one line side by side with a gap (one per line was cramped and made the notice long)
 assert.equal(ns.ttabongCode('2026-12-12',1),'<align=center>토요일 <color=#328F8A>따봉 비밀 퀘스트 서버</color>\n\n<link=500&500&298><color=#0066CC><u>298서버</u></color></link>    <link=500&500&299><color=#0066CC><u>299서버</u></color></link>    <link=500&500&303><color=#0066CC><u>303서버</u></color></link>\n↑원하는 서버를 누르면 이동됩니다↑\n</align>');
 assert.equal(ns.ttabongCode('2026-12-10').split('\n').length,5,'four servers still on one line');
 assert.equal(ns.ttabongCode('2026-12-12'),ns.ttabongCode('2026-12-12',1),'one day by default');assert.ok(!ns.ttabongCode('2026-12-10').includes('금요일'));
 assert.equal(ns.ttabongCode(''),'');assert.ok(js0.includes('<option value="ttabong">따봉 서버 공지</option>')&&js0.includes("$('nsTbDate').value=ttabongDay()"),'opening the tab writes from the current day');}
// 3f) 2026-12-09 user decision: template auto-fill slots — {날짜} {요일} {시간 HH:MM} (KST·MSK·UTC lines) {따봉} — and a preview that shows
//     both tag styles the guild's notice writer uses (<b> <color=…> and [b] [color=…]) without running any HTML.
{const at=Date.parse('2026-12-09T05:00:00Z'),x=ns.expand('{날짜} {요일}\n{시간 22:00}\n{따봉}\n{모름}',at);
 assert.ok(x.startsWith('12/9(수) 수요일\n- KST 22:00\n- MSK 16:00\n- UTC 13:00\n수요일 <color=#328F8A>따봉 비밀 퀘스트 서버</color>')&&x.includes('298서버</u></color></link>    <link=500&500&299>')&&x.endsWith('{모름}'),x);
 assert.ok(ns.expand('{시간 1:30}',at).includes('MSK 12/8(화) 19:30'),'an earlier day is dated');
 const h=ns.rich('<align=center>[color=blue]파랑[/color] <b>굵게</b> [b]굵게[/b] <script>x</script>');
 assert.ok(h.includes('text-align:center')&&h.includes('<span style="color:blue">파랑</span>')&&(h.match(/<b>/g)||[]).length===2&&h.includes('&lt;script&gt;')&&!h.includes('<script>'));
 assert.ok(js0.includes("TPL()?'<option value=\"tpl\">"),'the template kind is only on the public page');}
// 3g) 2026-12-09 user decision: the template page's buttons must stand out — a 로그인 button beside the card title that opens a centred
//     login window, a big '고치기 · 새로 저장' button, a highlighted guide that names and 묶음 can be chosen freely, red-bordered fields.
{const tp=fs.readFileSync('public/notice-templates.js','utf8'),css=fs.readFileSync('public/ops-theme.css','utf8');
 assert.ok(js0.includes('id="nsTplAccount"')&&tp.includes('id="nsTplLoginOpen"')&&tp.includes("className='ns-modal'")&&tp.includes('id="nsTplEditOpen"')&&tp.includes('class="ns-guide"'));
 assert.ok(tp.includes('autocomplete="username"')&&tp.includes('autocomplete="current-password"'),'phones can offer to save and fill the password');
 assert.ok(!tp.includes('confirm(')&&tp.includes('한 번 더 누르세요'),'deleting is confirmed on the page (phone and in-app browsers may block confirm windows)');
 assert.ok(tp.indexOf('for="nsTplFolderIn"')<tp.indexOf('for="nsTplTitle"'),'묶음 comes before 템플릿 이름, the same order as the pickers above');
 assert.ok(/\.ns-tpl-edit input,\.ns-tpl-edit textarea\{border:2px solid #E11D48/.test(css),'red borders on the edit fields');}
// 4) 2026-12-09 user decision: its own page anyone can open without the admin password; the button to the guild management goes to
//    관리설정 (#settings), which asks for the admin password as before. The page loads no site data.
const page=fs.readFileSync('public/notice.html','utf8');
assert.ok(page.includes('<div id="noticeStandalone"></div>')&&/<script src="\/notice-studio\.js\?v=\d+" defer><\/script>/.test(page));
assert.ok(page.includes('href="/legacy.html#settings"'),'the link to the guild management asks for the admin password');
assert.ok(!/sharedRequest|fetch\(|\/api\//.test(page),'the page itself reads no site data (since 2026-12-09 its template list reads only /api/notice through notice-templates.js)');assert.ok(js.includes("standalone=$('noticeStandalone')"));
// 2026-12-21 user request: the public notice page also offers the guild carriage rotation/VIP notice. It borrows the admin page's
// own calculation through a hidden /legacy.html?embed=notice window (no second copy of the rules), and that window makes no
// back-button history and no growth view.
assert.ok(/<script src="\/carriage-notice-remote\.js\?v=\d+" defer><\/script><script src="\/notice-studio\.js\?v=\d+" defer><\/script>/.test(page),'the remote calculation loads before the notice studio');
const remote=fs.readFileSync('public/carriage-notice-remote.js','utf8');assert.ok(remote.includes("'/legacy.html?embed=notice'")&&/inner\.build\(\)/.test(remote)&&!/method:'POST'|sharedWrite|fetch\(/.test(remote),'reads through the admin page calculation only');
assert.ok(/root\.carriageNotice=\{\.\.\.api,build,ready\}/.test(fs.readFileSync('public/carriage-notice.js','utf8')),'the admin calculation reports when the shared data is loaded');
const legacy=fs.readFileSync('public/legacy.html','utf8');assert.ok(/const OPS_EMBED=new URLSearchParams\(location\.search\)\.get\('embed'\)==='notice';/.test(legacy)&&legacy.includes('if(!OPS_EMBED){initGrowthFrame();initAppHistory();}'),'the hidden window adds no history');
console.log('PASS: 길드 공지 만들기 builds the game notice code (server links at 500,500), parses one item per line, sorts and shows UTC');
