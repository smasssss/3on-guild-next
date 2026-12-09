/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-09 user decision: 이번주 길드마차 로테이션 공지 — one button in the admin page's notice studio writes this week's (KST Mon–Sun)
// notice: saved records as saved; days without a record are predicted (leader by the base rotation, VIP by the VIP candidate order);
// names are the latest roster nicknames (resolved by the page, records are not rewritten).
// Changed the same day by the user: a past day without a record is assumed to have run as planned (prediction starts from the week's
// Monday pointer and a saved base record moves the rotation on), no '(예상)' mark, and '마차장 / VIP' is written once under the title.
const assert=require('node:assert/strict'),fs=require('node:fs');
const m={exports:{}};new Function('module',fs.readFileSync('public/carriage-notice.js','utf8'))(m);const cn=m.exports;
assert.deepEqual(cn.weekOf('2026-12-09'),['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13'],'Wednesday → Mon..Sun');
assert.equal(cn.weekOf('2026-12-13')[0],'2026-12-07','Sunday belongs to the week that started Monday');
assert.equal(cn.weekOf('2026-12-14')[0],'2026-12-14');
const days=cn.plan({week:cn.weekOf('2026-12-09'),records:{'2026-12-07':{leader:'어서',vip:'제시',baseIndex:0},'2026-12-09':{leader:'으나',vip:'',baseIndex:2}},
 rotation:['어서','니니','으나','닥닥닥'],pointer:0,queue:['키위','얼음많이','포도','A','B']});
assert.deepEqual(days.map(d=>d.kind),['saved','predicted','saved','predicted','predicted','predicted','predicted']);
assert.deepEqual(days.map(d=>d.leader),['어서','니니','으나','닥닥닥','어서','니니','으나'],'a past day without a record ran as planned; leaders continue the rotation and wrap');
assert.deepEqual(days.map(d=>d.vip),['제시','키위','','얼음많이','포도','A','B'],'VIPs follow the candidate order; a saved day keeps its own (empty) VIP');
const ins=cn.plan({week:cn.weekOf('2026-12-09'),records:{'2026-12-08':{leader:'끼움',vip:'',baseIndex:-1}},rotation:['어서','니니'],pointer:1,queue:[]});
assert.deepEqual(ins.map(d=>d.leader).slice(0,3),['니니','끼움','어서'],'an inserted leader does not move the base rotation');
// 2026-12-09 user decision: a base leader who is not in the current roster is skipped on predicted days and reported for checking
const gone=cn.plan({week:cn.weekOf('2026-12-09'),records:{'2026-12-07':{leader:'탈퇴자',vip:'',baseIndex:1}},rotation:['어서',{name:'탈퇴자',present:false},'니니'],pointer:0,queue:[]});
assert.deepEqual(gone.map(d=>d.leader),['탈퇴자','니니','어서','니니','어서','니니','어서'],'saved records stay; predicted days skip the departed member');
assert.deepEqual(gone.skipped,['탈퇴자']);assert.deepEqual(cn.plan({week:['2026-12-07'],records:{},rotation:[{name:'x',present:false}],pointer:0,queue:[]}).map(d=>d.leader),[''],'nobody left → 미정');
const c=cn.code(days);
assert.ok(c.startsWith('<align=center><size=120%><cspace=2px><color=#30343B>이번주 길드마차 로테이션</color></cspace></size>\n<size=90%>마차장 / VIP</size>\n')&&c.endsWith('\n</align>'));
assert.ok(c.includes('<size=120%><color=#328F8A>월(Mon)</color></size>\n어서 / 제시')&&c.includes('으나 / 미정')&&c.includes('일(Sun)'));
assert.equal(c.split('마차장').length,2,'the 마차장 / VIP labels are written once');assert.ok(!c.includes('예상'));
assert.ok(!c.includes('<size=100%>'),'no default size tags');assert.ok([...c].length<=1000);
assert.ok(!cn.code([{leader:'<b>x',vip:''}]).includes('<b>'),'brackets in names cannot break the tags');
const js=fs.readFileSync('public/carriage-notice.js','utf8'),ns=fs.readFileSync('public/notice-studio.js','utf8'),page=fs.readFileSync('public/legacy.html','utf8'),pub=fs.readFileSync('public/notice.html','utf8');
assert.ok(js.includes('labelOfMember')&&js.includes('rotationMembers()')&&js.includes('pointerFromRecords(')&&js.includes('carriageVipOrder')&&!/sharedRequest\(|fetch\(|saveState/.test(js),'reads the page data only, writes nothing');
assert.ok(/carriage-notice\.js\?v=\d+" defer><\/script><script src="\/notice-studio\.js/.test(page),'loaded before the notice studio in the admin page');
assert.ok(!pub.includes('carriage-notice.js'),'the public notice page has no carriage tab');assert.ok(ns.includes('<option value="carriage">마차 로테이션 공지</option>'));
assert.ok(ns.includes('마차장 순번에서 건너뛰었습니다')&&!cn.code(gone).includes('건너뛰'),'the warning is on the screen, not in the game notice');
console.log('PASS: 이번주 길드마차 로테이션 공지 uses saved records, predicts the rest by rotation and VIP order, latest nicknames');
