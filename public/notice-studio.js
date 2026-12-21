/* 길드 공지 만들기 (2026-12-09 사용자 요청) — 관리설정 안의 카드
   게임 공지 창에 붙여 넣을 글(게임의 서식 태그 <align> <size> <cspace> <color> <link> <u>)을 만들어 줍니다.
   - 자동 생성: 한 줄에 한 일정("비약쟁탈전 20:00", "비밀퀘스트 248 249")을 적으면 항목·시간·서버 번호를 나눠 줍니다.
   - 디자인: 정렬, 제목 색, 글자 크기, 줄 간격, 제목 자간.  시간 편집: 한국 시간을 정하면 MSK·UTC 시간을 괄호 안에 함께 표시, 시간순 정렬.
   - 시간은 시(00~23)와 분(00·10·20·30·40·50, 10분 단위)을 골라 정합니다(2026-12-09 사용자 결정).
   - 서버 번호는 게임 안에서 누르면 그 서버 좌표(500,500)로 가는 링크가 됩니다.
   - 미리보기, 글자 수(게임 제한 1000자), 게임 코드 복사, 이 브라우저에 템플릿 저장·불러오기.
   다른 사이트(라이선스 없는 공개 도구)의 기능을 참고해 이 사이트에 맞게 새로 만든 것이며, 그 사이트의 코드는 쓰지 않았습니다.
   사이트 자료(DB)는 읽거나 바꾸지 않습니다. */
(function(root){'use strict';
 const LINK_X=500,LINK_Y=500,LIMIT=1000,STORE='3on_notice_template_v1';
 const COLORS={'치즈':'#FF4D6D','비약쟁탈전':'#8877B8','비밀퀘스트 약탈':'#328F8A','좀비포위전':'#22A699','왕성쟁탈전':'#C56FC0','서버전':'#EF4444'},OTHER='#328F8A';
 const DESIGN={align:'center',titleColor:'#30343B',titleSize:120,itemSize:120,bodySize:100,itemGap:70,lineGap:50,spacing:2};
 // date: 공지 날짜(한국 날짜, YYYY-MM-DD). 비우면 날짜·요일 없이 '전날'만 표시합니다(2026-12-09 사용자 결정).
 const blank=()=>({title:'오늘의 일정',date:todayKst(),items:[],design:{...DESIGN},utc:true,sortByTime:false});
 function todayKst(now=Date.now()){return new Date(now+9*3_600_000).toISOString().slice(0,10);}
 const colorOf=name=>COLORS[name]||OTHER;
 /** 공지 내용(한 줄에 한 항목)을 항목 목록으로 나눕니다 */
 function parse(text){
  return String(text||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(line=>{
   const time=(line.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/)||[])[0]||'';
   let name=line.replace(time,'').replace(/\s+/g,' ').trim(),servers=[];
   if(/비밀퀘스트|약탈 ?서버/.test(name)){servers=(name.match(/\b\d{3}\b/g)||[]);name='비밀퀘스트 약탈';}
   else if(/^치즈/.test(name))name='치즈';
   const t=time?snap(time):(name==='치즈'?'19:00':'');
   return {name,desc:'',time:t,servers,color:colorOf(name),size:null,align:''};
  });
 }
 const two=n=>String(n).padStart(2,'0');
 /** 'H:MM' → 'HH:MM' 이고, 분은 10분 단위로 내림(20:05 → 20:00) */
 const snap=t=>{const [h,m]=String(t).split(':').map(Number);return two(h)+':'+two(Math.floor(m/10)*10);};
 const shift=(t,hours)=>{const [h,m]=t.split(':').map(Number);return two((h+hours+24)%24)+':'+two(m);};
 const utcOf=t=>shift(t,-9),mskOf=t=>shift(t,-6); // 한국 시간 -9시간, 모스크바 시간(UTC+3) = 한국 시간 -6시간
 const DAYS=['일','월','화','수','목','금','토'];
 /** 'YYYY-MM-DD' → '12/10(목)' */
 const dayLabel=date=>{const d=new Date(date+'T00:00:00Z');return (d.getUTCMonth()+1)+'/'+d.getUTCDate()+'('+DAYS[d.getUTCDay()]+')';};
 const isDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'));
 /** 한국 시각을 다른 기준시간으로 옮김. 돌려주는 것: {time, date(옮긴 날짜, 날짜가 없으면 null), prev(전날이면 true)} */
 function shiftAt(t,hours,date){const [h,m]=t.split(':').map(Number),mins=h*60+m+hours*60,day=Math.floor(mins/1440),r=((mins%1440)+1440)%1440;
  const moved=isDate(date)?new Date(Date.parse(date+'T00:00:00Z')+day*86_400_000).toISOString().slice(0,10):null;
  return {time:two(Math.floor(r/60))+':'+two(r%60),date:moved,prev:day<0};}
 /** 다른 기준시간 표시: 한국과 날짜가 같으면 시각만, 다르면 날짜·요일(날짜를 모르면 '전날')을 붙임 */
 const zoneText=(label,t,hours,date)=>{const x=shiftAt(t,hours,date);return label+' '+(x.prev?(x.date?dayLabel(x.date)+' ':'전날 '):'')+x.time;};
 /** 2026-12-09 사용자 결정: 한 줄에 다 쓰면 게임 공지 칸을 넘어가 보기 불편하므로, MSK·UTC는 한국 시간 아래 줄에 따로(조금 작게) 씁니다.
     돌려주는 것: [한국 시간 줄, MSK·UTC 줄(표시를 끄면 없음)] */
 const timeLines=(t,utc,date)=>t?[t,...(utc?['('+zoneText('MSK',t,-6,date)+' · '+zoneText('UTC',t,-9,date)+')']:[])]:[];
 const timeText=(t,utc,date)=>timeLines(t,utc,date).join(' ');
 const ZONE_SIZE=85; // MSK·UTC 줄의 크기(본문 크기 대비 %)
 const serverList=v=>(Array.isArray(v)?v:String(v||'').split(/[\s,]+/)).map(s=>String(s).trim()).filter(s=>/^\d{3}$/.test(s));
 /** 2026-12-09 사용자 결정: 항목마다 '공지에 시간 넣기' 체크(showTime). 끄면 고른 시간은 그대로 두고 공지에서만 뺍니다. */
 const shownTime=it=>it.showTime===false?'':(it.time||'');
 const ordered=n=>n.sortByTime?n.items.slice().sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')):n.items;
 const clean=s=>String(s||'').replace(/[<>]/g,''); // 게임 태그가 깨지지 않게 꺾쇠는 뺌
 /** 게임에 붙여 넣을 글 */
 /** 게임에 붙여 넣을 글. 2026-12-09 사용자 결정: 공지 칸(1000자)을 아끼려고 빈 칸의 서식은 통째로 빼고,
     기본값 서식(크기 100%, 자간 0, 간격 0)도 쓰지 않습니다. */
 function code(n){
  const d=n.design,L=[],sz=(p,t)=>Number(p)===100?t:`<size=${p}%>${t}</size>`,gap=p=>{if(Number(p)>0&&L.length)L.push(`<size=${p}%> </size>`);};
  const title=clean(n.title).trim();
  if(title){const t=`<color=${d.titleColor}>${title}</color>`;L.push(sz(d.titleSize,Number(d.spacing)>0?`<cspace=${d.spacing}px>${t}</cspace>`:t));}
  if(isDate(n.date))L.push(sz(d.bodySize,dayLabel(n.date)));
  for(const it of ordered(n)){
   const name=clean(it.name).trim(),desc=clean(it.desc).trim(),sv=serverList(it.servers),times=shownTime(it)?timeLines(it.time,n.utc,n.date):[];
   if(!name&&!desc&&!sv.length&&!times.length)continue; // 아무것도 없는 항목은 통째로 뺌
   const a=it.align||d.align,own=a!==d.align;if(own)L.push(`</align><align=${a}>`);
   let first=true;const part=lines=>{if(first){gap(d.itemGap);first=false;}else gap(d.lineGap);L.push(...lines);};
   if(name)part([sz(it.size||d.itemSize,`<color=${it.color}>${name}</color>`)]);
   if(times.length){const [k,z]=times;part([sz(d.bodySize,k),...(z?[sz(Math.round(d.bodySize*ZONE_SIZE/100),z)]:[])]);}
   if(sv.length)part([sv.map(linkCode).join(' ')]);
   if(desc)part([sz(d.bodySize,desc)]);
   if(own)L.push(`</align><align=${d.align}>`);
  }
  if(!L.length)return '';
  L[0]=`<align=${d.align}>`+L[0];L.push('</align>');return L.join('\n');
 }
 /* 따봉 비밀퀘스트 서버 (2026-12-09 사용자 요청)
    따봉상자가 나오는 서버 묶음은 날짜와 상관없이 매일 A→B→C→A… 순서로 계속 돌아갑니다(공지 담당자가 쓰던 3n 표기는 알아보기 쉽게 붙인 이름).
    기준일: 2026-12-09 = C 묶음. 게임에서는 한국 시간 오전 11시에 바뀌지만, 공지는 미리 써 두도록 한국 자정에 다음 날 공지로 넘어갑니다(2026-12-09 사용자 결정). 순서가 어긋나면 TTABONG_ANCHOR 하나만 고치면 됩니다.
    '따봉 서버 공지' 탭을 열면 지금 진행 중인 날의 하루치 공지가 자동으로 만들어집니다(2026-12-09 사용자: 하루치씩 올림). */
/* 2026-12-11 사용자 결정: B그룹에 302서버 추가. */
 const TTABONG=[['289','294','300','304'],['290','291','292','302'],['298','299','303']],TTABONG_NAMES=['A','B','C'],TTABONG_ANCHOR={date:'2026-12-09',group:2},TTABONG_COLOR='#328F8A';
 const addDays=(date,k)=>new Date(Date.parse(date+'T00:00:00Z')+k*86_400_000).toISOString().slice(0,10);
 const ttabongGroup=date=>{const n=Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(TTABONG_ANCHOR.date+'T00:00:00Z'))/86_400_000);return ((n+TTABONG_ANCHOR.group)%3+3)%3;};
 const ttabongServers=date=>TTABONG[ttabongGroup(date)];
 /** 공지를 쓸 날짜 = 오늘 한국 날짜(자정에 넘어감) */
 const ttabongDay=(now=Date.now())=>todayKst(now);
 /* 2026-12-11 사용자 결정: 따봉 서버는 아래로 한 줄씩 쓰면 다닥다닥 붙고 공지가 길어지므로, 한 줄에 가로로 서버마다 칸을 띄워 씁니다. */
 const TTABONG_GAP='    ',ttabongRow=d=>ttabongServers(d).map(linkCode).join(TTABONG_GAP);
 const linkCode=s=>`<link=${LINK_X}&${LINK_Y}&${s}><color=#0066CC><u>${s}서버</u></color></link>`;
 /** 공지 담당자가 쓰던 양식 그대로: 요일 제목, 빈 줄, 서버 링크, 안내 줄. days일치를 빈 줄로 이어 붙입니다. */
 function ttabongCode(date,days=1){
  if(!isDate(date))return '';const L=[];
  for(let k=0;k<days;k++){const d=addDays(date,k);if(k)L.push('');
   L.push(`${DAYS[new Date(d+'T00:00:00Z').getUTCDay()]}요일 <color=${TTABONG_COLOR}>따봉 비밀 퀘스트 서버</color>`,'',ttabongRow(d),'↑원하는 서버를 누르면 이동됩니다↑');}
  L[0]='<align=center>'+L[0];L.push('</align>');return L.join('\n');
 }
 /* 템플릿 자동 채움 칸(2026-12-09 사용자 요청): 복사할 때 아래 글자가 오늘 기준으로 바뀝니다.
    {날짜} → 12/9(수) · {요일} → 수요일 · {시간 22:00} → KST·MSK·UTC 세 줄 · {따봉} → 오늘 따봉 서버 링크 */
 function ttabongLines(date){return [`${DAYS[new Date(date+'T00:00:00Z').getUTCDay()]}요일 <color=${TTABONG_COLOR}>따봉 비밀 퀘스트 서버</color>`,'',ttabongRow(date),'↑원하는 서버를 누르면 이동됩니다↑'];}
 function expand(body,now=Date.now()){const today=todayKst(now);
  return String(body||'').replace(/\{날짜\}/g,dayLabel(today)).replace(/\{요일\}/g,DAYS[new Date(today+'T00:00:00Z').getUTCDay()]+'요일')
   .replace(/\{시간\s*([01]?\d|2[0-3]):([0-5]\d)\}/g,(_,h,m)=>{const t=two(h)+':'+m;return ['- KST '+t,'- '+zoneText('MSK',t,-6,today),'- '+zoneText('UTC',t,-9,today)].join('\n');})
   .replace(/\{따봉\}/g,()=>ttabongLines(today).join('\n'));}
 /** 게임 글(서식 태그 <...> 와 [...] 둘 다)을 화면 미리보기용 HTML로 바꿉니다. 알 수 없는 글자는 그대로 보여 줍니다. */
 function rich(text){const e=String(text||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const L='(?:&lt;|\\[)',R='(?:&gt;|\\])',col='(#[0-9A-Fa-f]{3,8}|[A-Za-z]{3,20})';
  let h=e.replace(new RegExp(L+'color='+col+R,'g'),'<span style="color:$1">').replace(new RegExp(L+'/color'+R,'g'),'</span>')
   .replace(new RegExp(L+'b'+R,'g'),'<b>').replace(new RegExp(L+'/b'+R,'g'),'</b>').replace(new RegExp(L+'u'+R,'g'),'<u>').replace(new RegExp(L+'/u'+R,'g'),'</u>')
   .replace(new RegExp(L+'size=(\\d{1,3})%'+R,'g'),'<span style="font-size:$1%">').replace(new RegExp(L+'/size'+R,'g'),'</span>')
   .replace(new RegExp(L+'link=[^\\]&]*?(?:&amp;[^\\]&]*?)*'+R,'g'),'<span class="ns-link">').replace(new RegExp(L+'/link'+R,'g'),'</span>')
   .replace(new RegExp(L+'/?(?:align(?:=\\w+)?|cspace(?:=[\\w.]+)?)'+R,'g'),'');
  return '<div style="text-align:'+(/^\s*(?:&lt;|\[)align=center/.test(e)?'center':/^\s*(?:&lt;|\[)align=right/.test(e)?'right':'left')+';white-space:pre-wrap">'+h+'</div>';}
 const api={expand,rich,parse,code,utcOf,mskOf,snap,serverList,blank,dayLabel,timeText,timeLines,ttabongServers,ttabongGroup,ttabongDay,ttabongCode,TTABONG,LINK_X,LINK_Y,LIMIT};
 if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
 root.noticeStudio=api;

 // ---------- 화면 ----------
 const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let N=blank();N.items=parse('치즈\n비약쟁탈전 20:00\n비밀퀘스트 248 249');
 const notice=m=>{if(typeof showNotice==='function')showNotice(m);else alert(m);};
 function preview(){
  const d=N.design,box=$('nsPreview');if(!box)return;
  const gap=v=>`<div style="height:${v/100}em"></div>`;
  let h=`<div style="text-align:${d.align}">`+(N.title.trim()?`<div style="font-size:${d.titleSize}%;letter-spacing:${d.spacing}px;color:${esc(d.titleColor)};font-weight:700">${esc(N.title)}</div>`:'')+(isDate(N.date)?`<div style="font-size:${d.bodySize}%">${dayLabel(N.date)}</div>`:'');
  for(const it of ordered(N)){if(!String(it.name||'').trim()&&!String(it.desc||'').trim()&&!shownTime(it)&&!serverList(it.servers).length)continue;const a=it.align||d.align;h+=gap(d.itemGap)+`<div style="text-align:${a}"><div style="font-size:${it.size||d.itemSize}%;color:${esc(it.color)};font-weight:700">${esc(it.name)}</div>`;
   if(shownTime(it)){const [k,z]=timeLines(it.time,N.utc,N.date);h+=gap(d.lineGap)+`<div style="font-size:${d.bodySize}%">${esc(k)}</div>`+(z?`<div style="font-size:${Math.round(d.bodySize*ZONE_SIZE/100)}%">${esc(z)}</div>`:'');}
   const sv=serverList(it.servers);if(sv.length)h+=gap(d.lineGap)+'<div>'+sv.map(s=>`<span class="ns-link">${s}서버</span>`).join(' ')+'</div>';
   if(it.desc)h+=gap(d.lineGap)+`<div style="font-size:${d.bodySize}%">${esc(it.desc)}</div>`;h+='</div>';}
  box.innerHTML=h+'</div>';
  const c=code(N),len=[...c].length;$('nsCode').textContent=c;$('nsCount').textContent=len+' / '+LIMIT+'자';$('nsCount').classList.toggle('ns-over',len>LIMIT);
 }
 const HOURS=Array.from({length:24},(_,h)=>two(h)),MINS=['00','10','20','30','40','50'];
 /** 시(00~23)·분(10분 단위) 고르기. 시를 '없음'으로 두면 시간 없는 항목 */
 function timePick(t,show=true){const [h,m]=t?t.split(':'):['',''];
  return '<div class="ns-time"><select data-t="h" aria-label="시"><option value="">시간 없음</option>'+HOURS.map(x=>'<option'+(x===h?' selected':'')+'>'+x+'</option>').join('')+'</select><span>시</span><select data-t="m" aria-label="분">'+MINS.map(x=>'<option'+(x===m?' selected':'')+'>'+x+'</option>').join('')+'</select><span>분</span></div><label class="ns-show"><input type="checkbox" data-t="show"'+(show?' checked':'')+'> 공지에 시간 넣기</label>';}
 /** 시·분 고르기를 항목에 연결(자동 생성 탭과 시간 편집 탭이 함께 씀) */
 function bindTime(el,it,after){const h=el.querySelector('[data-t="h"]'),m=el.querySelector('[data-t="m"]');const set=()=>{it.time=h.value?h.value+':'+m.value:'';after();};h.onchange=set;m.onchange=set;const cb=el.parentNode.querySelector('[data-t="show"]');if(cb)cb.onchange=()=>{it.showTime=cb.checked;after();};}
 function items(){
  const box=$('nsItems');if(!box)return;
  box.innerHTML=N.items.map((it,i)=>`<div class="ns-item" data-i="${i}"><div class="formgrid">
   <div class="field"><label>항목명</label><input data-k="name" value="${esc(it.name)}"></div>
   <div class="field"><label>설명 (선택)</label><input data-k="desc" value="${esc(it.desc)}"></div>
   <div class="field"><label>시작 시간 (한국 시간)</label>${timePick(it.time,it.showTime!==false)}</div>
   <div class="field"><label>서버 번호 (쉼표로 구분)</label><input data-k="servers" inputmode="numeric" placeholder="248, 249" value="${esc(serverList(it.servers).join(', '))}"></div>
   <div class="field"><label>항목 색상</label><input data-k="color" type="color" value="${esc(it.color)}"></div>
   <div class="field"><label>글씨 크기 % (비우면 전체 설정)</label><input data-k="size" type="number" min="60" max="200" value="${it.size??''}"></div>
   <div class="field"><label>정렬</label><select data-k="align"><option value="">전체 설정</option><option value="left">왼쪽</option><option value="center">가운데</option><option value="right">오른쪽</option></select></div>
   </div><div class="actions"><button type="button" class="btn ghost" data-del="${i}">이 항목 삭제</button></div></div>`).join('')||'<p class="sub">항목이 없습니다. 내용을 적고 "내용으로 자동 생성"을 누르거나 항목을 직접 추가하세요.</p>';
  box.querySelectorAll('.ns-item').forEach(el=>{const it=N.items[+el.dataset.i];el.querySelector('[data-k="align"]').value=it.align||'';bindTime(el.querySelector('.ns-time'),it,()=>{times();preview();});
   el.querySelectorAll('[data-k]').forEach(inp=>inp.addEventListener('input',()=>{const k=inp.dataset.k,v=inp.value;it[k]=k==='size'?(v===''?null:Math.max(60,Math.min(200,Number(v)||100))):k==='servers'?serverList(v):v;preview();times();}));});
  box.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{N.items.splice(+b.dataset.del,1);items();times();preview();});
 }
 function times(){const el=$('nsTimes');if(!el)return;const list=ordered(N);
  el.innerHTML=list.map((it,i)=>`<li data-i="${i}"><b>${esc(it.name)}</b>${timePick(it.time,it.showTime!==false)}<span class="sub">${esc(!it.time?'시간 없음':it.showTime===false?'공지에서 뺌 ('+it.time+')':timeText(it.time,N.utc,N.date))}</span></li>`).join('')||'<li>항목이 없습니다.</li>';
  el.querySelectorAll('li[data-i]').forEach(li=>{const it=list[+li.dataset.i];bindTime(li.querySelector('.ns-time'),it,()=>{items();times();preview();});});}
 function design(){const d=N.design;for(const k of Object.keys(DESIGN)){const el=$('nsD_'+k);if(el)el.value=d[k];const out=$('nsV_'+k);if(out)out.textContent=d[k]+(k==='spacing'?'px':'%');}$('nsUtc').checked=N.utc;$('nsSort').checked=N.sortByTime;$('nsTitle').value=N.title;$('nsDate').value=N.date||'';}
 function all(){design();items();times();preview();}
 function tab(name){document.querySelectorAll('#nsCard [data-ns-tab]').forEach(b=>b.classList.toggle('on',b.dataset.nsTab===name));document.querySelectorAll('#nsCard [data-ns-page]').forEach(p=>p.hidden=p.dataset.nsPage!==name);const solo=name==='ttabong'||name==='carriage'||name==='tpl';$('nsMain').hidden=solo;$('nsSubTabs').hidden=solo;if($('nsKind').value!==(solo?name:'auto'))$('nsKind').value=solo?name:'auto';if(name==='carriage')carriage();if(name==='tpl')root.noticeTemplates.open();if(name==='ttabong'){$('nsTbDate').value=ttabongDay();ttabong();}}
 /** 따봉 탭: 미리보기·글자 수·경고 */
 function ttabong(){const date=$('nsTbDate').value,days=1,c=ttabongCode(date,days),len=[...c].length;
  $('nsTbToday').textContent=TTABONG_NAMES[ttabongGroup(ttabongDay())];$('nsTbCode').textContent=c;$('nsTbCount').textContent=len+' / '+LIMIT+'자';$('nsTbCount').classList.toggle('ns-over',len>LIMIT);
  let h='<div style="text-align:center">';
  if(isDate(date))for(let k=0;k<days;k++){const d=addDays(date,k);h+=(k?'<div style="height:1em"></div>':'')+`<div>${DAYS[new Date(d+'T00:00:00Z').getUTCDay()]}요일 <span style="color:${TTABONG_COLOR};font-weight:700">따봉 비밀 퀘스트 서버</span></div><div style="height:1em"></div>`+'<div style="white-space:pre">'+ttabongServers(d).map(s=>`<span class="ns-link">${s}서버</span>`).join(TTABONG_GAP)+'</div>'+'<div>↑원하는 서버를 누르면 이동됩니다↑</div>';}
  else h+='<p class="sub">날짜를 고르세요.</p>';
  $('nsTbPreview').innerHTML=h+'</div>';}
 /* 마차 로테이션 공지(2026-12-09 사용자 요청): carriage-notice.js가 있을 때 보입니다.
    2026-12-21 사용자 요청: 누구나 여는 공지 페이지에서도 고를 수 있습니다(carriage-notice-remote.js가 관리 페이지의 같은 계산을 빌려 씀).
    탭을 열 때마다 최신 운행 기록·순번·VIP 후보·명단 닉네임으로 이번 주 공지를 새로 만듭니다. */
 const CARRIAGE=()=>!!(root.carriageNotice&&root.carriageNotice.build);
 // 공지 템플릿(사이트 저장, 각자 아이디로 로그인)은 누구나 여는 공지 페이지에만 붙습니다(2026-12-09 사용자 결정).
 const TPL=()=>!!(root.noticeTemplates&&$('noticeStandalone'));
 let cvText='';
 async function carriage(){const box=$('nsCvPreview');if(!box)return;box.innerHTML='<p class="sub">마차 정보를 불러오는 중…</p>';cvText='';
  try{const days=await root.carriageNotice.build(),cn=root.carriageNotice;cvText=cn.code(days);const len=[...cvText].length;
   $('nsCvCode').textContent=cvText;$('nsCvCount').textContent=len+' / '+LIMIT+'자';$('nsCvCount').classList.toggle('ns-over',len>LIMIT);
   const warn=(days.skipped||[]).length?'<p class="ns-warn">'+days.skipped.map(esc).join(', ')+' 님이 현재 길드원 명단에 없어 마차장 순번에서 건너뛰었습니다. 탈퇴했는지, 순번을 고쳐야 하는지 확인해 주세요.</p>':'';
   box.innerHTML=warn+'<div style="text-align:center"><div style="font-size:120%;font-weight:700;letter-spacing:2px">이번주 길드마차 로테이션</div><div style="font-size:90%">마차장 / VIP</div>'+days.map((d,i)=>'<div style="height:.4em"></div><div style="font-size:120%;color:#328F8A;font-weight:700">'+cn.DAY_KO[i]+'('+cn.DAY_EN[i]+')</div><div>'+esc(d.leader||'미정')+' / '+esc(d.vip||'미정')+'</div>').join('')+'</div>';
  }catch(e){box.innerHTML='<p class="sub">마차 정보를 불러오지 못했습니다. '+esc(e&&e.message||'')+'</p>';}}
 api.copyText=t=>copy(t);
 async function copy(text){const t=typeof text==='string'?text:code(N);try{await navigator.clipboard.writeText(t);return notice('게임 코드를 복사했습니다. 게임 공지 창에 붙여 넣으세요.');}catch{/* 옛 방식 */}
  const a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;left:-9999px';document.body.appendChild(a);a.select();let ok=false;try{ok=document.execCommand('copy');}catch{ok=false;}a.remove();notice(ok?'게임 코드를 복사했습니다.':'복사하지 못했습니다. 아래 "생성된 게임 코드 보기"에서 직접 복사해 주세요.');}
 const slider=(k,label,min,max)=>`<div class="field"><label for="nsD_${k}">${label} <b id="nsV_${k}"></b></label><input id="nsD_${k}" type="range" min="${min}" max="${max}"></div>`;
 // 2026-12-09 사용자 결정: 공지 만들기는 비밀번호 없이 누구나 쓰는 별도 페이지(notice.html)로도 엽니다.
 // 그 페이지에 #noticeStandalone 자리가 있으면 거기에, 없으면 관리설정 안에 카드로 붙입니다.
 function init(){
  const standalone=$('noticeStandalone'),page=standalone||$('settings');if(!page){setTimeout(init,250);return;}if($('nsCard'))return;
  const card=document.createElement('div');card.className='card';card.id='nsCard';
  card.innerHTML=(TPL()?'<div class="ns-head"><h2>길드 공지 만들기</h2><div class="ns-account" id="nsTplAccount"></div></div>':'<h2>길드 공지 만들기</h2>')+'<p class="sub">게임 공지 창에 붙여 넣을 글을 만듭니다. 서버 번호는 게임에서 누르면 그 서버로 가는 링크(좌표 '+LINK_X+','+LINK_Y+')가 됩니다. 사이트 자료는 바꾸지 않습니다.</p>'
   +'<div class="field ns-kind"><label for="nsKind">공지 종류</label><select id="nsKind">'+(TPL()?'<option value="tpl">템플릿 (오늘 요일 공지)</option>':'')+'<option value="auto">직접 만들기</option><option value="ttabong">따봉 서버 공지</option>'+(CARRIAGE()?'<option value="carriage">마차 로테이션 공지</option>':'')+'</select></div>'
   +'<div class="tr-switch ns-tabs" id="nsSubTabs" role="tablist"><button type="button" data-ns-tab="auto" class="on">자동 생성</button><button type="button" data-ns-tab="design">디자인</button><button type="button" data-ns-tab="time">시간 편집</button></div>'
   +'<div data-ns-page="auto"><div class="formgrid"><div class="field"><label for="nsTitle">공지 제목</label><input id="nsTitle"></div><div class="field"><label for="nsDate">공지 날짜 (한국 기준, 비우면 날짜 없이 \'전날\'만 표시)</label><input id="nsDate" type="date"></div></div><div class="field"><label for="nsText">공지 내용 (한 줄에 한 항목, 예: 비약쟁탈전 20:00 / 비밀퀘스트 248 249)</label><textarea id="nsText" rows="4">치즈\n비약쟁탈전 20:00\n비밀퀘스트 248 249</textarea></div>'
   +'<div class="actions"><button type="button" class="btn primary" id="nsParse">내용으로 자동 생성</button><button type="button" class="btn ghost" id="nsAdd">+ 항목 직접 추가</button></div><div id="nsItems"></div></div>'
   +'<div data-ns-page="design" hidden><div class="formgrid"><div class="field"><label for="nsD_align">전체 정렬</label><select id="nsD_align"><option value="center">가운데</option><option value="left">왼쪽</option><option value="right">오른쪽</option></select></div><div class="field"><label for="nsD_titleColor">제목 색상</label><input id="nsD_titleColor" type="color"></div></div>'
   +'<div class="formgrid">'+slider('titleSize','제목 크기',70,200)+slider('itemSize','항목 제목 크기',70,200)+slider('bodySize','본문 크기',70,160)+slider('itemGap','항목별 줄 간격',0,150)+slider('lineGap','문단 안 줄 간격',0,150)+slider('spacing','제목 자간',0,8)+'</div>'
   +'<div class="actions"><button type="button" class="btn ghost" id="nsReset">디자인 기본값 복원</button></div></div>'
   +'<div data-ns-page="time" hidden><div class="field pb-check"><label><input id="nsUtc" type="checkbox"> MSK·UTC 시간 괄호 안에 함께 표시 (한국 시간 기준, MSK -6시간 · UTC -9시간)</label></div><div class="field pb-check"><label><input id="nsSort" type="checkbox"> 시작 시간 순서대로 정렬</label></div><p class="sub">한국 시간으로 고르면 됩니다. 분은 10분 단위입니다.</p><ul class="ns-times" id="nsTimes"></ul></div>'
   +'<div data-ns-page="ttabong" hidden>'
   +'<div class="actions"><button type="button" class="btn primary" id="nsTbCopyTop">따봉 서버 공지 복사</button></div>'
   +'<ul class="ns-tb-rule">'+TTABONG.map((g,i)=>'<li><b>'+TTABONG_NAMES[i]+'</b> '+g.join(' · ')+'</li>').join('')+'<li class="sub">오늘은 <b id="nsTbToday"></b> 묶음</li></ul>'
   +'<details><summary>다른 날짜로 만들기</summary><div class="field"><label for="nsTbDate">날짜</label><input id="nsTbDate" type="date"></div></details>'
   +'<h3 style="margin-top:14px">미리보기 <span class="pill" id="nsTbCount"></span></h3><div class="ns-preview" id="nsTbPreview"></div>'
   +'<div class="actions"><button type="button" class="btn primary" id="nsTbCopy">따봉 서버 공지 복사</button></div>'
   +'<details><summary>생성된 게임 코드 보기</summary><pre class="ns-code" id="nsTbCode"></pre></details></div>'
   +(CARRIAGE()?'<div data-ns-page="carriage" hidden><div class="actions"><button type="button" class="btn primary" id="nsCvCopy">마차 로테이션 공지 복사</button></div>'
     +'<h3 style="margin-top:14px">미리보기 <span class="pill" id="nsCvCount"></span></h3><div class="ns-preview" id="nsCvPreview"></div>'
     +'<details><summary>생성된 게임 코드 보기</summary><pre class="ns-code" id="nsCvCode"></pre></details></div>':'')
   +(TPL()?root.noticeTemplates.page():'')
   +'<div id="nsMain"><h3 style="margin-top:14px">실시간 미리보기 <span class="pill" id="nsCount"></span></h3><div class="ns-preview" id="nsPreview"></div><p class="sub">게임 안의 글꼴·줄바꿈과 완전히 같지는 않을 수 있습니다.</p>'
   +'<div class="actions"><button type="button" class="btn primary" id="nsCopy">게임 코드 복사</button><button type="button" class="btn ghost" id="nsSave">템플릿 저장</button><button type="button" class="btn ghost" id="nsLoad">불러오기</button></div>'
   +'<details><summary>생성된 게임 코드 보기</summary><pre class="ns-code" id="nsCode"></pre></details></div>';
  if(standalone)standalone.append(card);else page.prepend(card);
  card.querySelectorAll('[data-ns-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.nsTab));
  // 2026-12-09 사용자 결정: 공지 종류가 늘어도 버튼이 늘지 않게 '공지 종류' 선택 칸 하나로 고릅니다.
  $('nsKind').onchange=e=>tab(e.target.value);
  $('nsTitle').addEventListener('input',e=>{N.title=e.target.value;preview();});
  const onDate=e=>{N.date=e.target.value||'';times();preview();};$('nsDate').addEventListener('input',onDate);$('nsDate').addEventListener('change',onDate);
  $('nsParse').onclick=()=>{N.items=parse($('nsText').value);items();times();preview();};
  $('nsAdd').onclick=()=>{N.items.push({name:'새 항목',desc:'',time:'',servers:[],color:OTHER,size:null,align:''});items();preview();};
  for(const k of Object.keys(DESIGN))$('nsD_'+k).addEventListener('input',e=>{N.design[k]=k==='align'||k==='titleColor'?e.target.value:Number(e.target.value);design();preview();});
  $('nsReset').onclick=()=>{N.design={...DESIGN};design();preview();};
  $('nsUtc').onchange=e=>{N.utc=e.target.checked;times();preview();};$('nsSort').onchange=e=>{N.sortByTime=e.target.checked;times();preview();};
  $('nsCopy').onclick=()=>copy();
  $('nsTbDate').value=ttabongDay();['input','change'].forEach(ev=>$('nsTbDate').addEventListener(ev,ttabong));
  const tbCopy=()=>{const t=ttabongCode($('nsTbDate').value||ttabongDay());copy(t);};$('nsTbCopy').onclick=tbCopy;$('nsTbCopyTop').onclick=tbCopy;
  if(CARRIAGE())$('nsCvCopy').onclick=()=>{if(!cvText)return notice('마차 정보를 아직 불러오지 못했습니다.');copy(cvText);};
  if(TPL()){root.noticeTemplates.bind();
   // 공지 페이지에서는 '템플릿 저장'이 사이트 템플릿으로 저장하고(로그인 필요), '불러오기'는 템플릿 목록을 엽니다.
   $('nsSave').onclick=()=>{tab('tpl');root.noticeTemplates.draft(N.title,code(N));};$('nsLoad').onclick=()=>tab('tpl');}
  else $('nsSave').onclick=()=>{try{localStorage.setItem(STORE,JSON.stringify(N));notice('템플릿을 이 브라우저에 저장했습니다.');}catch{notice('이 브라우저에서는 저장할 수 없습니다.');}};
  if(!TPL())$('nsLoad').onclick=()=>{try{const t=JSON.parse(localStorage.getItem(STORE)||'null');if(!t)return notice('저장된 템플릿이 없습니다.');N={...blank(),...t,design:{...DESIGN,...(t.design||{})}};all();notice('템플릿을 불러왔습니다.');}catch{notice('템플릿을 불러오지 못했습니다.');}};
  all();
  if(TPL())tab('tpl');
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window!=='undefined'?window:globalThis);
