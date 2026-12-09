// 길드 공지 템플릿 (2026-12-09 사용자 결정)
// 누구나 여는 공지 페이지(notice.html)에서 각자 아이디·비밀번호를 만들어 로그인하고, 공지 템플릿을 사이트에 저장합니다.
// - 보기·복사는 누구나, 저장은 로그인한 사람, 삭제·되살리기는 만든 사람 본인만 합니다.
// - 지운 템플릿은 7일 동안 휴지통에 남았다가 사라집니다.
// - 템플릿은 '묶음'(이름을 자유롭게 정함)으로 정리합니다. 처음에는 공지 담당자가 쓰던 월~금 공지를 '요일 공지' 묶음에 넣어 둡니다.
// - 비밀번호는 원래 글자로 저장하지 않고 풀 수 없는 값(PBKDF2)으로만 저장합니다. 로그인 열쇠도 그 값(SHA-256)만 저장합니다.
// - 관리자 자료(운영 문서)와 섞이지 않도록 documents의 별도 종류 'notice'에 보관합니다. 표 구조는 바꾸지 않습니다.
export const NOTICE_KIND='notice';
export const TRASH_DAYS=7,SESSION_DAYS=30,LIMITS={users:500,templates:2000,perUser:100,sessionsPerUser:10,body:3000,title:40,folder:20};
export const SYSTEM_OWNER='__system__',DEFAULT_FOLDERS=['요일 공지','상시 사용'];
export type Template={id:string;folder:string;title:string;body:string;owner:string;createdAt:string;updatedAt:string;deletedAt?:string};
export type NoticeData={version:1;users:Record<string,{name:string;salt:string;hash:string;at:string}>;sessions:Record<string,{user:string;exp:number}>;templates:Template[]};
const DAY=86_400_000;
const SEED:[string,string][]=[
['월요일',`<align=center>[color=blue][오늘의 할 일][/color] 월요일

[color=blue][전달 사항][/color]


· 오늘 좀비포위전 10단계 시간
{시간 22:00}


[b][ 오늘의 할 일 ][/b]

· 마차 약탈 자유!
· 마왕 Demon zombie 10
· 비약 Elixir 신청
· 협곡 신청
· 첫 배회하는 좀비는 160렙 (권장)


[b][ 길드전 할 일 ][/b]

· 팔콘 퀘스트 실행
· 까마귀 룬상자 열기
· 까마귀 레벨업
· 채집 많이많이
· 체력 사용


[b][오늘의 이벤트][/b]

🔥 좀비포위전 10단계

🧀 치즈 기부`],
['화요일',`<align=center>[color=blue][오늘의 할 일][/color] 화요일

[color=blue][전달 사항][/color]



[b][오늘의 할 일][/b]

· 마차 약탈 자유!
· 마왕 Demon zombie 10
· 비약 Elixir 신청
· 협곡 신청·부대 편집(이동 금지)
· 첫 배회하는 좀비는 160렙 (권장)


[b][길드전 할 일][/b]

· UR 비밀 작전
· UR 마차 파견
· 생존자 모집
· 건설 많이많이
· 팔콘 퀘스트 모으기


<b>[오늘의 이벤트]</b>

🧀 치즈 도둑`],
['수요일',`<align=center>[color=blue][오늘의 할 일][/color] 수요일

[color=blue][전달 사항][/color]

· 오늘 길드마차 시간
{시간 12:00}


[b][오늘의 할 일][/b]

· 마차 약탈 자유!
· 마왕 Demon Zombie 10회
· 비약 Elixir 신청
· 협곡 신청·부대 편집(이동 금지)
· 첫 배회하는 좀비는 160렙 (권장)


[b][길드전 할 일][/b]

· 팔콘 퀘스트
· 까마귀 장비 상자 열기
★ 연구 (스크롤 소비 연구 위주)
 - 길드전 75%, 정예부대, 마차


[오늘의 이벤트]

🧀 치즈 기부`],
['목요일',`<align=center>[color=blue][오늘의 할 일][/color] 목요일

[color=blue][전달 사항][/color]




[b][오늘의 할 일][/b]

· 마차 약탈 자유!
· 마왕 Demon Zombie 10회
· 협곡 부대 편집 (이동 금지)
· 첫 배회하는 좀비는 160렙 (권장)


[b][길드전 할 일][/b]

· 팔콘 퀘스트 모으기
· 영웅 스킬업
· 영웅 조각 사용

-서바이벌 시간-
· 영웅 모집
· 영웅 레벨업



[b][오늘의 이벤트][/b]

🔥 좀비포위전 Zombie siege
: 10단계 (성당 lv.27부터 참여가능)

🧀 치즈 기부`],
['금요일',`<align=center>[color=blue][오늘의 할 일][/color] 금요일

[color=blue][전달 사항][/color]



[b][오늘의 할 일][/b]

· 마차 약탈 자유!
· 마왕 Demon Zombie 10회
· 협곡 부대 편집 (이동 금지)
· 첫 배회하는 좀비는 160렙 (권장)



[b][길드전 할 일][/b]

· 팔콘 퀘스트 수령
· 건설 및 연구 가속
· 건설 및 연구 전투력

· 병사 훈련 및 가속




<b>[오늘의 이벤트]</b>

🗡 비약 Elixir Team A (금요일)
🗡 비약 Elixir Team B (토요일)

🔥 왕성쟁탈전 (3ON이 점령)

🧀 치즈 도둑`]];
/** 처음 상태: 공지 담당자가 쓰던 월~금 공지(시간 줄은 자동 채움 칸으로 바꿈) */
export function emptyNotice():NoticeData{
 const at='2026-12-09T00:00:00.000Z';
 return {version:1,users:{},sessions:{},templates:SEED.map(([title,body],i)=>({id:'seed-'+(i+1),folder:'요일 공지',title,body,owner:SYSTEM_OWNER,createdAt:at,updatedAt:at}))};
}
export class NoticeError extends Error{constructor(message:string,public status=400){super(message);}}
const text=(v:unknown)=>typeof v==='string'?v:'';
/** 아이디: 2~20자 한글·영문·숫자·_·-, 대소문자는 같은 아이디로 봅니다 */
export function userKey(v:unknown){const id=text(v).trim();if(!/^[0-9A-Za-z가-힣_-]{2,20}$/.test(id))throw new NoticeError('아이디는 2~20자의 한글·영문·숫자·_·- 로 만들어 주세요.');return id.toLowerCase();}
export function checkPassword(v:unknown){const p=text(v);if(p.length<6||p.length>100)throw new NoticeError('비밀번호는 6자 이상으로 만들어 주세요.');return p;}
const hex=(b:Uint8Array)=>Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
async function derive(password:string,salt:string){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Uint8Array.from(salt.match(/../g)!,x=>parseInt(x,16)),iterations:100000},key,256)));}
export async function hashPassword(password:string){const salt=hex(crypto.getRandomValues(new Uint8Array(16)));return {salt,hash:await derive(password,salt)};}
export async function samePassword(password:string,user:{salt:string;hash:string}){const got=await derive(password,user.salt);let d=got.length^user.hash.length;for(let i=0;i<got.length;i++)d|=got.charCodeAt(i)^user.hash.charCodeAt(i);return d===0;}
/** 7일 넘은 휴지통·끝난 로그인 열쇠를 정리합니다 */
export function tidy(data:NoticeData,now:number){
 data.templates=data.templates.filter(t=>!t.deletedAt||now-Date.parse(t.deletedAt)<TRASH_DAYS*DAY);
 for(const [k,s] of Object.entries(data.sessions))if(s.exp<=now||!data.users[s.user])delete data.sessions[k];
 return data;
}
export function addSession(data:NoticeData,user:string,tokenHash:string,now:number){
 const mine=Object.entries(data.sessions).filter(([,s])=>s.user===user).sort((a,b)=>a[1].exp-b[1].exp);
 while(mine.length>=LIMITS.sessionsPerUser)delete data.sessions[mine.shift()![0]];
 data.sessions[tokenHash]={user,exp:now+SESSION_DAYS*DAY};return data;
}
/** 저장할 템플릿 내용 확인 */
export function cleanTemplate(v:unknown){
 const o=(v&&typeof v==='object'?v:{}) as Record<string,unknown>;
 const title=text(o.title).trim(),folder=text(o.folder).trim()||'상시 사용',body=text(o.body).replace(/\r\n?/g,'\n');
 if(!title||[...title].length>LIMITS.title)throw new NoticeError('템플릿 이름은 1~'+LIMITS.title+'자로 적어 주세요.');
 if([...folder].length>LIMITS.folder)throw new NoticeError('묶음 이름은 '+LIMITS.folder+'자까지 적어 주세요.');
 if(!body.trim()||[...body].length>LIMITS.body)throw new NoticeError('템플릿 내용은 1~'+LIMITS.body+'자로 적어 주세요.');
 return {title,folder,body};
}
/** 템플릿 저장(새로 만들기 또는 내 것 고치기) */
export function saveTemplate(data:NoticeData,user:string,input:unknown,id:unknown,now:number,newId:string){
 const t=cleanTemplate(input),stamp=new Date(now).toISOString();
 if(typeof id==='string'&&id){const cur=data.templates.find(x=>x.id===id&&!x.deletedAt);if(!cur)throw new NoticeError('템플릿을 찾지 못했습니다.',404);if(cur.owner!==user)throw new NoticeError('내가 만든 템플릿만 고칠 수 있습니다. "새로 저장"으로 내 템플릿을 만들어 주세요.',403);Object.assign(cur,t,{updatedAt:stamp});return cur;}
 if(data.templates.filter(x=>x.owner===user&&!x.deletedAt).length>=LIMITS.perUser)throw new NoticeError('템플릿은 한 사람당 '+LIMITS.perUser+'개까지 저장할 수 있습니다.');
 if(data.templates.length>=LIMITS.templates)throw new NoticeError('사이트에 저장할 수 있는 템플릿 수가 다 찼습니다.');
 const made={id:newId,...t,owner:user,createdAt:stamp,updatedAt:stamp};data.templates.push(made);return made;
}
/** 지우기(휴지통으로)·되살리기: 만든 사람 본인만 */
export function trashTemplate(data:NoticeData,user:string,id:unknown,restore:boolean,now:number){
 const t=data.templates.find(x=>x.id===id);if(!t||(!restore&&t.deletedAt)||(restore&&!t.deletedAt))throw new NoticeError('템플릿을 찾지 못했습니다.',404);
 if(t.owner!==user)throw new NoticeError('내가 만든 템플릿만 지우거나 되살릴 수 있습니다.',403);
 if(restore)delete t.deletedAt;else t.deletedAt=new Date(now).toISOString();return t;
}
/** 화면에 보내는 모습(비밀번호·로그인 열쇠는 보내지 않음) */
export function publicView(data:NoticeData,user:string|null){
 const show=(t:Template)=>({id:t.id,folder:t.folder,title:t.title,body:t.body,owner:t.owner===SYSTEM_OWNER?'기본':data.users[t.owner]?.name||t.owner,mine:!!user&&t.owner===user,updatedAt:t.updatedAt,...(t.deletedAt?{deletedAt:t.deletedAt}:{})});
 const live=data.templates.filter(t=>!t.deletedAt);
 const folders=[...new Set([...DEFAULT_FOLDERS,...live.map(t=>t.folder)])];
 return {folders,templates:live.map(show),trash:user?data.templates.filter(t=>t.deletedAt&&t.owner===user).map(show):[],me:user?data.users[user]?.name||user:null};
}
/** 관리자용 아이디 목록(비밀번호 값은 보내지 않음) */
export function accountList(data:NoticeData){
 return Object.entries(data.users).map(([key,u])=>({id:u.name,key,createdAt:u.at,templates:data.templates.filter(t=>t.owner===key&&!t.deletedAt).length,trash:data.templates.filter(t=>t.owner===key&&t.deletedAt).length,logins:Object.values(data.sessions).filter(s=>s.user===key).length}))
  .sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
}
/** 관리자가 비밀번호를 새로 정함: 그 아이디의 기존 로그인은 모두 끝냅니다. 템플릿은 그대로 둡니다. */
export function resetPassword(data:NoticeData,key:string,pw:{salt:string;hash:string}){
 const u=data.users[key];if(!u)throw new NoticeError('그 아이디를 찾지 못했습니다.',404);
 Object.assign(u,pw);for(const [k,s] of Object.entries(data.sessions))if(s.user===key)delete data.sessions[k];return u;
}
