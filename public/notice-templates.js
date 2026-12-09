/* 길드 공지 템플릿 화면 (2026-12-09 사용자 결정) — 누구나 여는 공지 페이지(notice.html)에만 붙습니다.
   - 보기·복사는 로그인 없이, 저장은 각자 만든 아이디로 로그인해서, 고치기·삭제·되살리기는 만든 사람 본인만.
   - 묶음(이름 자유)으로 정리하고, 처음 열면 '요일 공지' 묶음에서 오늘 요일 템플릿을 먼저 보여 줍니다.
   - 지운 템플릿은 7일 동안 휴지통에 남습니다. 자동 채움 칸({날짜} {요일} {시간 22:00} {따봉})은 복사할 때 바뀝니다.
   - 로그인 화면은 휴대폰·브라우저의 비밀번호 저장 기능이 알아보게 만들어, 저장해 두면 지문·얼굴로 채울 수 있습니다.
   사이트에는 'notice' 자료만 읽고 씁니다(/api/notice). */
(function(root){'use strict';
 const KEY='3on_notice_token',API='/api/notice',DAYS=['일','월','화','수','목','금','토'];
 const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const say=m=>{if(typeof root.showNotice==='function')root.showNotice(m);else alert(m);};
 const token={get(){try{return localStorage.getItem(KEY)||'';}catch{return '';}},set(v){try{if(v)localStorage.setItem(KEY,v);else localStorage.removeItem(KEY);}catch{/* 이 브라우저는 로그인 유지가 안 됨 */}}};
 let V={folders:[],templates:[],trash:[],me:null},sel={folder:'',id:''},editing=null,loaded=false;
 async function api(body){const t=token.get(),r=await fetch(API,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(t?{Authorization:'Bearer '+t}:{})},body:body?JSON.stringify(body):undefined});
  const j=await r.json().catch(()=>({error:'응답을 읽지 못했습니다.'}));if(r.status===401&&t&&body&&body.action!=='login'&&body.action!=='signup'){token.set('');}if(!r.ok)throw Error(j.error||'요청이 실패했습니다.');return j;}
 const ns=()=>root.noticeStudio,current=()=>V.templates.find(t=>t.id===sel.id)||null;
 function take(j){V={folders:j.folders||[],templates:j.templates||[],trash:j.trash||[],me:j.me||null};if(j.token)token.set(j.token);if(j.me===null&&token.get()&&!j.token)token.set('');}
 function pickDefault(){const today=DAYS[new Date(Date.now()+9*3_600_000).getUTCDay()]+'요일';
  const t=V.templates.find(x=>x.folder==='요일 공지'&&x.title.includes(today))||V.templates[0];sel={folder:t?t.folder:(V.folders[0]||''),id:t?t.id:''};}
 /* 2026-12-09 사용자 결정: 로그인은 카드 제목 옆의 눈에 띄는 버튼으로, 누르면 가운데 팝업 창에서 로그인·새 아이디 만들기 */
 function account(){const box=$('nsTplAccount');if(!box)return;
  if(V.me){box.innerHTML='<span class="ns-me"><b>'+esc(V.me)+'</b> 님</span><button type="button" class="btn ghost ns-head-btn" id="nsTplLogout">로그아웃</button>';$('nsTplLogout').onclick=()=>run({action:'logout'},'로그아웃했습니다.',()=>token.set(''));return;}
  box.innerHTML='<button type="button" class="btn primary ns-head-btn" id="nsTplLoginOpen">🔑 로그인</button>';$('nsTplLoginOpen').onclick=()=>loginBox(true);}
 function loginBox(show,why){let m=$('nsLoginModal');
  if(!m){m=document.createElement('div');m.id='nsLoginModal';m.className='ns-modal';m.hidden=true;
   m.innerHTML='<div class="ns-modal-box" role="dialog" aria-modal="true" aria-labelledby="nsLoginTitle"><h3 id="nsLoginTitle">로그인</h3><p class="ns-guide" id="nsLoginWhy" hidden></p><form id="nsTplLogin" autocomplete="on">'
    +'<div class="field"><label for="nsTplId">아이디</label><input id="nsTplId" name="username" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20" required></div>'
    +'<div class="field"><label for="nsTplPw">비밀번호 (6자 이상)</label><input id="nsTplPw" name="password" type="password" autocomplete="current-password" minlength="6" maxlength="100" required></div>'
    +'<div class="actions"><button type="submit" class="btn primary">로그인</button><button type="button" class="btn ghost" id="nsTplSignup">새 아이디 만들기</button><button type="button" class="btn ghost" id="nsLoginClose">닫기</button></div>'
    +'<p class="sub">처음이면 아이디와 비밀번호를 적고 "새 아이디 만들기"를 누르세요. 휴대폰이 비밀번호를 저장할지 물으면 저장해 두면 다음부터 지문·얼굴로 채워집니다. 다른 사이트에서 쓰는 비밀번호는 쓰지 마세요. 카카오톡 안에서 열면 저장이 안 될 수 있으니 크롬·사파리로 여세요. 비밀번호를 잊으면 관리자에게 말해 주세요.</p></form></div>';
   document.body.append(m);
   const go=action=>{const id=$('nsTplId').value.trim(),password=$('nsTplPw').value;if(action==='signup')$('nsTplPw').setAttribute('autocomplete','new-password');run({action,id,password},action==='signup'?'새 아이디를 만들고 로그인했습니다.':'로그인했습니다.',()=>loginBox(false));};
   $('nsTplLogin').onsubmit=e=>{e.preventDefault();go('login');};$('nsTplSignup').onclick=()=>{if($('nsTplLogin').reportValidity())go('signup');};
   $('nsLoginClose').onclick=()=>loginBox(false);m.addEventListener('click',e=>{if(e.target===m)loginBox(false);});
   document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!m.hidden)loginBox(false);});}
  m.hidden=!show;const w=$('nsLoginWhy');w.hidden=!why;w.textContent=why||'';if(show)setTimeout(()=>$('nsTplId').focus(),0);}
 async function run(body,done,before){try{const j=await api(body);if(before)before();take(j);const focus=j.saved||(body.action==='restore'?body.id:'');if(focus)sel={folder:(V.templates.find(t=>t.id===focus)||{}).folder||sel.folder,id:focus};else if(!current()){if(V.folders.includes(sel.folder))sel.id='';else pickDefault();}render();if(done)say(done);}catch(e){say(e.message);}}
 function lists(){const fs=$('nsTplFolder'),ps=$('nsTplPick');if(!fs)return;
  fs.innerHTML=V.folders.map(f=>'<option'+(f===sel.folder?' selected':'')+'>'+esc(f)+'</option>').join('');
  const inFolder=V.templates.filter(t=>t.folder===sel.folder);if(!inFolder.some(t=>t.id===sel.id))sel.id=inFolder[0]?inFolder[0].id:'';
  ps.innerHTML=inFolder.map(t=>'<option value="'+esc(t.id)+'"'+(t.id===sel.id?' selected':'')+'>'+esc(t.title)+(t.mine?' (내 것)':t.owner==='기본'?'':' · '+esc(t.owner))+'</option>').join('')||'<option value="">이 묶음에 템플릿이 없습니다</option>';
  $('nsTplFolders').innerHTML=V.folders.map(f=>'<option value="'+esc(f)+'">').join('');}
 function preview(){const t=current(),out=t?ns().expand(t.body):'',len=[...out].length;$('nsTplPreview').innerHTML=t?ns().rich(out):'<p class="sub">템플릿을 고르세요.</p>';
  $('nsTplCount').textContent=t?len+' / '+ns().LIMIT+'자':'';$('nsTplCount').classList.toggle('ns-over',len>ns().LIMIT);
  $('nsTplWho').textContent=t?(t.owner==='기본'?'처음 넣어 둔 기본 템플릿입니다. 고치려면 "새로 저장"으로 내 템플릿을 만드세요.':t.mine?'내가 만든 템플릿입니다.':esc(t.owner)+' 님이 만든 템플릿입니다. 고치려면 "새로 저장"으로 내 템플릿을 만드세요.'):'';}
 function editor(){const t=editing||current();$('nsTplTitle').value=t?t.title:'';$('nsTplFolderIn').value=t?t.folder:(sel.folder||'상시 사용');$('nsTplBody').value=t?t.body:'';
  const mine=!editing&&t&&t.mine;$('nsTplUpdate').hidden=!mine;$('nsTplDelete').hidden=!mine;$('nsTplLoginHint').hidden=!!V.me;}
 function trash(){const ul=$('nsTplTrash');if(!ul)return;$('nsTplTrashBox').hidden=!V.me;
  ul.innerHTML=V.trash.map(t=>'<li><b>'+esc(t.title)+'</b> <span class="sub">('+esc(t.folder)+' · '+esc((t.deletedAt||'').slice(0,10))+' 삭제)</span> <button type="button" class="btn ghost" data-restore="'+esc(t.id)+'">되살리기</button></li>').join('')||'<li class="sub">휴지통이 비어 있습니다.</li>';
  ul.querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>run({action:'restore',id:b.dataset.restore},'되살렸습니다.'));}
 function render(){account();lists();preview();editor();trash();}
 const form=()=>({title:$('nsTplTitle').value,folder:$('nsTplFolderIn').value,body:$('nsTplBody').value});
 function page(){return '<div data-ns-page="tpl" hidden>'
  +'<div class="formgrid"><div class="field"><label for="nsTplFolder">묶음</label><select id="nsTplFolder"></select></div><div class="field"><label for="nsTplPick">템플릿</label><select id="nsTplPick"></select></div></div>'
  +'<div class="actions"><button type="button" class="btn primary" id="nsTplCopy">공지 복사</button></div>'
  +'<h3 style="margin-top:14px">미리보기 <span class="pill" id="nsTplCount"></span></h3><div class="ns-preview" id="nsTplPreview"></div><p class="sub" id="nsTplWho"></p>'
  +'<div class="actions"><button type="button" class="btn primary ns-big" id="nsTplEditOpen">✏️ 고치기 · 새로 저장</button></div>'
  +'<div class="ns-tpl-edit" id="nsTplEditBox" hidden><p class="ns-guide">✏️ <b>묶음</b>과 <b>템플릿 이름</b>을 원하는 대로 적어서 저장할 수 있어요.<br>묶음 칸에 새 이름을 적으면 <b>새 묶음</b>이 만들어집니다. 내용을 고친 뒤 아래 버튼을 누르세요.</p>'
  +'<div class="formgrid"><div class="field"><label for="nsTplFolderIn">묶음 (새 이름을 적으면 새 묶음)</label><input id="nsTplFolderIn" list="nsTplFolders" maxlength="20"><datalist id="nsTplFolders"></datalist></div>'
  +'<div class="field"><label for="nsTplTitle">템플릿 이름</label><input id="nsTplTitle" maxlength="40"></div></div>'
  +'<div class="field"><label for="nsTplBody">내용 (게임 공지에 붙일 글 그대로)</label><textarea id="nsTplBody" rows="12"></textarea></div>'
  +'<p class="sub" id="nsTplLoginHint">저장하려면 로그인이 필요합니다(저장 버튼을 누르면 로그인 창이 뜹니다).</p>'
  +'<div class="actions"><button type="button" class="btn primary" id="nsTplNew">💾 새로 저장</button><button type="button" class="btn primary" id="nsTplUpdate">💾 고친 내용 저장</button><button type="button" class="btn ghost" id="nsTplDelete">삭제 (휴지통으로)</button></div></div>'
  +'<details id="nsTplTrashBox" class="ns-fold"><summary>🗑 휴지통 (지운 지 7일까지 되살릴 수 있음)</summary><ul class="ns-tpl-trash" id="nsTplTrash"></ul></details>'
  +'<details class="ns-fold"><summary>❓ 자동 채움 칸 사용법</summary><div class="sub ns-help"><p>템플릿 내용에 아래 글자를 적어 두면, 미리보기와 복사할 때 <b>오늘 기준</b>으로 자동으로 바뀝니다.</p><ul>'
  +'<li><code>{날짜}</code> → 오늘 날짜와 요일 (예: 12/9(수))</li><li><code>{요일}</code> → 오늘 요일 (예: 수요일)</li>'
  +'<li><code>{시간 22:00}</code> → 한국 시간을 적으면 세 줄로 바뀝니다:<br>- KST 22:00<br>- MSK 16:00<br>- UTC 13:00</li>'
  +'<li><code>{따봉}</code> → 오늘 따봉 비밀 퀘스트 서버 공지 (서버 링크 포함)</li></ul><p>예: <code>· 오늘 좀비포위전 시간</code> 다음 줄에 <code>{시간 22:00}</code> 을 적어 두면 시간 계산을 따로 안 해도 됩니다.</p></div></details></div>';}
 /** 공지 만들기가 '템플릿' 종류를 고를 때 부릅니다 */
 async function open(){if(!loaded){$('nsTplPreview').innerHTML='<p class="sub">템플릿을 불러오는 중…</p>';try{take(await api());pickDefault();loaded=true;}catch(e){$('nsTplPreview').innerHTML='<p class="sub">템플릿을 불러오지 못했습니다. '+esc(e.message)+'</p>';return;}}render();}
 function bind(){
  const box=$('nsTplEditBox'),openBtn=$('nsTplEditOpen');openBtn.onclick=()=>{box.hidden=!box.hidden;openBtn.textContent=box.hidden?'✏️ 고치기 · 새로 저장':'✖ 고치기 닫기';if(!box.hidden)$('nsTplTitle').focus();};
  $('nsTplFolder').onchange=e=>{sel.folder=e.target.value;sel.id='';editing=null;render();};
  $('nsTplPick').onchange=e=>{sel.id=e.target.value;editing=null;render();};
  $('nsTplCopy').onclick=()=>{const t=current();if(!t)return say('템플릿을 고르세요.');ns().copyText(ns().expand(t.body));};
  const need=()=>{if(V.me)return false;loginBox(true,'템플릿을 저장하려면 로그인이 필요합니다. 처음이면 "새 아이디 만들기"를 누르세요.');return true;};
  $('nsTplNew').onclick=()=>need()||run({action:'save',template:form()},'새 템플릿으로 저장했습니다.',()=>{editing=null;});
  $('nsTplUpdate').onclick=()=>{const t=current();if(t)run({action:'save',id:t.id,template:form()},'고친 내용을 저장했습니다.');};
  /* 2026-12-09: 휴대폰·앱 안 브라우저는 확인 창(confirm)을 막기도 해서, 페이지 안에서 '한 번 더 누르기'로 확인합니다.
     지우면 편집 칸을 닫고 목록에서 바로 빠지며, 휴지통 칸을 열어 보여 줍니다. */
  let armed=null;const del=$('nsTplDelete'),delText=del.textContent;
  del.onclick=()=>{const t=current();if(!t)return;
   if(armed!==t.id){armed=t.id;del.textContent='정말 휴지통으로? 한 번 더 누르세요';setTimeout(()=>{if(armed===t.id){armed=null;del.textContent=delText;}},4000);return;}
   armed=null;del.textContent=delText;
   run({action:'delete',id:t.id},'"'+t.title+'" 템플릿을 휴지통으로 옮겼습니다. 7일 안에 되살릴 수 있습니다.',()=>{const b=$('nsTplEditBox');if(!b.hidden)$('nsTplEditOpen').click();$('nsTplTrashBox').open=true;});};
 }
 /** '직접 만들기'의 템플릿 저장: 만든 글을 새 템플릿 입력칸에 채워 줍니다 */
 function draft(title,body){editing={title:title||'새 템플릿',folder:sel.folder||'상시 사용',body};open().then(()=>{editor();const d=$('nsTplEditBox');if(d&&d.hidden)$('nsTplEditOpen').click();});}
 root.noticeTemplates={page,bind,open,draft};
})(typeof window!=='undefined'?window:globalThis);
