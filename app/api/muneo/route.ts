import { actor,db,response,validOrigin } from '../../../lib/store';
import { readRoster } from '../../../lib/vip-weekly';
import { MUNEO_LIST,muneoPeople,publicDraw,secureIndex,validateMuneo,type MuneoRow } from '../../../lib/muneo';
export const dynamic='force-dynamic';
async function view(admin:boolean){
 const rows=(await db().prepare('SELECT * FROM muneo_draws ORDER BY seq DESC LIMIT '+MUNEO_LIST).all<MuneoRow>()).results;
 return {schema:'3on-muneo-v1',revision:rows[0]?.seq||0,draws:rows.map(r=>publicDraw(r,admin))};
}
const byRequest=(id:string)=>db().prepare('SELECT * FROM muneo_draws WHERE request_id=?').bind(id).first<MuneoRow>();
export function OPTIONS(req:Request){return response(req,{},204);}
// 누구나 볼 수 있습니다(기록 목록). 실행한 관리자는 관리자에게만 보입니다.
export async function GET(req:Request){try{return response(req,await view(!!await actor(req)));}catch{return response(req,{error:'무너 월드 추첨 기록을 읽지 못했습니다.'},503);}}
// 관리자만 추첨합니다. 당첨자는 여기서 정해 저장한 뒤 알려 줍니다. 같은 요청이 여러 번 와도 한 번만 추첨하고,
// 화면이 알고 있는 마지막 기록(revision) 뒤에 다른 추첨이 생겼으면 거절합니다.
export async function POST(req:Request){
 try{
  if(!validOrigin(req))return response(req,{error:'허용되지 않은 주소입니다.'},403);
  const user=await actor(req);if(!user)return response(req,{error:'관리자 인증이 필요합니다.'},401);
  const body=await req.text();if(body.length>50000)return response(req,{error:'자료가 너무 큽니다.'},413);
  const b=validateMuneo(JSON.parse(body));
  const done=async(row:MuneoRow)=>response(req,{...(await view(true)),draw:publicDraw(row,true)});
  const saved=await byRequest(b.requestId);if(saved)return done(saved);
  if(b.redrawOf!==null){
   const old=await db().prepare('SELECT seq,(SELECT r.seq FROM muneo_draws r WHERE r.redraw_of=d.seq) again FROM muneo_draws d WHERE d.seq=?').bind(b.redrawOf).first<{seq:number;again:number|null}>();
   if(!old)return response(req,{error:'재추첨할 기록을 찾지 못했습니다.'},404);
   if(old.again)return response(req,{error:'이미 재추첨한 기록입니다. 새 기록에서 다시 재추첨해 주세요.'},409);
  }
  const people=muneoPeople(b.memberIds,(await readRoster(db())).members),winner=people[secureIndex(people.length)];
  const seed=Array.from(crypto.getRandomValues(new Uint8Array(4)),n=>n.toString(16).padStart(2,'0')).join('');
  let failed:unknown=null;
  try{await db().prepare('INSERT INTO muneo_draws(seq,request_id,drawn_at,actor,mode,duration,prize,participants,winner_member_id,winner_name,seed,redraw_of,reason) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COALESCE(MAX(seq),0) FROM muneo_draws)=?')
   .bind(b.revision+1,b.requestId,new Date().toISOString(),user,b.mode,b.duration,b.prize,JSON.stringify(people),winner.memberId,winner.name,seed,b.redrawOf,b.reason,b.revision).run();}catch(e){failed=e;}
  // 저장된 줄을 다시 읽어 알려 줍니다: 동시에 온 같은 요청은 모두 같은 당첨자를 받습니다.
  const row=await byRequest(b.requestId);if(row)return done(row);
  const now=await view(true);if(now.revision!==b.revision)return response(req,{error:'방금 다른 추첨이 있었습니다. 기록을 확인한 뒤 다시 시작해 주세요.',revision:now.revision},409);
  throw failed;
 }catch(e){const ok=e instanceof Error&&/확인해 주세요/.test(e.message);return response(req,{error:ok?(e as Error).message:'추첨 결과를 저장하지 못해 추첨하지 않았습니다. 다시 시도해 주세요.'},ok?400:503);}
}
