/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-13: correcting a wrong shown nickname keeps the member, keeps the old name as an alias and runs once.
const assert=require('node:assert/strict');
const f=require('./vip-fixture.cjs')(),{fixNicknames}=require('../scripts/nickname-fix.cjs');
f.seedMember('jang','테스트장이야');f.seedMember('other','테스트Other');
const quiet={now:Date.parse('2026-12-13T05:00:00Z'),log(){}},name=id=>f.sql.prepare('SELECT display_name n FROM growth_members WHERE member_id=?').get(id).n;
const rev=()=>f.sql.prepare("SELECT value FROM growth_meta WHERE key='identity_revision'").get()?.value;
if(rev()===undefined)f.sql.prepare("INSERT INTO growth_meta VALUES('identity_revision','1','x')").run();
const fix={fixes:[{memberId:'jang',from:'테스트장이야',to:'테스트쟝이야'}]};
(async()=>{
 assert.equal((await fixNicknames(f.db,fix,quiet)).status,'checked');assert.equal(name('jang'),'테스트장이야','check mode writes nothing');
 await assert.rejects(fixNicknames(f.db,{fixes:[{memberId:'jang',from:'틀림',to:'테스트쟝이야'}],apply:true},quiet),/예상과 다릅니다/);
 await assert.rejects(fixNicknames(f.db,{fixes:[{memberId:'jang',from:'테스트장이야',to:'테스트Other'}],apply:true},quiet),/다른 회원/);
 await assert.rejects(fixNicknames(f.db,{fixes:[{memberId:'nobody',from:'a',to:'b'}],apply:true},quiet),/찾지 못했습니다/);
 const before=Number(rev());
 assert.equal((await fixNicknames(f.db,{...fix,apply:true},quiet)).status,'saved');
 assert.equal(name('jang'),'테스트쟝이야');assert.equal(name('other'),'테스트Other','other members untouched');assert.equal(Number(rev()),before+1);
 const alias=f.sql.prepare("SELECT raw_value,member_id,decision_kind,status FROM growth_identity_decisions WHERE source='user-nickname-fix'").get();
 assert.deepEqual({...alias},{raw_value:'테스트장이야',member_id:'jang',decision_kind:'alias',status:'confirmed'},'old name kept as an alias');
 assert.equal(f.sql.prepare("SELECT game_id FROM growth_external_ids WHERE member_id='jang'").get().game_id,'game-jang','game ID link kept');
 assert.equal((await fixNicknames(f.db,{...fix,apply:true},quiet)).status,'unchanged','running again changes nothing');
 console.log('PASS: nickname fix checks the current name, keeps the old name as an alias, and runs once');
})().catch(e=>{console.error(e);process.exitCode=1;});
