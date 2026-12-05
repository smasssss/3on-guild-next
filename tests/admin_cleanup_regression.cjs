/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS regression harness, matching existing tests. */
// 2026-12-05 user decision: the 관리설정 screen keeps only what an administrator has to enter while managing. Functions that can
// badly damage data when pressed by someone who does not know them (merging old browser data, merging/restoring backups, resetting
// records) and the one-time import notice are taken off the screen. The existing code that wires those buttons still looks the
// elements up, so they stay in the page inside a hidden container instead of being deleted.
const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('public/legacy.html','utf8'),css=fs.readFileSync('public/ops-theme.css','utf8');
const a=html.indexOf('<section class="page" id="settings">'),b=html.indexOf('</section>',a);assert.ok(a>0&&b>a);
const section=html.slice(a,b),cut=section.indexOf('<div class="admin-retired" id="settingsRetired" hidden aria-hidden="true">');assert.ok(cut>0,'the hidden container exists');
const shown=section.slice(0,cut),retired=section.slice(cut);
// 1) Off the screen (inside the hidden container), but still in the page exactly once
for(const id of ['sharedMigrate','sharedImportFile','sharedBackupKind','sharedBackupSelect','sharedLoadBackups','sharedRestore','vipAuditStatus','vipConflictList','vipIdentityPending','vipNoSource','exportOperations','exportAutoBackups','autoBackupSelect','restoreAutoBackup','restoreMode','restoreOperations','resetWeek','resetAll']){
 assert.ok(retired.includes('id="'+id+'"'),id+' is hidden');assert.ok(!shown.includes('id="'+id+'"'),id+' is not on the screen');assert.equal(html.split('id="'+id+'"').length-1,1,id+' exists once');}
// 2) Still on the screen: status, reload, sign-out, a download of the current data, the rotation editor and the rotation pointer
for(const id of ['settingsGrowthAuto','sharedStatus','sharedAuth','sharedReload','sharedLogout','sharedExport','rotationEditor','rotationEditorBody','pointerSelect','applyPointer'])assert.ok(shown.includes('id="'+id+'"')&&!retired.includes('id="'+id+'"'),id+' stays on the screen');
const buttons=[...shown.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(m=>m[1]);assert.deepEqual(buttons,['최신 자료 불러오기','관리자 인증 해제','현재 공유 자료 백업 다운로드','순번 적용'],'only these buttons are left on the screen');
assert.ok(!/type="file"/.test(shown),'no file upload is left in this part of the screen');
// 3) 협곡대전: registering a roster and downloading backups stay; merging a backup and restoring the previous week are hidden
for(const id of ['canyonImport','canyonRestorePower','canyonRestoreMemos'])assert.match(html,new RegExp('<button class="admin-retired [^"]*" id="'+id+'"'),id+' is hidden');
for(const id of ['canyonAddWeek','canyonExportPower','canyonExportMemos'])assert.match(html,new RegExp('<button class="(?!admin-retired)[^"]*" id="'+id+'"'),id+' stays');
// 3b) 2026-12-06: the link to the manual growth-data screen is no longer used (hourly automatic collection), so its card is hidden too
assert.ok(html.includes("card.className='card admin-retired';card.id='growthUpdateEntry';"),'the 성장자료 업데이트 card is hidden');
// 4) The hiding rule cannot be overridden by a button style
assert.ok(css.includes('.admin-retired{display:none!important}'));
// 5) The weekly guild-war points card and the VIP threshold card (added by carriage-vip.js) are untouched
const vip=fs.readFileSync('public/carriage-vip.js','utf8');for(const id of ['vipWeeklyPanel','vipWeeklyFile','vipWeeklySave','vipThresholdCard','vipThresholdSave'])assert.ok(vip.includes(id),id);
console.log('PASS: 관리설정 keeps only the needed inputs; merge, restore and reset controls are hidden but still present for the existing code');
