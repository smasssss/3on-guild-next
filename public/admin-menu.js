/* 관리설정 메뉴 (2026-12-09 사용자 결정)
   관리설정에 카드가 줄줄이 이어져 보기 불편하므로, 처음에는 설정 이름을 버튼으로만 보여 주고
   버튼을 누르면 그 설정 하나만 한 페이지로 보여 줍니다(위에 '관리설정 목록으로' 버튼).
   - 맨 위 버튼은 '길드 공지 만들기'. 나머지는 화면에 붙은 순서대로.
   - 카드는 지우거나 옮기지 않고 보이기만 바꿉니다(기존 기능과 버튼 연결은 그대로).
   - 다른 파일이 나중에 붙이는 카드도 자동으로 메뉴에 들어갑니다.
   - '관리설정' 탭을 다시 누르면 목록으로 돌아갑니다. */
(function(root){'use strict';
 const FIRST=['nsCard'],SKIP=new Set(['settingsRetired','adminMenu','adminBack']);
 const NAMES={settingsGrowthAuto:'자동 수집 상태'};
 /** 카드 하나의 버튼 이름: 정해 둔 이름 → 카드 안 첫 제목 */
 function titleOf(el){if(NAMES[el.id])return NAMES[el.id];const h=el.querySelector('h2,h3,summary');return h?h.textContent.trim().replace(/\s+/g,' '):'설정';}
 /** 메뉴에 넣을 카드들(맨 위 버튼을 앞으로) */
 function panelsOf(section){
  const list=[...section.children].filter(el=>!SKIP.has(el.id)&&!el.hasAttribute('hidden')&&el.tagName!=='SCRIPT');
  return [...FIRST.map(id=>list.find(el=>el.id===id)).filter(Boolean),...list.filter(el=>!FIRST.includes(el.id))];
 }
 const api={titleOf,panelsOf};
 if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
 const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let current=null,section=null,menu=null,back=null;
 function draw(){
  const panels=panelsOf(section);let k=0;for(const el of panels)if(!el.id){while($('adminPanel'+(++k)));el.id='adminPanel'+k;} // 이름표가 없는 카드에 이름표를 붙임
  menu.innerHTML='<h2>관리설정</h2><p class="sub">설정할 항목을 고르세요.</p><div class="admin-menu-grid">'+panels.map(el=>'<button type="button" class="btn ghost" data-admin-open="'+esc(el.id)+'">'+esc(titleOf(el))+'</button>').join('')+'</div>';
  menu.querySelectorAll('[data-admin-open]').forEach(b=>b.onclick=()=>open(b.dataset.adminOpen));
  for(const el of panels)el.classList.toggle('admin-page-off',el.id!==current);
  menu.classList.toggle('admin-page-off',!!current);back.classList.toggle('admin-page-off',!current);
  if(current){const el=$(current);back.querySelector('b').textContent=el?titleOf(el):'';}
 }
 function open(id){if(!$(id))return;current=id;draw();try{root.scrollTo({top:0});}catch{/* 오래된 브라우저 */}}
 function close(){current=null;draw();}
 function init(){
  section=$('settings');if(!section){setTimeout(init,250);return;}if($('adminMenu'))return;
  menu=document.createElement('div');menu.id='adminMenu';menu.className='card';
  back=document.createElement('div');back.id='adminBack';back.className='admin-back admin-page-off';back.innerHTML='<button type="button" class="btn ghost">← 관리설정 목록</button><b></b>';
  back.querySelector('button').onclick=close;
  section.prepend(back);section.prepend(menu);
  // 다른 파일이 카드를 붙이면 메뉴를 다시 그림(그리는 동안 생긴 변화로 다시 그리지 않게 잠깐 멈춤)
  let busy=false;new MutationObserver(()=>{if(busy)return;busy=true;requestAnimationFrame(()=>{draw();busy=false;});}).observe(section,{childList:true});
  document.querySelectorAll('[data-tab="settings"]').forEach(b=>b.addEventListener('click',close));
  draw();
 }
 root.adminMenu={open:id=>open(id),close:()=>close()};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window!=='undefined'?window:globalThis);
