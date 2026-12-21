/* 공개 공지 페이지(notice.html)의 '이번주 길드마차 로테이션' 공지 (2026-12-21 사용자 요청: "공지 오픈된 곳에 길드마차 vip 공지글도 선택할 수 있게")
   마차장 순번·VIP 후보 순서 계산은 관리 페이지(carriage-notice.js)와 똑같아야 하므로 계산을 새로 만들지 않고,
   '마차 공지'를 고를 때만 관리 페이지를 보이지 않는 창으로 한 번 열어 그 계산을 그대로 빌려 씁니다.
   - 읽기만 하며 사이트 자료(DB)는 바꾸지 않습니다. 관리 페이지의 자료 창구는 원래 누구나 읽을 수 있는 것만 씁니다.
   - 숨은 창은 페이지당 한 번만 열고, 다시 고르면 그 창의 최신 자료로 다시 계산합니다. */
(function(root){'use strict';
 const SRC='/legacy.html?embed=notice',WAIT_MS=45000,DAY_KO=['월','화','수','목','금','토','일'],DAY_EN=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
 let frame=null,ready=null;
 function open(){
  if(ready)return ready;
  frame=document.createElement('iframe');frame.src=SRC;frame.title='마차 공지 계산';frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;
  frame.style.cssText='position:absolute;width:1px;height:1px;left:-9999px;top:0;border:0;opacity:0;pointer-events:none';
  document.body.appendChild(frame);
  ready=new Promise((resolve,reject)=>{const t0=Date.now();
   const tick=()=>{let cn=null;try{cn=frame.contentWindow&&frame.contentWindow.carriageNotice;}catch{/* 아직 열리는 중 */}
    if(cn&&typeof cn.ready==='function'&&cn.ready())return resolve(cn);
    if(Date.now()-t0>WAIT_MS){ready=null;frame.remove();frame=null;return reject(Error('마차 자료를 불러오는 데 시간이 너무 오래 걸립니다. 잠시 뒤 다시 골라 주세요.'));}
    setTimeout(tick,300);};tick();});
  return ready;
 }
 let inner=null;
 root.carriageNotice={DAY_KO,DAY_EN,remote:true,
  async build(){inner=await open();return inner.build();},
  code(days,title){if(!inner)throw Error('마차 자료를 아직 불러오지 못했습니다.');return inner.code(days,title);}};
})(window);
