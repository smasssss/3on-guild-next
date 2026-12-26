import { actor,db,read,response,validOrigin } from '../../../../lib/store';
import { validate } from '../../../../lib/validate';
export const dynamic='force-dynamic';
export function OPTIONS(req:Request){return response(req,{},204);}
// 2026-12-26: 관리자만. 마차관리 > 최근 변경 내역에서 고른 자동 백업(그 저장 바로 전 상태)으로 마차·VIP 운영기록을 되돌립니다.
// 지금 자료를 먼저 자동 백업하고, 그 사이 다른 저장이 있었으면(판 번호가 다르면) 아무것도 바꾸지 않습니다. 다른 자료는 건드리지 않습니다.
export async function POST(req:Request){
 try{
  if(!validOrigin(req))return response(req,{error:'허용되지 않은 주소입니다.'},403);
  const user=await actor(req);if(!user)return response(req,{error:'관리자 인증이 필요합니다.'},401);
  const body=await req.text();if(body.length>2000)return response(req,{error:'자료가 너무 큽니다.'},413);
  const b=JSON.parse(body);
  if(typeof b.mutation!=='string'||!/^[a-f0-9-]{32,64}$/.test(b.mutation)||typeof b.backupId!=='string'||!b.backupId||b.backupId.length>100||!Number.isSafeInteger(b.revision))return response(req,{error:'되돌리기 요청을 확인해 주세요.'},400);
  if(await db().prepare("SELECT 1 FROM documents WHERE kind='carriage' AND last_mutation=?").bind(b.mutation).first())return response(req,{document:await read('carriage'),duplicate:true});
  const backup=await db().prepare("SELECT payload FROM backups WHERE kind='carriage' AND mutation=?").bind(b.backupId).first<{payload:string}>();
  if(!backup)return response(req,{error:'고른 백업을 찾지 못했습니다. 목록을 다시 불러와 주세요.'},404);
  const current=await read('carriage');
  if(current.revision!==b.revision)return response(req,{error:'방금 다른 기기에서 마차 자료가 바뀌었습니다. 목록을 다시 불러온 뒤 골라 주세요.',document:current},409);
  const payload=JSON.stringify(validate('carriage',JSON.parse(backup.payload))),now=new Date().toISOString();
  const result=await db().batch([
   db().prepare("INSERT INTO backups(mutation,kind,revision,payload,saved_at,actor) SELECT ?,kind,revision,payload,?,? FROM documents WHERE kind='carriage' AND revision=?").bind(b.mutation,now,user,current.revision),
   db().prepare("UPDATE documents SET payload=?,revision=revision+1,updated_at=?,actor=?,last_mutation=? WHERE kind='carriage' AND revision=? AND EXISTS(SELECT 1 FROM backups WHERE mutation=? AND kind='carriage' AND revision=?)").bind(payload,now,user,b.mutation,current.revision,b.mutation,current.revision),
  ]);
  if(result[1].meta.changes!==1)return response(req,{error:'방금 다른 기기에서 마차 자료가 바뀌었습니다. 다시 시도해 주세요.'},409);
  return response(req,{document:await read('carriage')});
 }catch{return response(req,{error:'되돌리지 못했습니다. 지금 자료는 그대로입니다. 다시 시도해 주세요.'},400);}
}
