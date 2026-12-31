// 무너 월드 추첨 (2026-12-31 사용자 요청, 원작: 니니). 당첨자는 서버가 암호학적 난수로 정해 먼저 저장하고, 화면은 그 결과로 끝나는 경기를 보여 줍니다.
// 기록은 새 표 muneo_draws 에 덧붙이기만 합니다. 재추첨도 새 줄이며, 이전 기록은 사유와 함께 그대로 남습니다.
export const MUNEO_MODES=['treasure','doors','tower','rocket','horse','duel','boxes','train','magnet','siege','cards','land','belt'] as const;
export const MUNEO_DURATIONS=[30,45,60,90] as const;
export const MUNEO_MIN=2;
export const MUNEO_MAX=60; // 원본과 같은 인원 제한 (2026-12-31 사용자 결정)
export const MUNEO_LIST=200; // 화면에 보여 주는 최근 기록 수. 더 오래된 기록도 표에는 남습니다.
export type MuneoPerson={memberId:string;name:string};
export type MuneoRequest={requestId:string;revision:number;mode:string;duration:number;prize:string;memberIds:string[];redrawOf:number|null;reason:string|null};
export type MuneoRow={seq:number;request_id:string;drawn_at:string;actor:string;mode:string;duration:number;prize:string;participants:string;winner_member_id:string;winner_name:string;seed:string;redraw_of:number|null;reason:string|null};
function invalid(message:string):never{throw Error(message);}

export function validateMuneo(input:unknown):MuneoRequest{
 if(!input||typeof input!=='object')invalid('추첨 요청을 확인해 주세요.');
 const b=input as Record<string,unknown>;
 if(typeof b.requestId!=='string'||!/^[a-f0-9-]{32,64}$/.test(b.requestId)||!Number.isSafeInteger(b.revision)||(b.revision as number)<0)invalid('추첨 요청을 확인해 주세요.');
 if(!(MUNEO_MODES as readonly unknown[]).includes(b.mode))invalid('게임을 확인해 주세요.');
 if(!(MUNEO_DURATIONS as readonly unknown[]).includes(b.duration))invalid('게임 시간을 확인해 주세요.');
 const prize=typeof b.prize==='string'?b.prize.trim():'';if(!prize||prize.length>60)invalid('상품(1~60자)을 확인해 주세요.');
 const ids=b.memberIds;
 if(!Array.isArray(ids)||!ids.every(x=>typeof x==='string'&&x.length>0&&x.length<=128)||new Set(ids).size!==ids.length)invalid('참가자 명단을 확인해 주세요.');
 if(ids.length<MUNEO_MIN||ids.length>MUNEO_MAX)invalid('참가자는 '+MUNEO_MIN+'명부터 '+MUNEO_MAX+'명까지입니다. 인원을 확인해 주세요.');
 let redrawOf:number|null=null,reason:string|null=null;
 if(b.redrawOf!=null){
  if(!Number.isSafeInteger(b.redrawOf)||(b.redrawOf as number)<1)invalid('재추첨할 기록을 확인해 주세요.');
  redrawOf=b.redrawOf as number;reason=typeof b.reason==='string'?b.reason.trim():'';
  if(!reason||reason.length>200)invalid('재추첨 사유(1~200자)를 확인해 주세요.');
 }
 return {requestId:b.requestId as string,revision:b.revision as number,mode:b.mode as string,duration:b.duration as number,prize,memberIds:ids as string[],redrawOf,reason};
}

/** 0 이상 max 미만의 정수를 치우침 없이 고릅니다(암호학적 난수, 남는 구간은 버리고 다시 뽑음). */
export function secureIndex(max:number,fill:(a:Uint32Array)=>Uint32Array=a=>crypto.getRandomValues(a)){
 if(!Number.isSafeInteger(max)||max<1||max>0x100000000)throw Error('range');
 const limit=0x100000000-0x100000000%max,a=new Uint32Array(1);
 do fill(a);while(a[0]>=limit);
 return a[0]%max;
}

/** 고른 사람이 모두 현역 길드원인지 확인하고, 이름은 서버의 명단에서 가져옵니다. 같은 닉네임이 있으면 뒤에 번호를 붙여 구분합니다. */
export function muneoPeople(ids:string[],members:{memberId:string;nickname:string;current:boolean}[]):MuneoPerson[]{
 const by=new Map(members.filter(m=>m.current).map(m=>[m.memberId,m])),used=new Set<string>();
 return ids.map(id=>{
  const m=by.get(id);if(!m)invalid('현역 길드원이 아닌 사람이 있습니다. 명단을 새로 불러와 확인해 주세요.');
  const base=m.nickname.trim()||id;let name=base,n=2;while(used.has(name))name=base+' ('+n+++')';used.add(name);
  return {memberId:id,name};
 });
}

export function publicDraw(r:MuneoRow,admin:boolean){
 return {seq:r.seq,at:r.drawn_at,mode:r.mode,duration:r.duration,prize:r.prize,participants:JSON.parse(r.participants) as MuneoPerson[],winner:{memberId:r.winner_member_id,name:r.winner_name},seed:r.seed,redrawOf:r.redraw_of,reason:r.reason,...(admin?{actor:r.actor}:{})};
}
