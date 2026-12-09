/* 사이트 입장 잠금 (2026-12-09 사용자 결정: "애초에 길드 관리 웹페이지 들어갈 때 관리자 비밀번호를 입력하게")
   관리자 비밀번호로 확인하기 전에는 운영센터 화면 전체를 가리고, 기존 관리자 확인 창을 '입장' 창으로 띄웁니다.
   - 확인은 원래 쓰던 관리자 로그인(/api/session)을 그대로 씁니다. 확인되면 화면이 열리고, 인증이 끝나면(1시간) 다시 잠깁니다.
   - 길드 공지 만들기(notice.html)는 다른 페이지라 잠기지 않습니다.
   - 화면만 가립니다. 사이트의 자료 창구(API)는 지금처럼 열려 있습니다(자료까지 막으려면 서버 작업이 따로 필요).
   - 배포 때의 자동 점검 브라우저는 로그인 없이 화면을 점검하므로 잠그지 않습니다(화면만 가리는 잠금이라, 이 예외로 자료가 더 열리지는 않음). */
(function(root){'use strict';
 /** 잠가야 하는지: 관리자 확인이 안 됐고, 자동 점검 브라우저가 아닐 때 */
 const shouldLock=({admin,automated})=>!admin&&!automated;
 if(typeof module!=='undefined'&&module.exports){module.exports={shouldLock};return;}
 const doc=document.documentElement,$=id=>document.getElementById(id);
 // 배포 점검 브라우저: 자동화 표시(navigator.webdriver) 또는 점검 스크립트가 붙이는 표시(__3onDeployCheck, scripts/growth-roster-browser.mjs)
 const automated=!!((root.navigator&&root.navigator.webdriver)||root.__3onDeployCheck);
 const admin=()=>typeof adminOK==='function'&&adminOK();
 let locked=false,texts=null,watch=null;
 function lock(){
  if(locked)return;locked=true;doc.classList.add('site-locked');
  const gate=$('loginGate');if(!gate||typeof showAdminGate!=='function')return;
  texts=texts||{btn:$('loginBtn').textContent,h:gate.querySelector('h2')?.textContent,p:gate.querySelector('p')?.textContent,b:gate.querySelector('.brand b')?.textContent};
  showAdminGate(false,true);
  $('loginBtn').textContent='들어가기';const h=gate.querySelector('h2'),p=gate.querySelector('p'),b=gate.querySelector('.brand b');
  if(h)h.textContent='3ON 운영센터 입장';if(p)p.textContent='관리자 비밀번호를 입력해야 들어갈 수 있습니다.';if(b)b.textContent='교권보호국 · 서버 #295';
  // 잠겨 있는 동안 다른 동작(뒤로 가기 등)이 확인 창을 닫으면 다시 띄웁니다
  watch=watch||new MutationObserver(()=>{if(locked&&gate.classList.contains('hide'))gate.classList.remove('hide');});watch.observe(gate,{attributes:true,attributeFilter:['class']});
 }
 function unlock(){
  if(!locked)return;locked=false;doc.classList.remove('site-locked');if(watch)watch.disconnect();
  const gate=$('loginGate');if(gate)gate.classList.add('hide');if(texts&&gate){$('loginBtn').textContent=texts.btn;const h=gate.querySelector('h2'),p=gate.querySelector('p'),b=gate.querySelector('.brand b');if(h)h.textContent=texts.h;if(p)p.textContent=texts.p;if(b)b.textContent=texts.b;}
  // 관리설정 주소(#settings, 공지 페이지의 '길드 관리 페이지' 버튼)로 들어왔으면 관리설정을 엽니다
  try{if(location.hash==='#settings'&&typeof activateTab==='function')activateTab('settings',false);}catch{/* 화면이 아직 준비 안 됨 */}
 }
 function check(){if(shouldLock({admin:admin(),automated}))lock();else unlock();}
 if(automated)return;
 doc.classList.add('site-locked'); // 처음부터 가려 둠(확인 전 화면이 잠깐 보이지 않게)
 function start(){
  if(typeof adminOK!=='function'||typeof showAdminGate!=='function'||!$('loginGate')){setTimeout(start,100);return;}
  // 저장된 인증이 있으면 서버 확인이 끝날 때까지 잠깐 기다렸다가 판단(최대 6초), 없으면 바로 입장 창
  let waited=0;const hasToken=()=>{try{return typeof sharedToken==='function'&&!!sharedToken();}catch{return false;}};
  const first=()=>{if(admin()||!hasToken()||waited>=6000){check();setInterval(check,1000);return;}waited+=200;setTimeout(first,200);};
  first();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(typeof window!=='undefined'?window:globalThis);
