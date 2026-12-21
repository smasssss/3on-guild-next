/* 이번주 길드마차 로테이션 공지 (2026-12-09 사용자 요청)
   관리 페이지의 공지 만들기 안 '마차 로테이션 공지' 탭이 씁니다. 버튼 하나로 이번 주(한국 기준 월~일) 공지를 만듭니다.
   - 저장된 운행 기록이 있는 날: 그 기록의 마차장·VIP.
   - 기록이 없는 날: 마차장은 기본 순번대로, VIP는 화면의 VIP 후보 순서대로 예상해서 채웁니다(사용자: "예상으로 채워야지").
     지난 날인데 기록이 없으면 예정대로 진행된 것으로 보고 그 주 월요일의 순번부터 이어서 채웁니다(2026-12-09 사용자 결정).
   - 2026-12-09 사용자 결정: '(예상)' 표시는 하지 않고, '마차장 / VIP'는 제목 아래에 한 번만 씁니다.
   - 2026-12-09 사용자 결정: 예상으로 채울 때 현재 명단에 없는 기본 마차장(탈퇴 등)은 건너뛰고 다음 순번으로 넘기며,
     건너뛴 사람은 화면에 '확인해 주세요' 안내로 알려 줍니다(게임 공지 글에는 넣지 않음). 저장된 기록은 그대로 씁니다.
   - 이름은 저장된 글자가 아니라 매시간 받는 최신 명단(API·.gg)의 닉네임으로 바꿔 씁니다. 저장된 기록은 바꾸지 않습니다.
   읽기만 하며 사이트 자료(DB)는 바꾸지 않습니다. */
(function(root){'use strict';
 const DAY_KO=['월','화','수','목','금','토','일'],DAY_EN=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
 const todayKst=(now=Date.now())=>new Date(now+9*3_600_000).toISOString().slice(0,10);
 const addDays=(d,k)=>new Date(Date.parse(d+'T00:00:00Z')+k*86_400_000).toISOString().slice(0,10);
 /** 한국 날짜가 속한 주의 월~일 */
 function weekOf(today){const dow=(new Date(today+'T00:00:00Z').getUTCDay()+6)%7;const mon=addDays(today,-dow);return DAY_KO.map((_,i)=>addDays(mon,i));}
 /** 요일별 마차장·VIP. records: {날짜:{leader,vip,baseIndex}} (baseIndex: 기본 순번 기록이면 그 사람의 순번 위치, 아니면 -1),
     rotation: 기본 마차장(순번 순서) — 이름 또는 {name, present:false(현재 명단에 없음)}, pointer: 그 주 월요일 시작 때의 다음 기본 순번,
     queue: VIP 후보 이름(순서대로). 돌려주는 배열의 skipped에는 건너뛴 사람 이름이 들어 있습니다. */
 function plan({week,records,rotation,pointer,queue}){
  const rot=rotation.map(e=>typeof e==='string'?{name:e,present:true}:{name:e.name,present:e.present!==false}),skipped=[];
  let p=pointer||0,q=0;
  const days=week.map(date=>{const r=records[date];
   if(r){if(r.baseIndex>=0)p=r.baseIndex+1;return {date,leader:r.leader||'',vip:r.vip||'',kind:'saved'};}
   let leader='';
   for(let n=0;n<rot.length;n++){const e=rot[p%rot.length];p++;if(e.present){leader=e.name;break;}if(!skipped.includes(e.name))skipped.push(e.name);}
   return {date,leader,vip:queue[q++]||'',kind:'predicted'};});
  days.skipped=skipped;return days;
 }
 const clean=s=>String(s||'').replace(/[<>]/g,'').trim();
 /** 게임에 붙여 넣을 글(2026-12-09에 쓰던 양식, 기본값 서식은 빼서 공지 칸을 아낌) */
 function code(days,title='이번주 길드마차 로테이션'){
  const L=[`<size=120%><cspace=2px><color=#30343B>${clean(title)}</color></cspace></size>`,'<size=90%>마차장 / VIP</size>'];
  days.forEach((d,i)=>{L.push('<size=40%> </size>',`<size=120%><color=#328F8A>${DAY_KO[i]}(${DAY_EN[i]})</color></size>`,`${clean(d.leader)||'미정'} / ${clean(d.vip)||'미정'}`);});
  L[0]='<align=center>'+L[0];L.push('</align>');return L.join('\n');
 }
 const api={weekOf,plan,code,DAY_KO,DAY_EN};
 if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}

 // ---------- 관리 페이지의 자료 모으기 ----------
 /* global state, carriageMembers, labelOfMember, currentLabel, rotationMembers, rotationNames, canonicalOf, pointerFromRecords, refreshCarriageVip, carriageVipStatus, carriageVipHistory, carriageVipOrder */
 const byId=id=>carriageMembers().find(m=>m.member_id===id);
 const nameOfId=(id,fallback)=>{const m=id&&byId(id);return m?labelOfMember(m):currentLabel(fallback||'');};
 /** 이번 주 공지에 쓸 요일별 마차장·VIP를 만듭니다(VIP 후보 자료는 화면과 같이 한 시간에 한 번만 받아 옴) */
 async function build(now=Date.now()){
  await refreshCarriageVip();
  const today=todayKst(now),week=weekOf(today),records={},names=rotationNames().map(canonicalOf);
  for(const r of state.records||[])if(week.includes(r.date))records[r.date]={baseIndex:r.type==='base'?names.indexOf(canonicalOf(r.leaderCanonical||r.leader)):-1,leader:currentLabel(r.leaderCanonical||r.leader),vip:r.vipMemberId?nameOfId(r.vipMemberId,r.vipCanonical||r.vip):(r.vipCanonical||r.vip?currentLabel(r.vipCanonical||r.vip):'')};
  const rotation=rotationMembers().map(e=>{const m=byId(e.memberId);return {name:nameOfId(e.memberId,e.name),present:!!m&&m.observedToday===true};});
  const queue=carriageMembers().filter(m=>m.observedToday===true).map(m=>{const status=carriageVipStatus(m);return {m,...carriageVipHistory(m,status),status};}).filter(x=>x.status.eligible).sort(carriageVipOrder).map(x=>labelOfMember(x.m));
  // 그 주 월요일 시작 때의 순번: 월요일 전 기록만으로 계산(화면의 순번 계산과 같은 방식)
  const pointer=pointerFromRecords((state.records||[]).filter(r=>r.date<week[0]),0,state);
  return plan({week,records,rotation,pointer,queue});
 }
 // 공개 공지 페이지가 보이지 않는 창으로 이 페이지를 열어 계산을 빌려 쓸 때, 공유 자료를 다 받았는지 알려 줍니다(carriage-notice-remote.js)
 /* global shared */
 const ready=()=>typeof shared!=='undefined'&&shared.ready===true;
 root.carriageNotice={...api,build,ready};
})(typeof window!=='undefined'?window:globalThis);
