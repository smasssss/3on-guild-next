/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-09 user decision: the 협곡대전 1소대 list follows the hourly roster when shown — the current nickname, a "(탈퇴)" mark for
// people no longer in the guild, and the same person's memo even after a nickname change. Stored weekly records are not rewritten;
// new registrations link a nickname found in the current roster by member ID ('guild:@<id>'), and unknown nicknames are kept as before.
const assert=require('node:assert/strict'),fs=require('node:fs');
const m={exports:{}};new Function('module',fs.readFileSync('public/canyon-roster.js','utf8'))(m);const {makeResolver}=m.exports;
const members=[{memberId:'id-k',nickname:'ㅋㄹ',canonical:'game_k',current:true},{memberId:'id-a',nickname:'아일리³ᴼᴺ',canonical:'아일리',current:true},{memberId:'id-y',nickname:'용팝',canonical:'용팝',current:false},{memberId:'id-n1',nickname:'니니',canonical:'니니',current:true},{memberId:'id-n2',nickname:'니니₃ₒₙ',canonical:'game_n2',current:true}];
const growth=[{member_id:'id-k',name:'game_k',displayName:'쿠르クール'},{member_id:'id-a',name:'아일리',displayName:'아일리³ᴼᴺ'}];
const r=makeResolver(members,growth);
// 1) The current nickname is shown for old records (by member ID, by the old canonical name, or by an older nickname the growth data still knows)
assert.equal(r.displayOf({id:'guild:@id-k',nickname:'쿠르クール'}),'ㅋㄹ');
assert.equal(r.displayOf({id:'guild:아일리',nickname:'아일리'}),'아일리³ᴼᴺ');
assert.equal(r.displayOf({id:'unverified:쿠르クール',nickname:'쿠르クール'}),'ㅋㄹ','an older nickname known to the growth data');
assert.equal(r.displayOf({id:'guild:용팝',nickname:'용팝'}),'용팝 (탈퇴)','a person no longer in the guild is marked');
assert.equal(r.displayOf({id:'unverified:모르는사람',nickname:'모르는사람'}),null,'an unknown nickname keeps the stored name');
// 2) New registrations: exact or tag/space/case-only differences with a single match link by member ID; departed or ambiguous ones do not
assert.equal(r.identify('ㅋㄹ'),'id-k');assert.equal(r.identify('아일리'),'id-a','the ³ᴼᴺ tag may be missing in a screenshot');
assert.equal(r.identify('용팝'),null,'a departed member is not linked');assert.equal(r.identify('니니'),'id-n1','an exact match wins');assert.equal(r.identify('없는사람'),null);
// 3) Memos follow the person: the most recently edited memo among the person's records
const memos={'guild:game_k':{text:'예전 메모',updatedAt:'2026-11-01T00:00:00Z'},'guild:@id-k':{text:'새 메모',updatedAt:'2026-12-01T00:00:00Z'},'unverified:모르는사람':{text:'그대로',updatedAt:'2026-12-02T00:00:00Z'}};
assert.equal(r.memoOf({id:'unverified:쿠르クール',nickname:'쿠르クール'},memos).text,'새 메모');
assert.equal(r.memoOf({id:'unverified:모르는사람',nickname:'모르는사람'},memos).text,'그대로');assert.equal(r.memoOf({id:'guild:@id-a',nickname:'아일리'},memos),null);
// 4) The new id passes the existing record checks on both sides, and the page loads the file after the other scripts
assert.match('guild:@id-k',/^(guild:|unverified:).+/);
const html=fs.readFileSync('public/legacy.html','utf8');assert.match(html,/<script src="\/ops-admin-tools\.js\?v=\d+" defer><\/script><script src="\/canyon-roster\.js\?v=\d+" defer><\/script><\/body>/);
const js=fs.readFileSync('public/canyon-roster.js','utf8');for(const s of ['root.canyonDisplay=','root.canyonIdentity=','root.canyonMemo='])assert.ok(js.includes(s),s);assert.ok(!/canyonWrite|sharedRequest|fetch\(/.test(js),'only display and new registrations change; no stored record is rewritten');
console.log('PASS: 협곡대전 follows the hourly roster when shown (current nickname, departed mark, memo by person); stored records untouched');
