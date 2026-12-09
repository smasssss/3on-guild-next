import { actor,db,hash,random,response,validOrigin } from '../../../lib/store';
import { NOTICE_KIND,LIMITS,NoticeError,emptyNotice,accountList,resetPassword,userKey,checkPassword,hashPassword,samePassword,tidy,addSession,saveTemplate,trashTemplate,publicView,type NoticeData } from '../../../lib/notice-templates';
export const dynamic='force-dynamic';
// 길드 공지 템플릿(2026-12-09 사용자 결정): 누구나 보고, 각자 만든 아이디로 로그인해 저장하고, 내 것만 지웁니다.
// 관리자 비밀번호·운영 자료와는 따로입니다(documents의 'notice' 종류만 읽고 씁니다).
type Row={revision:number;payload:string};
async function readNotice(){const row=await db().prepare('SELECT revision,payload FROM documents WHERE kind=?').bind(NOTICE_KIND).first<Row>();return {revision:row?.revision||0,exists:!!row,data:row?JSON.parse(row.payload) as NoticeData:emptyNotice()};}
const tokenOf=(req:Request)=>{const t=req.headers.get('Authorization')?.replace(/^Bearer /,'')||'';return /^[a-f0-9]{64}$/.test(t)?t:'';};
async function userOf(req:Request,data:NoticeData){const t=tokenOf(req);if(!t)return null;const s=data.sessions[await hash(t)];return s&&s.exp>Date.now()&&data.users[s.user]?s.user:null;}
/** 로그인·가입 시도 제한(15분에 한 곳에서 10번, 사이트 전체 300번). 관리자 로그인 제한과는 따로 셉니다. */
async function allowed(req:Request){
 const now=Date.now(),reset=now+15*60*1000,scopes=[['notice-ip:'+await hash(req.headers.get('CF-Connecting-IP')||'unknown'),10],['notice-global',300]] as const;
 await db().batch(scopes.map(([scope])=>db().prepare('INSERT INTO auth_attempts(scope,count,reset_at) VALUES(?,1,?) ON CONFLICT(scope) DO UPDATE SET count=CASE WHEN reset_at<=? THEN 1 ELSE count+1 END, reset_at=CASE WHEN reset_at<=? THEN ? ELSE reset_at END').bind(scope,reset,now,now,reset)));
 for(const [scope,limit] of scopes){const r=await db().prepare('SELECT count FROM auth_attempts WHERE scope=?').bind(scope).first<{count:number}>();if(!r||r.count>limit)return false;}
 return true;
}
/** 바뀐 자료를 저장합니다. 저장 전 자료는 백업하고(최근 2개만 남김), 동시에 저장되면 다시 읽어 한 번 더 시도합니다. */
async function write(change:(data:NoticeData,now:number)=>Promise<unknown>|unknown){
 for(let attempt=0;attempt<3;attempt++){
  const cur=await readNotice(),now=Date.now(),data=tidy(structuredClone(cur.data),now),result=await change(data,now);
  const payload=JSON.stringify(data);if(payload.length>1_500_000)throw new NoticeError('저장 공간이 다 찼습니다. 관리자에게 알려 주세요.',413);
  const stamp=new Date(now).toISOString(),mutation=random();
  const results=await db().batch([
   db().prepare('INSERT INTO documents(kind,revision,payload,updated_at,actor,last_mutation) VALUES(?,0,?,?,?,?) ON CONFLICT(kind) DO NOTHING').bind(NOTICE_KIND,JSON.stringify(emptyNotice()),stamp,'notice',''),
   db().prepare('INSERT INTO backups(mutation,kind,revision,payload,saved_at,actor) SELECT ?,kind,revision,payload,?,? FROM documents WHERE kind=? AND revision=?').bind(mutation,stamp,'notice',NOTICE_KIND,cur.revision),
   db().prepare('UPDATE documents SET payload=?,revision=revision+1,updated_at=?,actor=?,last_mutation=? WHERE kind=? AND revision=? AND EXISTS(SELECT 1 FROM backups WHERE mutation=? AND kind=? AND revision=?)').bind(payload,stamp,'notice',mutation,NOTICE_KIND,cur.revision,mutation,NOTICE_KIND,cur.revision),
   db().prepare('DELETE FROM backups WHERE kind=? AND revision<(SELECT revision-2 FROM documents WHERE kind=?)').bind(NOTICE_KIND,NOTICE_KIND),
  ]);
  if(results[2].meta.changes===1)return {data,result};
 }
 throw new NoticeError('다른 사람이 동시에 저장하고 있습니다. 잠시 뒤 다시 시도해 주세요.',409);
}
export function OPTIONS(req:Request){return response(req,{},204);}
export async function GET(req:Request){try{const doc=await readNotice();return response(req,{schema:'3on-notice-v1',...publicView(doc.data,await userOf(req,doc.data))});}
 catch{return response(req,{error:'공지 템플릿을 읽지 못했습니다.'},503);}}
export async function POST(req:Request){
 try{
  if(!validOrigin(req))return response(req,{error:'허용되지 않은 주소입니다.'},403);
  const body=await req.text();if(body.length>20000)return response(req,{error:'자료가 너무 큽니다.'},413);
  const b=JSON.parse(body) as Record<string,unknown>,action=b.action;
  if(action==='signup'||action==='login'){
   if(!await allowed(req))return response(req,{error:'시도가 너무 많습니다. 15분 뒤 다시 해 주세요.'},429);
   const key=userKey(b.id),password=checkPassword(b.password),token=random(),tokenHash=await hash(token);
   if(action==='login'){const doc=await readNotice(),u=doc.data.users[key];if(!u||!await samePassword(password,u))return response(req,{error:'아이디 또는 비밀번호가 맞지 않습니다.'},401);}
   const pw=action==='signup'?await hashPassword(password):null;
   const {data}=await write((data,now)=>{
    if(action==='signup'){if(data.users[key])throw new NoticeError('이미 있는 아이디입니다. 다른 아이디로 만들어 주세요.',409);if(Object.keys(data.users).length>=LIMITS.users)throw new NoticeError('더 이상 계정을 만들 수 없습니다. 관리자에게 알려 주세요.',403);
     data.users[key]={name:String(b.id).trim(),...pw!,at:new Date(now).toISOString()};}
    else if(!data.users[key])throw new NoticeError('아이디 또는 비밀번호가 맞지 않습니다.',401);
    addSession(data,key,tokenHash,now);});
   return response(req,{schema:'3on-notice-v1',token,...publicView(data,key)});
  }
  // 관리 페이지의 '공지 계정 관리'(2026-12-09 사용자 결정): 관리자만 아이디 목록을 보고 비밀번호를 초기화합니다.
  if(action==='admin-users'||action==='admin-reset'){
   if(!await actor(req))return response(req,{error:'관리자 인증이 필요합니다.'},401);
   if(action==='admin-users')return response(req,{schema:'3on-notice-accounts-v1',accounts:accountList((await readNotice()).data)});
   const key=userKey(b.id),password=checkPassword(b.password),pw=await hashPassword(password);
   const {data}=await write(data=>resetPassword(data,key,pw));
   return response(req,{schema:'3on-notice-accounts-v1',reset:data.users[key].name,accounts:accountList(data)});
  }
  const doc=await readNotice(),user=await userOf(req,doc.data);
  if(!user)return response(req,{error:'로그인이 필요합니다. 다시 로그인해 주세요.'},401);
  if(action==='logout'){const th=await hash(tokenOf(req));const {data}=await write(data=>{delete data.sessions[th];});return response(req,{schema:'3on-notice-v1',...publicView(data,null)});}
  if(action==='save'){const newId=crypto.randomUUID();const {data,result}=await write((data,now)=>saveTemplate(data,user,b.template,b.id,now,newId));return response(req,{schema:'3on-notice-v1',saved:(result as {id:string}).id,...publicView(data,user)});}
  if(action==='delete'||action==='restore'){const {data}=await write((data,now)=>trashTemplate(data,user,b.id,action==='restore',now));return response(req,{schema:'3on-notice-v1',...publicView(data,user)});}
  return response(req,{error:'요청을 확인해 주세요.'},400);
 }catch(e){
  if(e instanceof NoticeError)return response(req,{error:e.message},e.status);
  return response(req,{error:'공지 템플릿을 저장하지 못했습니다. 다시 시도해 주세요.'},400);
 }
}
