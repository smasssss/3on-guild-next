/* 관리설정 메뉴 (2026-12-09 사용자 결정)
   관리설정에 카드가 줄줄이 이어져 보기 불편하므로, 처음에는 할 일 버튼(이름 + 무엇을 하는지 한 줄)만 보여 주고
   버튼을 누르면 그 설정 하나만 한 페이지로 보여 줍니다(위에 '관리설정 목록' 버튼).
   - 버튼 순서와 이름은 사용자가 정한 대로입니다. 목록에 없는 카드가 새로 붙으면 맨 뒤에 그 카드 제목으로 들어갑니다.
   - 버튼마다 바로 들어가는 주소가 있습니다: legacy.html?admin=<이름>#settings (예: ?admin=notice).
     주소 끝의 #settings 는 사이트가 관리설정 탭과 관리자 로그인을 고르는 원래 방식이라 그대로 둡니다.
   - 카드는 지우거나 옮기지 않고 보이기만 바꿉니다(기존 기능과 버튼 연결은 그대로).
   - '관리설정' 탭을 다시 누르면 목록으로 돌아갑니다. */
(function(root){'use strict';
 // slug: 주소에 쓰는 이름, find: 화면의 카드(이름표 또는 카드 제목으로 찾음)
 const MENU=[
  {slug:'notice',id:'nsCard',icon:'📢',label:'길드 공지 만들기',desc:'일정을 적으면 게임 공지 창에 붙여 넣을 글을 만들어 줍니다.'},
  {slug:'weekly',id:'vipWeeklyPanel',icon:'📊',label:'길드전 주간 포인트 입력',desc:'토·일요일 길드전 점수를 올려 다음 주 VIP 자격에 반영합니다.'},
  {slug:'collect',id:'settingsGrowthAuto',icon:'🔄',label:'자동 수집 상태 확인',desc:'매시간 길드원 명단·전투력을 잘 받아 오는지 확인합니다.'},
  {slug:'backup',title:'공유 저장소',icon:'💾',label:'자료 백업 · 새로고침',desc:'전체 기록 백업 파일 내려받기, 최신 자료 다시 불러오기, 관리자 로그아웃.'},
  {slug:'canyon',id:'canyonAdminCard',icon:'🛡️',label:'협곡대전 전투력 입력',desc:'1소대 스크린샷의 닉네임·투력을 주차별로 등록하고 백업합니다.'},
  {slug:'carriage-members',id:'rotationEditor',icon:'🐴',label:'마차장 명단 편집',desc:'마차장을 맡을 길드원을 넣고 빼고 순서를 바꿉니다.'},
  {slug:'carriage-rotation',title:'로테이션 기준 설정',icon:'🔁',label:'마차장 로테이션 설정',desc:'다음 마차장 차례를 누구부터 이어 갈지 정합니다.'},
  {slug:'vip-adjust',id:'vipAdjustCard',icon:'✏️',label:'VIP 기록 변경',desc:'길드원 한 명의 마지막 VIP 날짜와 누적 횟수를 고칩니다.'},
  {slug:'vip-threshold',id:'vipThresholdCard',icon:'🎯',label:'VIP 기준 점수',desc:'VIP 대상이 되는 길드전 점수 기준을 정합니다.'},
  // 2026-12-09 사용자 결정으로 추가(사용자가 정한 순서 뒤에 붙임)
  {slug:'notice-accounts',id:'noticeAccountsCard',icon:'👤',label:'공지 계정 관리',desc:'공지 페이지 아이디 목록을 보고, 비밀번호를 잊은 사람의 비밀번호를 새로 정합니다.'},
 ];
 const SKIP=new Set(['settingsRetired','adminMenu','adminBack']);
 const headOf=el=>{const h=el.querySelector('h2,h3,summary');return h?h.textContent.trim().replace(/\s+/g,' '):'';};
 /** 화면의 카드들을 메뉴 항목과 짝지음. 돌려주는 것: [{el, item}] (사용자가 정한 순서, 그 뒤에 목록에 없는 카드) */
 function panelsOf(section){
  const list=[...section.children].filter(el=>!SKIP.has(el.id)&&!el.hasAttribute('hidden')&&el.tagName!=='SCRIPT'),used=new Set(),out=[];
  for(const item of MENU){const el=list.find(e=>!used.has(e)&&(item.id?e.id===item.id:headOf(e)===item.title));if(el){used.add(el);out.push({el,item});}}
  for(const el of list)if(!used.has(el))out.push({el,item:{slug:'',icon:'⚙️',label:headOf(el)||'설정',desc:''}});
  return out;
 }
 /** 메뉴 항목 하나의 바로가기 주소(사이트 주소 기준) */
 const linkOf=(slug,base)=>new URL('legacy.html?admin='+encodeURIComponent(slug)+'#settings',base).href;
 const api={MENU,panelsOf,linkOf};
 if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
 const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let current=null,section=null,menu=null,back=null;
 const keyOf=p=>p.item.slug||p.el.id;
 function setAddress(slug){try{const u=new URL(location.href);if(slug)u.searchParams.set('admin',slug);else u.searchParams.delete('admin');if(u.href!==location.href)history.replaceState(history.state,'',u.href);}catch{/* 주소를 바꿀 수 없는 환경 */}}
 function draw(){
  const panels=panelsOf(section);let k=0;
  for(const p of panels)if(!p.el.id){while($('adminPanel'+(++k)));p.el.id='adminPanel'+k;} // 이름표가 없는 카드에 이름표를 붙임
  menu.innerHTML='<h2>관리설정</h2><p class="sub">할 일을 고르세요. 버튼마다 바로 들어가는 주소도 있어서, 즐겨찾기해 두면 편합니다.</p><div class="admin-menu-grid">'
   +panels.map(p=>'<button type="button" class="admin-tile" data-admin-open="'+esc(keyOf(p))+'"><span class="admin-tile-icon" aria-hidden="true">'+p.item.icon+'</span><span class="admin-tile-text"><b>'+esc(p.item.label)+'</b>'+(p.item.desc?'<small>'+esc(p.item.desc)+'</small>':'')+'</span></button>').join('')+'</div>';
  menu.querySelectorAll('[data-admin-open]').forEach(b=>b.onclick=()=>open(b.dataset.adminOpen));
  const now=panels.find(p=>keyOf(p)===current);
  for(const p of panels)p.el.classList.toggle('admin-page-off',p!==now);
  menu.classList.toggle('admin-page-off',!!now);back.classList.toggle('admin-page-off',!now);
  if(now){back.querySelector('b').textContent=now.item.label;back.querySelector('[data-admin-copy]').hidden=!now.item.slug;}
 }
 function open(key){const p=panelsOf(section).find(x=>keyOf(x)===key||x.el.id===key);if(!p)return;current=keyOf(p);draw();setAddress(p.item.slug);try{root.scrollTo({top:0});}catch{/* 오래된 브라우저 */}}
 function close(){current=null;draw();setAddress('');}
 async function copyLink(){
  const link=linkOf(current,location.href);let ok=false;
  try{await navigator.clipboard.writeText(link);ok=true;}catch{/* 아래 안내 */}
  const msg=ok?'이 페이지 주소를 복사했습니다.\n'+link:'이 페이지 주소:\n'+link;
  if(typeof showNotice==='function')showNotice(msg);else alert(msg);
 }
 function init(){
  section=$('settings');if(!section){setTimeout(init,250);return;}if($('adminMenu'))return;
  menu=document.createElement('div');menu.id='adminMenu';menu.className='card';
  back=document.createElement('div');back.id='adminBack';back.className='admin-back admin-page-off';
  back.innerHTML='<button type="button" class="btn ghost" data-admin-list>← 관리설정 목록</button><b></b><button type="button" class="btn ghost admin-copy" data-admin-copy>주소 복사</button>';
  back.querySelector('[data-admin-list]').onclick=close;back.querySelector('[data-admin-copy]').onclick=copyLink;
  section.prepend(back);section.prepend(menu);
  // 다른 파일이 카드를 붙이면 메뉴를 다시 그림(그리는 동안 생긴 변화로 다시 그리지 않게 잠깐 멈춤)
  let busy=false;new MutationObserver(()=>{if(busy)return;busy=true;requestAnimationFrame(()=>{draw();busy=false;});}).observe(section,{childList:true});
  document.querySelectorAll('[data-tab="settings"]').forEach(b=>b.addEventListener('click',close));
  // 바로가기 주소(?admin=...)로 들어오면 그 페이지를 엽니다. 카드가 나중에 붙을 수 있어 잠시 기다립니다.
  let want='';try{want=new URL(location.href).searchParams.get('admin')||'';}catch{want='';}
  draw();
  if(want){let tries=0;const t=setInterval(()=>{if(panelsOf(section).some(p=>p.item.slug===want)){clearInterval(t);open(want);}else if(++tries>40)clearInterval(t);},250);}
 }
 root.adminMenu={open:key=>open(key),close:()=>close()};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window!=='undefined'?window:globalThis);
