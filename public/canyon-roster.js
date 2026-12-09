/* 협곡대전 1소대를 매시간 갱신되는 길드원 명단에 맞춰 보여 줍니다 (2026-12-09 사용자 결정)
   - 저장된 주차 기록(그 주 스크린샷의 닉네임·투력)은 고치지 않습니다. 화면에 보일 때만 같은 사람을 찾아
     '지금 닉네임'으로 보여 주고, 지금 명단에 없는 사람은 '(탈퇴)'로 표시합니다.
   - 메모는 닉네임이 바뀌어도 같은 사람이면 이어서 보입니다(그 사람의 메모 중 가장 최근에 고친 것).
   - 새로 등록하는 명단은, 지금 명단에서 찾은 사람을 회원 번호로 연결해 저장합니다(id 'guild:@회원번호').
     찾지 못한 닉네임은 지금까지처럼 저장합니다(억지로 맞추지 않음).
   사람 찾는 순서: 'guild:@회원번호' → 'guild:옛 이름'(성장추적의 이름) → 스크린샷 닉네임이 명단 닉네임과 정확히 같을 때. */
(function(root){'use strict';
 const strip=n=>String(n||'').replace(/[³ᴼᴺ₃ₒₙ]/g,'').replace(/[\sㅤ]/g,'').toLowerCase();
 /** members: [{memberId,nickname,canonical,current}] (매시간 명단), growth: [{member_id,name,displayName}] (성장추적 자료) */
 function makeResolver(members,growth){
  const byId=new Map(),byCanon=new Map(),byNick=new Map(),byLoose=new Map();
  const add=(map,key,id)=>{if(!key)return;const v=map.get(key);map.set(key,v===undefined||v===id?id:null);}; // 둘 이상이면 null(모호함)
  for(const m of members||[]){byId.set(m.memberId,{nickname:m.nickname,current:!!m.current});add(byCanon,m.canonical,m.memberId);add(byNick,m.nickname,m.memberId);if(m.current)add(byLoose,strip(m.nickname),m.memberId);}
  for(const g of growth||[]){if(!g.member_id)continue;if(!byId.has(g.member_id))byId.set(g.member_id,{nickname:g.displayName||g.name,current:null});add(byCanon,g.name,g.member_id);add(byNick,g.displayName||g.name,g.member_id);}
  function personOf(entry){
   const id=String(entry&&entry.id||'');
   if(id.startsWith('guild:@'))return byId.has(id.slice(7))?id.slice(7):null;
   if(id.startsWith('guild:')){const p=byCanon.get(id.slice(6));if(p)return p;}
   return byNick.get(String(entry&&entry.nickname||'').trim())||null;
  }
  /** 화면에 보일 이름. 지금 명단에서 빠진 사람은 '(탈퇴)'를 붙임. 찾지 못하면 null */
  function displayOf(entry){const p=personOf(entry),m=p&&byId.get(p);if(!m)return null;return m.nickname+(m.current===false?' (탈퇴)':'');}
  /** 새로 등록할 닉네임 → 지금 명단의 회원 번호(정확히 같거나, 꼬리표·띄어쓰기·대소문자만 다르고 한 사람뿐일 때). 없으면 null */
  function identify(nickname){const n=String(nickname||'').trim(),exact=byNick.get(n);if(exact&&byId.get(exact)?.current)return exact;return byLoose.get(strip(n))||null;}
  /** 같은 사람의 메모 중 가장 최근에 고친 것. 없으면 null */
  function memoOf(entry,memos){
   const p=personOf(entry),own=memos[entry.id];if(!p)return own||null;let best=own||null;
   for(const [key,memo] of Object.entries(memos||{})){if(key===entry.id||!memo)continue;if(personOf({id:key,nickname:memo.nickname})!==p)continue;if(!best||String(memo.updatedAt||'')>String(best.updatedAt||''))best=memo;}
   return best;
  }
  return {personOf,displayOf,identify,memoOf};
 }
 const api={makeResolver,strip};
 if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
 root.canyonRoster=api;

 // ---------- 화면: 기존 협곡대전 기능을 감싸서 이름·메모·새 등록만 바꿈 ----------
 const resolver=()=>makeResolver((typeof carriageVip!=='undefined'&&carriageVip.view?.members)||[],typeof GROWTH!=='undefined'?[...(GROWTH.archivedMembers||[]),...(GROWTH.members||[])]:[]);
 function install(){
  if(typeof canyonDisplay!=='function'||typeof canyonMemo!=='function'||typeof canyonIdentity!=='function')return false;
  const baseDisplay=canyonDisplay,baseMemo=canyonMemo,baseIdentity=canyonIdentity;
  root.canyonDisplay=m=>{try{return resolver().displayOf(m)||baseDisplay(m);}catch{return baseDisplay(m);}};
  root.canyonIdentity=nickname=>{try{const id=resolver().identify(nickname);if(id)return 'guild:@'+id;}catch{/* 기존 방식으로 */}return baseIdentity(nickname);};
  // canyonMemo(id) 는 id 만 받으므로, 지금 보고 있는 주차에서 그 id 의 줄을 찾아 같은 사람의 메모를 봅니다
  root.canyonMemo=id=>{try{const memos=canyonStores.memos.data.members||{},row=(canyonStores.power.data.weeks||[]).flatMap(w=>w.members).find(m=>m.id===id)||{id};const memo=resolver().memoOf(row,memos);return memo?memo.text||'':'';}catch{return baseMemo(id);}};
  return true;
 }
 function init(tries=0){
  if(!install()){if(tries<40)setTimeout(()=>init(tries+1),250);return;}
  // 매시간 명단을 받아 오면 협곡대전 화면을 다시 그림
  const redraw=()=>{try{if(typeof renderCanyon==='function')renderCanyon();}catch{/* 화면이 아직 없음 */}};
  const wait=async()=>{for(let k=0;k<60&&!(typeof carriageVip!=='undefined'&&carriageVip.view);k++)await new Promise(r=>setTimeout(r,500));redraw();};
  wait();document.querySelectorAll('[data-tab="canyon"]').forEach(b=>b.addEventListener('click',redraw));
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>init(),{once:true});else init();
})(typeof window!=='undefined'?window:globalThis);
