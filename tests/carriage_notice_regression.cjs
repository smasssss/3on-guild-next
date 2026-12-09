/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-09 user decision: 이번주 길드마차 로테이션 공지 — one button in the admin page's notice studio writes this week's (KST Mon–Sun)
// notice: saved records as saved; today and later days without a record are predicted (leader by the base rotation from the current
// pointer, VIP by the VIP candidate order); names are the latest roster nicknames (resolved by the page, records are not rewritten).
const assert=require('node:assert/strict'),fs=require('node:fs');
const m={exports:{}};new Function('module',fs.readFileSync('public/carriage-notice.js','utf8'))(m);const cn=m.exports;
assert.deepEqual(cn.weekOf('2026-12-09'),['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13'],'Wednesday → Mon..Sun');
assert.equal(cn.weekOf('2026-12-13')[0],'2026-12-07','Sunday belongs to the week that started Monday');
assert.equal(cn.weekOf('2026-12-14')[0],'2026-12-14');
const days=cn.plan({week:cn.weekOf('2026-12-09'),today:'2026-12-09',records:{'2026-12-07':{leader:'어서',vip:'제시'},'2026-12-09':{leader:'으나',vip:''}},
 rotation:['어서','니니','으나','닥닥닥'],pointer:3,queue:['키위','얼음많이','포도','A','B']});
assert.deepEqual(days.map(d=>d.kind),['saved','missing','saved','predicted','predicted','predicted','predicted']);
assert.deepEqual(days.map(d=>d.leader),['어서','','으나','닥닥닥','어서','니니','으나'],'leaders continue the rotation from the pointer and wrap');
assert.deepEqual(days.map(d=>d.vip),['제시','','','키위','얼음많이','포도','A'],'VIPs follow the candidate order; a saved day keeps its own (empty) VIP');
const c=cn.code(days);
assert.ok(c.startsWith('<align=center><size=120%><cspace=2px><color=#30343B>이번주 길드마차 로테이션</color></cspace></size>\n')&&c.endsWith('\n</align>'));
assert.ok(c.includes('<size=120%><color=#328F8A>월(Mon)</color></size>\n<size=20%> </size>\n마차장 어서  /  VIP 제시')&&c.includes('마차장 미정  /  VIP 미정')&&c.includes('일(Sun)'));
assert.ok(!c.includes('<size=100%>'),'no default size tags');assert.ok([...c].length<=1000);
assert.ok(!cn.code([{leader:'<b>x',vip:''}]).includes('<b>'),'brackets in names cannot break the tags');
const js=fs.readFileSync('public/carriage-notice.js','utf8'),ns=fs.readFileSync('public/notice-studio.js','utf8'),page=fs.readFileSync('public/legacy.html','utf8'),pub=fs.readFileSync('public/notice.html','utf8');
assert.ok(js.includes('labelOfMember')&&js.includes('rotationMembers()')&&js.includes('carriageVipOrder')&&!/sharedRequest\(|fetch\(|saveState/.test(js),'reads the page data only, writes nothing');
assert.ok(/carriage-notice\.js\?v=\d+" defer><\/script><script src="\/notice-studio\.js/.test(page),'loaded before the notice studio in the admin page');
assert.ok(!pub.includes('carriage-notice.js'),'the public notice page has no carriage tab');assert.ok(ns.includes('data-ns-tab="carriage"'));
console.log('PASS: 이번주 길드마차 로테이션 공지 uses saved records, predicts the rest by rotation and VIP order, latest nicknames');
