/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-09 user decision: 관리설정 first shows the settings as buttons ("길드 공지 만들기" first); a button opens that one setting
// as a page with a "← 관리설정 목록" button. Cards are not removed or moved, only shown or hidden, so their existing wiring stays.
const assert=require('node:assert/strict'),fs=require('node:fs');
const m={exports:{}};new Function('module',fs.readFileSync('public/admin-menu.js','utf8'))(m);const menu=m.exports;
const el=(id,title,extra={})=>({id,tagName:'DIV',hasAttribute:a=>!!extra[a],querySelector:()=>title?{textContent:title}:null});
const section={children:[el('adminMenu','관리설정'),el('adminBack',''),el('settingsGrowthAuto',null),el('vipWeeklyPanel','길드전 주간 포인트'),el('canyonAdminCard','협곡대전 1소대 자료 관리'),el('settingsRetired','x',{hidden:1}),el('nsCard','길드 공지 만들기'),el('',' no id ')]};
const list=menu.panelsOf(section);
assert.deepEqual(list.map(e=>e.id),['nsCard','settingsGrowthAuto','vipWeeklyPanel','canyonAdminCard',''],'길드 공지 만들기 first, then screen order (cards without an id too); the menu, the retired box and hidden cards are not buttons');
assert.deepEqual(list.map(menu.titleOf),['길드 공지 만들기','자동 수집 상태','길드전 주간 포인트','협곡대전 1소대 자료 관리','no id']);
const js=fs.readFileSync('public/admin-menu.js','utf8'),css=fs.readFileSync('public/ops-theme.css','utf8'),html=fs.readFileSync('public/legacy.html','utf8');
assert.ok(css.includes('.admin-page-off{display:none!important}'));assert.ok(js.includes('← 관리설정 목록')&&js.includes('MutationObserver'));assert.ok(!/\.remove\(\)|removeChild|appendChild\(el|sharedRequest|fetch\(/.test(js),'cards are only shown or hidden');
assert.match(html,/<script src="\/admin-menu\.js\?v=\d+" defer><\/script>/);
// The deploy check opens the 자동 수집 상태 page before reading its table (the table loads only while shown)
assert.ok(fs.readFileSync('scripts/growth-roster-browser.mjs','utf8').includes("window.adminMenu&&window.adminMenu.open('settingsGrowthAuto')"));
console.log('PASS: 관리설정 menu shows settings as buttons (길드 공지 만들기 first) and one page at a time; cards are only shown or hidden');
