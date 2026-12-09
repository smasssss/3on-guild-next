/* 공지 계정 관리 (2026-12-09 사용자 결정) — 관리설정 안의 카드
   공지 페이지(notice.html)에서 각자 만든 아이디 목록을 보고, 비밀번호를 잊은 사람의 비밀번호를 새로 정해 줍니다.
   새 비밀번호를 정하면 그 아이디의 기존 로그인은 모두 끝나고, 템플릿은 그대로 남습니다. 관리자만 쓸 수 있습니다. */
(function(){'use strict';
 const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 /* global sharedRequest, ensureAdmin, showNotice */
 const say=m=>{if(typeof showNotice==='function')showNotice(m);else alert(m);};
 async function load(){if(typeof ensureAdmin==='function'&&!ensureAdmin())return;const box=$('naList');box.innerHTML='<p class="sub">불러오는 중…</p>';
  try{const r=await sharedRequest('/api/notice',{method:'POST',body:JSON.stringify({action:'admin-users'})});show(r.accounts||[]);}catch(e){box.innerHTML='<p class="sub">불러오지 못했습니다. '+esc(e.message)+'</p>';}}
 function show(list){const box=$('naList');
  box.innerHTML=list.length?'<table class="na-table"><thead><tr><th>아이디</th><th>만든 날</th><th>템플릿</th><th></th></tr></thead><tbody>'+list.map(a=>'<tr><td><b>'+esc(a.id)+'</b></td><td>'+esc(String(a.createdAt||'').slice(0,10))+'</td><td>'+a.templates+(a.trash?' (휴지통 '+a.trash+')':'')+'</td><td><button type="button" class="btn ghost" data-reset="'+esc(a.id)+'">비밀번호 초기화</button></td></tr>').join('')+'</tbody></table>':'<p class="sub">아직 만든 아이디가 없습니다.</p>';
  box.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>reset(b.dataset.reset));}
 async function reset(id){const pw=prompt(id+' 님의 새 비밀번호를 적어 주세요 (6자 이상). 본인에게 전해 주고, 로그인한 뒤 바꾸라고 알려 주세요.');if(pw===null)return;
  if(pw.length<6)return say('비밀번호는 6자 이상이어야 합니다.');
  try{const r=await sharedRequest('/api/notice',{method:'POST',body:JSON.stringify({action:'admin-reset',id,password:pw})});show(r.accounts||[]);say(r.reset+' 님의 비밀번호를 새로 정했습니다. 기존 로그인은 모두 끝났습니다.');}catch(e){say(e.message);}}
 function init(){const page=$('settings');if(!page||$('noticeAccountsCard'))return;const card=document.createElement('div');card.className='card';card.id='noticeAccountsCard';
  card.innerHTML='<h2>공지 계정 관리</h2><p class="sub">공지 페이지에서 각자 만든 아이디 목록입니다. 비밀번호를 잊은 사람이 있으면 "비밀번호 초기화"로 새 비밀번호를 정해 주세요. 템플릿은 그대로 남습니다.</p><div class="actions"><button type="button" class="btn primary" id="naLoad">아이디 목록 불러오기</button></div><div id="naList"></div>';
  page.append(card);$('naLoad').onclick=load;}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
