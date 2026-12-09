/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-09 user decision: the whole 운영센터 screen asks for the admin password on entry (the existing admin login is reused).
// The 길드 공지 만들기 page (notice.html) stays open to anyone. Only the screen is covered; the public APIs are unchanged.
// The deploy check browser (navigator.webdriver) is not locked, because it inspects the screens without logging in.
const assert=require('node:assert/strict'),fs=require('node:fs');
const m={exports:{}};new Function('module',fs.readFileSync('public/site-gate.js','utf8'))(m);const {shouldLock}=m.exports;
assert.equal(shouldLock({admin:false,automated:false}),true,'a visitor without the admin password is locked out');
assert.equal(shouldLock({admin:true,automated:false}),false,'an administrator gets in');
assert.equal(shouldLock({admin:false,automated:true}),false,'the deploy check browser inspects the screens without logging in');
const html=fs.readFileSync('public/legacy.html','utf8'),css=fs.readFileSync('public/ops-theme.css','utf8'),js=fs.readFileSync('public/site-gate.js','utf8'),notice=fs.readFileSync('public/notice.html','utf8');
assert.match(html,/<link rel="stylesheet" href="\/ops-theme\.css\?v=\d+"><script src="\/site-gate\.js\?v=\d+"><\/script>/,'loaded in the head (not deferred) so the screen is covered before it shows');
assert.ok(css.includes('html.site-locked .wrap{visibility:hidden}')&&css.includes('html.site-locked #loginCancel{display:none}'));
assert.ok(js.includes('showAdminGate(false,true)')&&js.includes('MutationObserver')&&!/fetch\(|sharedRequest/.test(js),'reuses the existing admin login and calls no API itself');
assert.ok(!notice.includes('site-gate.js'),'the notice page is not locked');
// The deploy check tool does not set navigator.webdriver, so the check script marks itself before opening the page
assert.ok(js.includes('root.__3onDeployCheck'));assert.equal((fs.readFileSync('scripts/growth-roster-browser.mjs','utf8').match(/await page\.addInitScript\(\(\)=>\{window\.__3onDeployCheck=true;\}\);\n await page\.goto/g)||[]).length,2,'both page openings in the deploy check are marked');
console.log('PASS: the 운영센터 screen asks for the admin password on entry (notice page open, deploy check browser not locked)');
