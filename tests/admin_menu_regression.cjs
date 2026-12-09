/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-09 user decision: 관리설정 first shows task buttons (a name and one line on what it does) in the order the user chose,
// "길드 공지 만들기" first; a button opens that one setting as a page with "← 관리설정 목록". Every button has its own address
// (legacy.html?admin=<name>#settings). Cards are not removed or moved, only shown or hidden, so their existing wiring stays.
const assert=require('node:assert/strict'),fs=require('node:fs');
const m={exports:{}};new Function('module',fs.readFileSync('public/admin-menu.js','utf8'))(m);const menu=m.exports;
assert.deepEqual(menu.MENU.map(x=>x.label),['길드 공지 만들기','길드전 주간 포인트 입력','자동 수집 상태 확인','자료 백업 · 새로고침','협곡대전 전투력 입력','마차장 명단 편집','마차장 로테이션 설정','VIP 기록 변경','VIP 기준 점수','공지 계정 관리'],'the names and order the user chose (공지 계정 관리 added after them on 2026-12-09)');
assert.ok(menu.MENU.every(x=>x.desc&&x.icon&&/^[a-z-]+$/.test(x.slug)));assert.equal(new Set(menu.MENU.map(x=>x.slug)).size,menu.MENU.length,'every address is different');
const el=(id,title,extra={})=>({id,tagName:'DIV',hasAttribute:a=>!!extra[a],querySelector:()=>title?{textContent:title}:null});
const section={children:[el('adminMenu','관리설정'),el('adminBack',''),el('vipThresholdCard','VIP 기준 점수'),el('settingsGrowthAuto',null),el('','공유 저장소'),el('vipWeeklyPanel','길드전 주간 포인트'),el('settingsRetired','x',{hidden:1}),el('nsCard','길드 공지 만들기'),el('','로테이션 기준 설정'),el('newCard','새 설정')]};
const list=menu.panelsOf(section);
assert.deepEqual(list.map(p=>p.item.label),['길드 공지 만들기','길드전 주간 포인트 입력','자동 수집 상태 확인','자료 백업 · 새로고침','마차장 로테이션 설정','VIP 기준 점수','새 설정'],'user order; cards found by id or by their title; an unknown new card comes last; the menu, the retired box and hidden cards are not buttons');
assert.equal(menu.linkOf('notice','https://example.test/legacy.html?x=1#growth'),'https://example.test/legacy.html?admin=notice#settings','the address keeps #settings, which picks the tab and the admin login as before');
const js=fs.readFileSync('public/admin-menu.js','utf8'),css=fs.readFileSync('public/ops-theme.css','utf8'),html=fs.readFileSync('public/legacy.html','utf8');
assert.ok(css.includes('.admin-page-off{display:none!important}'));assert.ok(js.includes('← 관리설정 목록')&&js.includes('MutationObserver')&&js.includes("searchParams.get('admin')"));
assert.ok(!/\.remove\(\)|removeChild|appendChild\(p|sharedRequest|fetch\(/.test(js),'cards are only shown or hidden');
assert.match(html,/<script src="\/admin-menu\.js\?v=\d+" defer><\/script>/);
// The deploy check opens the 자동 수집 상태 page before reading its table (the table loads only while shown)
assert.ok(fs.readFileSync('scripts/growth-roster-browser.mjs','utf8').includes("window.adminMenu&&window.adminMenu.open('settingsGrowthAuto')"));
console.log('PASS: 관리설정 menu shows task buttons in the chosen order with their own addresses, one page at a time; cards are only shown or hidden');
