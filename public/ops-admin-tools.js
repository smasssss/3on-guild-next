/* 관리자 도구 (2026-12-06 사용자 결정)
   1) 길드전 주간 포인트: 'AI용 지시문 복사' — 지금의 길드원 명단이 들어간 지시문을 복사합니다. 관리자가 자기 AI에 스크린샷과 함께
      붙여 넣으면, 사이트가 받는 모양의 JSON 을 돌려받습니다. 받은 JSON 은 파일로 올리거나 붙여넣기 칸에 넣어 검토·저장합니다.
      (사이트가 AI 를 부르지 않으므로 비용이 들지 않습니다. 검토와 저장은 기존 기능 그대로입니다.)
   2) 협곡대전 명단 등록: 같은 방식의 지시문 복사. AI 가 '닉네임 | 투력' 줄로 답하면 그대로 붙여 넣습니다.
   3) VIP 기록 조정: 길드원 한 명의 '마지막 VIP 날짜(기준일)'와 '누적 횟수'를 고칩니다. 저장은 /api/carriage/adjust 가 맡고, 직전 자료를 자동 백업합니다. */
(function(root){'use strict';
 const kst=(now=Date.now())=>new Date(now+9*3_600_000);
 // 주간 점수의 제공일(가장 최근 토요일)과 적용 주차(그다음 월요일): 입력 양식 받기와 같은 계산
 function weeklyDates(now=Date.now()){const d=kst(now);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+1)%7));return {providedOn:d.toISOString().slice(0,10),appliesOn:new Date(d.getTime()+2*86_400_000).toISOString().slice(0,10)};}
 const stamp=(now=Date.now())=>kst(now).toISOString().slice(0,16).replace('T',' ');
 /** 길드전 주간 포인트용 지시문. members: [{memberId,nickname}] (지금 소속인 길드원) */
 function weeklyPrompt(members,now=Date.now()){
  const {providedOn,appliesOn}=weeklyDates(now);
  return ['아래 지시대로 길드전 주간 포인트 JSON을 만들어 주세요.','',
   '[할 일]',
   '1. 함께 올린 스크린샷(여러 장일 수 있습니다)에서 길드원 닉네임과 길드전 주간 포인트(점수)를 모두 읽습니다.',
   '2. 읽은 닉네임을 아래 [길드원 명단]과 비교해 같은 사람을 찾습니다.',
   '   - 닉네임 끝의 ³ᴼᴺ 같은 꼬리표, 모양이 비슷한 글자(l과 I, 0과 O 등), 띄어쓰기·대소문자 차이는 같은 사람으로 봅니다.',
   '   - 같은 사람이라고 확신할 수 없으면 억지로 맞추지 말고 JSON에서 빼고, 맨 아래 [확인 필요]에 적습니다.',
   '3. 점수는 쉼표 없는 정수로 적습니다. 숫자가 잘 안 보이는 사람은 JSON에서 빼고 [확인 필요]에 적습니다.',
   '   - 각 줄에 스크린샷의 순위 번호를 "rank"로 함께 적습니다. 순위와 점수는 반드시 같은 줄에서 읽은 것이어야 합니다(한 줄씩 밀려 적지 않도록 조심).',
   '4. 같은 사람이 여러 장에 겹쳐 나오면 한 번만 넣습니다. 스크린샷에 없는 사람은 넣지 않습니다(0점으로 채우지 않습니다).','',
   '[출력 형식]',
   '아래 모양 그대로, JSON 코드 블록 하나로 답합니다. memberId와 nickname은 반드시 [길드원 명단]에 적힌 것을 글자 하나 바꾸지 말고 그대로 씁니다.',
   '{"providedOn":"'+providedOn+'","appliesOn":"'+appliesOn+'","coverage":"partial","rows":[{"rank":1,"memberId":"명단의 memberId","nickname":"명단의 nickname","points":12345678}]}',
   '- providedOn, appliesOn, coverage 값은 위에 적힌 그대로 둡니다.',
   '- JSON 코드 블록 뒤에 [확인 필요] 목록을 "순위 · 스크린샷의 닉네임 · 점수 · 이유"로 따로 적습니다(없으면 "없음"). 명단에서 나간 사람도 여기에 적습니다.','',
   '[길드원 명단] '+members.length+'명 · '+stamp(now)+' 기준 (memberId | nickname)',
   ...members.map(m=>m.memberId+' | '+m.nickname)].join('\n');
 }
 /** 협곡대전 1소대 명단 등록용 지시문. AI 가 '닉네임 | 투력' 줄로 답하게 합니다. */
 function canyonPrompt(members,now=Date.now()){
  return ['아래 지시대로 협곡대전 1소대 명단을 정리해 주세요.','',
   '[할 일]',
   '1. 함께 올린 스크린샷(여러 장일 수 있습니다)에서 1소대 길드원의 닉네임과 투력(전투력)을 모두 읽습니다.',
   '2. 읽은 닉네임을 아래 [길드원 명단]과 비교합니다.',
   '   - 같은 사람이 분명하면 명단에 적힌 닉네임을 글자 하나 바꾸지 말고 그대로 씁니다(끝의 ³ᴼᴺ 같은 꼬리표, 모양이 비슷한 글자, 띄어쓰기 차이는 같은 사람으로 봅니다).',
   '   - 명단에 없는 사람이면 스크린샷에 보이는 닉네임을 그대로 씁니다.',
   '3. 투력은 쉼표 없는 정수로 적습니다. 같은 사람이 겹쳐 나오면 한 번만 적습니다.','',
   '[출력 형식]',
   '코드 블록 하나 안에, 한 줄에 한 명씩 "닉네임 | 투력" 으로만 적습니다. 번호·머리글·설명은 넣지 않습니다.',
   '예) 홍길동 | 123456789',
   '코드 블록 뒤에, 닉네임이나 숫자를 확신하지 못한 줄을 [확인 필요]로 따로 적습니다(없으면 "없음").','',
   '[길드원 명단] '+members.length+'명 · '+stamp(now)+' 기준',
   ...members.map(m=>m.nickname)].join('\n');
 }
 /** AI 답에서 JSON 부분만 꺼냅니다(코드 블록 표시나 앞뒤 설명이 붙어 있어도 됨). 없으면 빈 글. */
 function extractJson(text){const s=String(text??''),a=s.indexOf('{'),b=s.lastIndexOf('}');return a>=0&&b>a?s.slice(a,b+1):'';}
 /** 2026-12-09 사용자 요청: AI가 줄을 밀려 읽은 실수를 저장 전에 알려 줍니다.
     - 순위(rank)가 있으면: 순위가 겹치는지, 순위가 높은데 점수가 더 큰지(점수가 순위대로 내려가지 않음), 비어 있는 순위가 있는지
     - 순위가 없으면: 적힌 순서대로 점수가 내려가는지
     돌려주는 것: 경고 문장 목록(문제가 없으면 빈 목록). 저장을 막지는 않습니다(탈퇴한 사람 때문에 순위가 비는 것은 정상일 수 있음). */
 function rankWarnings(rows){
  if(!Array.isArray(rows)||!rows.length)return [];
  const fmtN=n=>Number(n).toLocaleString('ko-KR'),out=[],ranked=rows.filter(r=>Number.isSafeInteger(r&&r.rank)&&r.rank>0);
  if(!ranked.length){
   for(let i=1;i<rows.length;i++)if(rows[i].points>rows[i-1].points)out.push('점수가 순서대로 내려가지 않습니다: '+rows[i-1].nickname+' '+fmtN(rows[i-1].points)+'점 다음에 '+rows[i].nickname+' '+fmtN(rows[i].points)+'점');
   return out;
  }
  if(ranked.length<rows.length)out.push('순위(rank)가 빠진 줄이 '+(rows.length-ranked.length)+'개 있습니다.');
  const seen=new Map();for(const r of ranked){if(seen.has(r.rank))out.push(r.rank+'위가 두 번 들어 있습니다: '+seen.get(r.rank)+', '+r.nickname);else seen.set(r.rank,r.nickname);}
  const sorted=ranked.slice().sort((a,b)=>a.rank-b.rank);
  for(let i=1;i<sorted.length;i++){const a=sorted[i-1],b=sorted[i];if(b.points>a.points)out.push('점수가 순위와 맞지 않습니다: '+a.rank+'위 '+a.nickname+' '+fmtN(a.points)+'점보다 '+b.rank+'위 '+b.nickname+' '+fmtN(b.points)+'점이 더 큽니다. 줄이 밀렸는지 스크린샷과 대조해 주세요.');}
  const max=sorted[sorted.length-1].rank,missing=[];for(let k=1;k<=max;k++)if(!seen.has(k))missing.push(k);
  if(missing.length)out.push('들어가지 않은 순위: '+missing.join(', ')+'위 ('+missing.length+'명). 명단에서 나간 사람이거나 AI가 빠뜨린 사람입니다. AI의 [확인 필요] 목록과 맞는지 확인해 주세요.');
  return out;
 }
 /** 누적 횟수를 total 로 맞추려면 운행 기록 밖에서 더해 줄 횟수가 얼마여야 하는지. 음수면 그만큼은 줄일 수 없다는 뜻. */
 const extraFor=(total,rides,hasBaseline)=>total-rides-(hasBaseline?1:0);
 const tools={weeklyDates,weeklyPrompt,canyonPrompt,extractJson,extraFor,rankWarnings};
 if(typeof module!=='undefined'&&module.exports){module.exports=tools;return;}
 root.opsAdminTools=tools;

 // ---------- 화면 ----------
 const $=id=>document.getElementById(id);
 const notice=m=>{if(typeof showNotice==='function')showNotice(m);else alert(m);};
 const roster=()=>((typeof carriageVip!=='undefined'&&carriageVip.view?.members)||[]).filter(m=>m.current).map(m=>({memberId:m.memberId,nickname:m.nickname})).sort((a,b)=>a.nickname.localeCompare(b.nickname,'ko'));
 async function copy(text){
  try{await navigator.clipboard.writeText(text);return true;}catch{/* 아래 옛 방식으로 */}
  const t=document.createElement('textarea');t.value=text;t.setAttribute('readonly','');t.style.cssText='position:fixed;left:-9999px;top:0';document.body.appendChild(t);t.select();let ok=false;try{ok=document.execCommand('copy');}catch{ok=false;}t.remove();return ok;
 }
 async function copyPrompt(build){
  if(typeof ensureAdmin==='function'&&!ensureAdmin())return;
  try{if(typeof refreshCarriageVip==='function')await refreshCarriageVip(true);}catch{/* 받아 둔 명단으로 진행 */}
  const members=roster();if(!members.length)return notice('길드원 명단을 아직 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
  notice(await copy(build(members))?'지시문을 복사했습니다(길드원 '+members.length+'명 포함). 쓰시는 AI에 스크린샷과 함께 붙여 넣어 주세요.':'복사하지 못했습니다. 브라우저에서 복사를 허용한 뒤 다시 눌러 주세요.');
 }
 function initWeekly(){
  const panel=$('vipWeeklyPanel');if(!panel||$('vipWeeklyPrompt'))return !!panel;
  const row=panel.querySelector('.actions');if(!row)return false;
  row.insertAdjacentHTML('afterend','<div class="actions"><button type="button" class="btn ghost" id="vipWeeklyPrompt">AI용 지시문 복사</button></div>'
   +'<p class="sub">스크린샷으로 올리는 법: ① 지시문을 복사해 ② 쓰시는 AI에 길드전 점수 스크린샷과 함께 붙여 넣고 ③ AI가 준 JSON을 아래 칸에 붙여 넣거나 파일로 골라 ④ 검토 내용을 확인한 뒤 저장합니다. AI가 [확인 필요]로 적은 사람은 빠져 있으니 직접 확인해 주세요.</p>'
   +'<div class="field"><label for="vipWeeklyPaste">AI가 준 JSON 붙여넣기</label><textarea id="vipWeeklyPaste" rows="4" spellcheck="false" placeholder="{&quot;providedOn&quot;: … }"></textarea></div>'
   +'<div class="actions"><button type="button" class="btn ghost" id="vipWeeklyPasteReview">붙여넣은 내용 검토</button></div>');
  $('vipWeeklyPrompt').onclick=()=>copyPrompt(weeklyPrompt);
  const file=$('vipWeeklyFile');if(file&&typeof reviewVipSnapshot==='function')file.onchange=event=>reviewWithWarnings(event);
  // 붙여넣은 글은 파일을 고른 것과 똑같이 기존 검토 기능으로 넘깁니다(검토 규칙은 한 곳에만 둠)
  $('vipWeeklyPasteReview').onclick=()=>{const json=extractJson($('vipWeeklyPaste').value);if(!json)return notice('붙여넣은 내용에서 JSON을 찾지 못했습니다. AI가 준 { … } 부분을 통째로 붙여 넣어 주세요.');
   if(typeof reviewVipSnapshot!=='function')return notice('검토 기능을 불러오지 못했습니다. 새로 고침한 뒤 다시 시도해 주세요.');
   reviewWithWarnings({target:{files:[new File([json],'붙여넣기.json',{type:'application/json'})]}});};
  return true;
 }
 async function reviewWithWarnings(event){
  const f=event&&event.target&&event.target.files&&event.target.files[0];let text='';try{text=f?await f.text():'';}catch{text='';}
  await reviewVipSnapshot(event);
  let rows=null;try{rows=JSON.parse(text).rows;}catch{rows=null;}
  const warn=rankWarnings(rows),preview=$('vipWeeklyPreview');
  if(warn.length&&preview&&!$('vipWeeklySave').disabled)preview.textContent='⚠ 저장 전에 확인하세요\n- '+warn.join('\n- ')+'\n\n'+preview.textContent;
 }
 function initCanyon(){
  const box=$('canyonWeekFields');if(!box||$('canyonPrompt'))return !!box;
  box.insertAdjacentHTML('beforeend','<div class="actions"><button type="button" class="btn ghost" id="canyonPrompt">AI용 지시문 복사</button></div><div class="sub">지시문을 복사해 쓰시는 AI에 1소대 스크린샷과 함께 붙여 넣으면 "닉네임 | 투력" 줄로 답합니다. 그 줄을 위 칸에 붙여 넣고, AI가 [확인 필요]로 적은 줄은 직접 확인해 주세요.</div>');
  $('canyonPrompt').onclick=()=>copyPrompt(canyonPrompt);return true;
 }
 // ---------- VIP 기록 조정 ----------
 const today=()=>kst().toISOString().slice(0,10);
 const candidates=()=>typeof carriageMembers==='function'?carriageMembers().filter(m=>m.observedToday===true):[];
 const picked=()=>{const label=$('vipAdjustMember').value.trim();return label?candidates().find(m=>labelOfMember(m)===label)||null:null;};
 function renderAdjust(){
  const page=$('settings');if(!page)return false;
  let card=$('vipAdjustCard');
  if(!card){
   card=document.createElement('div');card.className='card';card.id='vipAdjustCard';
   card.innerHTML='<h2>VIP 기록 조정</h2><p class="sub">길드원 한 명의 마지막 VIP 날짜와 누적 횟수를 고칩니다. 날짜는 "그날 VIP를 1회 받은 것으로 침(기준 1회)"으로 넣으며, 실제 운행 기록은 바뀌지 않습니다. 바꾸기 전 자료는 자동으로 보관됩니다.</p>'
    +'<div class="field"><label for="vipAdjustMember">길드원 (닉네임을 입력해 고르세요)</label><input id="vipAdjustMember" list="vipAdjustList" autocomplete="off" placeholder="닉네임"><datalist id="vipAdjustList"></datalist></div>'
    +'<p class="sub" id="vipAdjustNow" role="status">길드원을 고르면 지금 값이 보입니다.</p>'
    +'<div class="formgrid"><div class="field"><label for="vipAdjustDate">마지막 VIP 날짜로 칠 날 (비우면 그대로)</label><input id="vipAdjustDate" type="date"></div>'
    +'<div class="field"><label for="vipAdjustCount">누적 횟수 (비우면 그대로)</label><input id="vipAdjustCount" inputmode="numeric" autocomplete="off"></div></div>'
    +'<div class="actions"><button type="button" class="btn primary" id="vipAdjustSave">조정 저장</button><button type="button" class="btn ghost" id="vipAdjustClear">넣어 둔 기준일 지우기</button></div>';
   page.appendChild(card);
   $('vipAdjustMember').addEventListener('input',showNow);$('vipAdjustMember').addEventListener('change',showNow);
   $('vipAdjustSave').onclick=()=>save(false);$('vipAdjustClear').onclick=()=>save(true);
  }
  $('vipAdjustList').innerHTML=candidates().map(m=>labelOfMember(m)).sort((a,b)=>a.localeCompare(b,'ko')).map(l=>'<option value="'+String(l).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))+'"></option>').join('');
  $('vipAdjustDate').max=today();showNow();return true;
 }
 function showNow(){
  const el=$('vipAdjustNow'),m=picked();if(!el)return;
  if(!m){el.textContent=$('vipAdjustMember').value.trim()?'명단에서 찾지 못했습니다. 목록에 나오는 닉네임을 골라 주세요.':'길드원을 고르면 지금 값이 보입니다.';return;}
  const h=carriageVipHistory(m),rides=vipRecordedCount(m.name),saved=state.vipBaseline?.[m.member_id]||null;
  el.textContent='지금: 누적 '+h.count+'회 (운행 기록 '+rides+'회 + 더해 준 횟수 '+vipCarryCount(m.name)+'회'+(h.baseline?' + 기준 1회':'')+') · 마지막 VIP '+(h.last||'없음')+(saved?' · 넣어 둔 기준일 '+saved:'');
 }
 async function save(clear){
  if(typeof ensureAdmin==='function'&&!ensureAdmin())return;
  const m=picked();if(!m)return notice('길드원을 목록에서 골라 주세요.');
  const label=labelOfMember(m),rides=vipRecordedCount(m.name),saved=state.vipBaseline?.[m.member_id]||null,body={memberId:m.member_id,mutation:crypto.randomUUID()},lines=[];
  if(clear){if(!saved)return notice('이 길드원에게는 넣어 둔 기준일이 없습니다.');body.baseline=null;lines.push('넣어 둔 기준일 '+saved+' 지우기');}
  else{
   const date=$('vipAdjustDate').value,countText=$('vipAdjustCount').value.trim().replace(/,/g,'');
   if(date){if(date>today())return notice('오늘까지의 날짜만 넣을 수 있습니다.');body.baseline=date;lines.push('마지막 VIP 날짜로 칠 날: '+date);}
   if(countText!==''){const total=Number(countText);if(!/^\d+$/.test(countText)||!Number.isSafeInteger(total))return notice('누적 횟수는 0 이상의 정수로 적어 주세요.');
    const base=!!(date||saved),extra=extraFor(total,rides,base);if(extra<0)return notice('운행 기록 '+rides+'회'+(base?'와 기준 1회':'')+'보다 적게는 줄일 수 없습니다.');
    body.resolution=extra;lines.push('누적 횟수: '+total+'회');}
   if(!lines.length)return notice('바꿀 날짜나 횟수를 적어 주세요.');
  }
  if(!await askConfirm(label+' 님의 VIP 기록을 조정할까요?\n'+lines.join('\n')+'\n바꾸기 전 자료는 자동으로 보관됩니다.'))return;
  const button=$(clear?'vipAdjustClear':'vipAdjustSave');button.disabled=true;
  try{await sharedRequest('/api/carriage/adjust',{method:'POST',body:JSON.stringify(body)});await sharedRefresh(true);if(typeof refreshCarriageVip==='function')await refreshCarriageVip(true).catch(()=>{});
   $('vipAdjustDate').value='';$('vipAdjustCount').value='';showNow();notice(label+' 님의 VIP 기록을 조정했습니다.');}
  catch(e){notice('조정을 저장하지 못했습니다. '+(e&&e.message?e.message:''));}
  finally{button.disabled=false;}
 }
 function init(tries=0){
  const done=[initWeekly(),initCanyon(),renderAdjust()].every(Boolean);
  if(!done&&tries<40)return setTimeout(()=>init(tries+1),250); // 다른 파일이 카드를 만든 뒤에 붙입니다
  document.querySelectorAll('[data-tab="settings"]').forEach(b=>b.addEventListener('click',()=>{initWeekly();renderAdjust();}));
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>init(),{once:true});else init();
})(typeof window!=='undefined'?window:globalThis);
