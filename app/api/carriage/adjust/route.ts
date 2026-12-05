import { actor,db,read,response,validOrigin } from '../../../../lib/store';
import { validate } from '../../../../lib/validate';
import { applyVipAdjust,kstToday } from '../../../../lib/vip-adjust';
export const dynamic='force-dynamic';
export function OPTIONS(req:Request){return response(req,{},204);}
// 관리자만: 길드원 한 명의 VIP 기준일(마지막 VIP 날짜로 칠 날)과 더해 줄 횟수를 고칩니다. 다른 자료는 건드리지 않고, 직전 자료를 자동 백업합니다.
export async function POST(req:Request){
 try{
  if(!validOrigin(req))return response(req,{error:'허용되지 않은 주소입니다.'},403);
  const user=await actor(req);if(!user)return response(req,{error:'관리자 인증이 필요합니다.'},401);
  const body=await req.text();if(body.length>5000)return response(req,{error:'자료가 너무 큽니다.'},413);
  const b=JSON.parse(body);
  if(typeof b.mutation!=='string'||!/^[a-f0-9-]{32,64}$/.test(b.mutation)||typeof b.memberId!=='string'||!b.memberId||b.memberId.length>200)return response(req,{error:'저장 요청을 확인해 주세요.'},400);
  // 같은 요청이 두 번 오면(응답을 못 받고 다시 보낸 경우) 한 번만 반영합니다
  if(await db().prepare("SELECT 1 FROM documents WHERE kind='carriage' AND last_mutation=?").bind(b.mutation).first())return response(req,{document:await read('carriage'),duplicate:true});
  const member=await db().prepare('SELECT member_id,legacy_canonical FROM growth_members WHERE member_id=?').bind(b.memberId).first<{member_id:string;legacy_canonical:string|null}>();
  if(!member)return response(req,{error:'길드원을 찾지 못했습니다. 최신 자료를 불러온 뒤 다시 골라 주세요.'},404);
  const canonical=member.legacy_canonical||member.member_id,current=await read('carriage');
  const next=validate('carriage',applyVipAdjust(current.data,member.member_id,canonical,{baseline:b.baseline,resolution:b.resolution},kstToday()));
  const now=new Date().toISOString(),result=await db().batch([
   db().prepare("INSERT INTO backups(mutation,kind,revision,payload,saved_at,actor) SELECT ?,kind,revision,payload,?,? FROM documents WHERE kind='carriage' AND revision=?").bind(b.mutation,now,user,current.revision),
   db().prepare("UPDATE documents SET payload=?,revision=revision+1,updated_at=?,actor=?,last_mutation=? WHERE kind='carriage' AND revision=? AND EXISTS(SELECT 1 FROM backups WHERE mutation=? AND kind='carriage' AND revision=?)").bind(JSON.stringify(next),now,user,b.mutation,current.revision,b.mutation,current.revision),
  ]);
  if(result[1].meta.changes!==1)return response(req,{error:'방금 다른 기기에서 자료가 바뀌었습니다. 다시 시도해 주세요.'},409);
  return response(req,{document:await read('carriage'),canonical});
 }catch(e){return response(req,{error:e instanceof Error&&/확인해 주세요/.test(e.message)?e.message:'조정을 저장하지 못했습니다. 다시 시도해 주세요.'},400);}
}
