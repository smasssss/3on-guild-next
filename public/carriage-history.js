/* 마차관리 > 최근 변경 내역 · 되돌리기 (2026-12-26 사용자 요청 "복구하는 기능 한번 손좀 봐줘")
   마차 기록이 저장될 때마다 서버가 바로 전 상태를 자동 백업합니다(/api/backups?kind=carriage).
   이 카드는 저장 하나하나가 "무엇을 바꿨는지"를 쉬운 말로 보여 주고, 줄마다 "이 저장 전으로 되돌리기" 버튼을 둡니다.
   되돌리기는 /api/carriage/restore 가 맡습니다. 지금 자료를 먼저 백업하고, 그 사이 다른 저장이 있었으면 바꾸지 않습니다. */
(function(root){'use strict';
 const LABEL={vipCarry:'더해 준 VIP 횟수',vipResolution:'VIP 횟수 조정',vipBaseline:'VIP 기준일',vipExcludedMembers:'VIP 영구 제외',vipThreshold:'VIP 점수 기준',rotationAnchor:'로테이션 기준점',rotationMembers:'기본 마차장 명단'};
 const rec=r=>[r.date,r.type==='insert'?'추가 운행':'기본 운행','마차장 '+(r.leader||'-'),r.vip?'VIP '+r.vip:'VIP 없음'].join(' · ');
 /** a(전) → b(후)에서 바뀐 점을 쉬운 말 줄로 돌려줍니다. */
 function describe(a,b){
  const out=[],before=new Map((a.records||[]).map(r=>[r.id,r])),after=new Map((b.records||[]).map(r=>[r.id,r]));
  if(a.pointer!==b.pointer)out.push('다음 기본 마차장 순서가 바뀜 ('+(a.pointer+1)+'번째 → '+(b.pointer+1)+'번째)');
  for(const [id,r]of after)if(!before.has(id))out.push('운행 기록 추가: '+rec(r));
  for(const [id,r]of before)if(!after.has(id))out.push('운행 기록 삭제: '+rec(r));
  for(const [id,r]of after){const o=before.get(id);if(o&&JSON.stringify(o)!==JSON.stringify(r))out.push('운행 기록 수정: '+rec(o)+'  →  '+rec(r));}
  for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
   if(k==='records'||k==='pointer'||JSON.stringify(a[k])===JSON.stringify(b[k]))continue;
   const x=a[k],y=b[k],name=LABEL[k]||k;
   if(k==='rotationMembers')out.push(name+' 변경: '+(x||[]).map(e=>e.name).join(', ')+'  →  '+(y||[]).map(e=>e.name).join(', '));
   else if(x&&y&&typeof x==='object'&&typeof y==='object'&&!Array.isArray(x)){const n=[...new Set([...Object.keys(x),...Object.keys(y)])].filter(q=>JSON.stringify(x[q])!==JSON.stringify(y[q])).length;out.push(name+' '+n+'명 변경');}
   else if(typeof x!=='object'&&typeof y!=='object')out.push(name+' 변경: '+(x??'없음')+' → '+(y??'없음'));
   else out.push(name+' 변경');
  }
  return out.length?out:['바뀐 내용 없음 (같은 내용으로 다시 저장)'];
 }
 /** 백업 목록(최신 먼저)과 지금 자료로, 저장마다 {backup, at, actor, changes}를 만듭니다. */
 function timeline(backups,current){
  const byRev=new Map(backups.map(b=>[b.revision,b]));
  return backups.map(b=>{const next=byRev.get(b.revision+1)?.data??(current&&current.revision===b.revision+1?current.data:null);
   return {backup:b,changes:next?describe(b.data,next):['(이 저장 뒤 자료가 목록 밖이라 비교하지 못했습니다)']};});
 }
 const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const when=iso=>new Date(iso).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit'});
 const say=m=>typeof showNotice==='function'?showNotice(m):alert(m);
 let items=[];
 function render(){
  const box=$('carriageHistoryList');if(!box)return;
  if(!items.length){box.innerHTML='<p class="sub">최근 저장 기록이 없습니다.</p>';return;}
  box.innerHTML=items.slice(0,30).map((t,i)=>'<div class="ch-item"><div class="ch-head"><b>'+esc(when(t.backup.savedAt))+'</b> 저장</div><ul class="ch-lines">'
   +t.changes.slice(0,6).map(l=>'<li>'+esc(l)+'</li>').join('')+(t.changes.length>6?'<li>외 '+(t.changes.length-6)+'건</li>':'')+'</ul>'
   +'<div class="actions"><button type="button" class="btn ghost" data-ch="'+i+'">이 저장 전으로 되돌리기</button></div></div>').join('');
  box.querySelectorAll('[data-ch]').forEach(b=>b.onclick=()=>restore(items[Number(b.dataset.ch)],b));
 }
 async function load(){
  if(typeof ensureAdmin==='function'&&!ensureAdmin())return;
  const btn=$('carriageHistoryLoad');btn.disabled=true;$('carriageHistoryList').innerHTML='<p class="sub">불러오는 중…</p>';
  try{await sharedRefresh(true);const r=await sharedRequest('/api/backups?kind=carriage');items=timeline(r.backups,shared.docs.carriage);render();}
  catch(e){$('carriageHistoryList').innerHTML='';say('변경 내역을 불러오지 못했습니다. '+(e&&e.message||''));}
  finally{btn.disabled=false;}
 }
 async function restore(t,button){
  if(typeof ensureAdmin==='function'&&!ensureAdmin())return;
  const current=shared.docs.carriage,diff=describe(current.data,t.backup.data);
  if(!await askConfirm(when(t.backup.savedAt)+' 저장 바로 전 상태로 되돌릴까요?\n그 뒤의 저장도 모두 취소됩니다.\n\n지금과 달라지는 점:\n'+diff.slice(0,8).join('\n')+(diff.length>8?'\n외 '+(diff.length-8)+'건':'')+'\n\n지금 자료도 자동으로 보관되니 다시 되돌릴 수 있습니다.'))return;
  button.disabled=true;
  try{
   await sharedRequest('/api/carriage/restore',{method:'POST',body:JSON.stringify({backupId:t.backup.id,revision:current.revision,mutation:crypto.randomUUID()})});
   await sharedRefresh(true);if(typeof refreshCarriageVip==='function')await refreshCarriageVip(true).catch(()=>{});
   say(when(t.backup.savedAt)+' 저장 전 상태로 되돌렸습니다.');await load();
  }catch(e){say('되돌리지 못했습니다. '+(e&&e.message||''));button.disabled=false;}
 }
 function init(){
  const page=$('carriage');if(!page||$('carriageHistoryCard'))return;
  const card=document.createElement('div');card.className='card';card.id='carriageHistoryCard';
  card.innerHTML='<h2>최근 변경 내역 · 되돌리기</h2><p class="sub">마차 기록은 저장할 때마다 바로 전 상태가 자동으로 보관됩니다. 잘못 바뀐 저장을 찾아 <b>이 저장 전으로 되돌리기</b>를 누르면, 그 저장(과 그 뒤의 저장)이 취소됩니다. 되돌리기 전 자료도 보관되니 언제든 다시 되돌릴 수 있습니다. 관리자만 쓸 수 있습니다.</p>'
   +'<div class="actions"><button type="button" class="btn primary" id="carriageHistoryLoad">최근 변경 내역 보기</button></div><div id="carriageHistoryList" aria-live="polite"></div>';
  page.appendChild(card);$('carriageHistoryLoad').onclick=load;
 }
 root.carriageHistory={describe,timeline};
 if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();}
})(typeof window!=='undefined'?window:globalThis);
