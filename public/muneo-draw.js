/* 무너 월드 (2026-12-31 사용자 요청, 원작: 니니) — '추첨 게임' 탭 안의 게임
   - 게임 화면은 니니님 원본(/muneo/)이고, 이 파일은 길드원 명단 전달, 서버 추첨 요청, 기록 목록을 맡습니다.
   - 당첨자는 서버가 정해 먼저 저장합니다. 추첨은 관리자만 돌릴 수 있고, 기록은 누구나 보고 다시 볼 수 있습니다.
   - 재추첨은 사유와 함께 새 기록으로 남고, 이전 기록은 지워지지 않습니다. */
(function(root){'use strict';
 const PLAY='/muneo/play.html?v=1',GAMES={treasure:'보물약탈전',doors:'운명의 문',tower:'탑붕괴',rocket:'우주대폭주',horse:'경마 대폭주',duel:'토너먼트',boxes:'상자지옥',train:'황금열차',magnet:'자석전쟁',siege:'공성전',cards:'운명카드',land:'땅따먹기',belt:'컨베이어 지옥'},ICONS={treasure:'🏴‍☠️',doors:'🚪',tower:'🧱',rocket:'🚀',horse:'🏇',duel:'🥊',boxes:'🎁',train:'🚂',magnet:'🧲',siege:'🏰',cards:'🃏',land:'🎨',belt:'🏭'};
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const when=at=>new Date(at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
 // 이미 재추첨한 기록 번호 → 새 기록 번호
 const redrawn=draws=>new Map(draws.filter(d=>d.redrawOf).map(d=>[d.redrawOf,d.seq]));
 if(typeof module!=='undefined'&&module.exports){module.exports={GAMES,ICONS,redrawn};return;}

 let records={revision:0,draws:[]},job=null,busy=false;
 const notice=m=>{if(typeof showNotice==='function')showNotice(m);else alert(m);};
 const api=(path,options)=>sharedRequest(path,options);
 const tell=m=>{try{$('mnFrame').contentWindow.postMessage({source:'muneo-draw',...m},location.origin);}catch{/* 화면이 이미 닫힘 */}};
 async function roster(){
  const cv=()=>typeof carriageVip!=='undefined'?carriageVip:null; // carriage-vip.js 의 최상위 const 라 window 에 붙지 않습니다
  try{if(typeof refreshCarriageVip==='function')await refreshCarriageVip(true);}catch{/* 아래에서 알림 */}
  return (cv()?.view?.members||[]).filter(m=>m.current&&m.nickname).map(m=>({memberId:m.memberId,name:m.nickname})).sort((a,b)=>a.name.localeCompare(b.name,'ko'));
 }
 async function open(next){
  if(job)return;job=next;
  if(!next.replay){
   await loadRecords();next.roster=await roster();
   if(!next.roster.length||records.error){job=null;notice(records.error||'길드원 명단을 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요.');return;}
  }
  $('mnOverlay').hidden=false;document.documentElement.classList.add('tr-open');$('mnFrame').src=PLAY;
 }
 function close(){const box=$('mnOverlay');job=null;if(!box||box.hidden)return;box.hidden=true;$('mnFrame').src='about:blank';document.documentElement.classList.remove('tr-open');}
 async function draw(m){
  if(busy||!job||job.replay)return;busy=true;const mine=job;
  const body=JSON.stringify({requestId:crypto.randomUUID(),revision:records.revision,mode:m.mode,duration:m.duration,prize:m.prize,memberIds:m.memberIds,...(mine.redraw?{redrawOf:mine.redraw.seq,reason:m.reason}:{})});
  try{
   let r;
   // 답을 못 받았을 때는 같은 요청 번호로 한 번 더 물어봅니다. 이미 저장됐다면 같은 당첨자가 돌아옵니다.
   try{r=await api('/api/muneo',{method:'POST',body});}catch(e){if(e.status&&e.status<500)throw e;r=await api('/api/muneo',{method:'POST',body});}
   records=r;renderRecords();if(job===mine)tell({type:'play',draw:r.draw});
  }catch(e){await loadRecords();if(job===mine)tell({type:'refused',message:e.message});else notice(e.message);}
  finally{busy=false;}
 }
 function onMessage(e){
  if(e.origin!==location.origin||e.source!==$('mnFrame')?.contentWindow||e.data?.source!=='muneo-world'||!job)return;
  if(e.data.type==='ready')tell({type:'init',admin:!job.replay,roster:job.roster||[],replay:job.replay,redraw:job.redraw,recent:records.draws.filter(d=>!job.replay||d.seq<job.replay.seq).slice(0,12).map(d=>({name:d.winner.name,mode:GAMES[d.mode]||d.mode,icon:ICONS[d.mode]||'🐙'}))});
  else if(e.data.type==='draw')draw(e.data);
  else if(e.data.type==='close')close();
 }
 const admin=()=>typeof ensureAdmin!=='function'||ensureAdmin();
 async function loadRecords(){try{records=await api('/api/muneo');}catch(e){records={revision:0,draws:[],error:e.message};}renderRecords();}
 function renderRecords(){
  const el=$('mnRecords');if(!el)return;
  if(records.error){el.innerHTML='<p class="sub">'+esc(records.error)+'</p>';return;}
  if(!records.draws.length){el.innerHTML='<p class="sub">아직 기록이 없습니다.</p>';return;}
  const again=redrawn(records.draws),bySeq=new Map(records.draws.map(d=>[d.seq,d]));
  el.innerHTML=records.draws.map(d=>{const next=bySeq.get(again.get(d.seq));return '<details class="pb-record"><summary><b>'+esc(when(d.at))+(next?' · 재추첨됨':'')+'</b><span>'+d.seq+'번 · '+esc(d.prize)+' · '+(ICONS[d.mode]||'')+' '+esc(GAMES[d.mode]||d.mode)+' · '+d.participants.length+'명</span><span>당첨 <b>'+esc(d.winner.name)+'</b></span></summary>'
   +(d.redrawOf?'<p class="sub">'+d.redrawOf+'번 기록의 재추첨 · 사유: '+esc(d.reason)+'</p>':'')+(next?'<p class="sub">'+next.seq+'번으로 재추첨함 · 사유: '+esc(next.reason)+'</p>':'')+(d.actor?'<p class="sub">실행한 관리자: '+esc(d.actor)+'</p>':'')
   +'<p class="sub">참가자: '+d.participants.map(p=>esc(p.name)).join(', ')+'</p><div class="actions"><button type="button" class="btn ghost" data-mn-replay="'+d.seq+'">다시 보기</button>'+(next?'':'<button type="button" class="btn ghost" data-mn-redraw="'+d.seq+'">재추첨</button>')+'</div></details>';}).join('');
  el.querySelectorAll('[data-mn-replay]').forEach(b=>b.onclick=()=>open({replay:bySeq.get(Number(b.dataset.mnReplay))}));
  el.querySelectorAll('[data-mn-redraw]').forEach(b=>b.onclick=()=>{if(admin())open({redraw:bySeq.get(Number(b.dataset.mnRedraw))});});
 }
 function init(){
  if(!root.gameSwitch){setTimeout(init,200);return;} // 게임 고르기(treadmill-race.js)가 만들어진 뒤에 붙입니다
  if($('mnPage'))return;
  const el=document.createElement('div');el.id='mnPage';
  el.innerHTML='<div class="card"><h2>니니의 무너 월드</h2><p class="sub">문어들이 13가지 경기장에서 겨뤄 한 명을 뽑습니다. 현역 길드원 가운데 2~60명이 참가하고, 뺄 사람은 추첨할 때마다 고릅니다. 추첨은 관리자만 돌릴 수 있고, 당첨자는 서버가 뽑아 먼저 저장하며, 기록은 누구나 볼 수 있습니다.</p>'
   +'<div class="actions"><button type="button" class="btn primary" id="mnOpen">무너 월드 열기</button></div></div>'
   +'<div class="card"><h2>추첨 기록</h2><div id="mnRecords"><p class="sub">기록을 불러오는 중입니다.</p></div></div>';
  root.gameSwitch.add('muneo','무너 월드',el,loadRecords);
  const ov=document.createElement('div');ov.id='mnOverlay';ov.className='tr-overlay';ov.hidden=true;ov.innerHTML='<iframe id="mnFrame" title="무너 월드 화면" allow="autoplay; clipboard-write"></iframe><button type="button" id="mnClose" aria-label="무너 월드 닫기">닫기</button>';document.body.appendChild(ov);
  $('mnOpen').onclick=()=>{if(admin())open({});};$('mnClose').onclick=close;root.addEventListener('message',onMessage);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window!=='undefined'?window:globalThis);
