// VIP 기록 조정 (2026-12-06 사용자 결정): 관리자가 길드원 한 명의 '마지막 VIP 날짜'와 '누적 횟수'를 화면에서 고칠 수 있게 합니다.
// - 날짜: 기준 1회(vipBaseline[회원 번호]=날짜). 그 날짜에 VIP 를 1회 받은 것으로 치며, 실제 운행 기록은 바꾸지 않습니다.
//   보통 저장에서는 한번 정해진 기준을 바꾸지 못하게 막아 두었으므로(lib/vip-weekly.ts protectExclusions), 고치는 길은 이 기능 하나뿐입니다.
// - 횟수: 운행 기록 밖에서 더해 줄 횟수(vipResolution[이름]=횟수). 화면의 누적 횟수 = 이 값 + 운행 기록 수 + 기준 1회.
// 바꿀 때마다 직전 자료를 backups 에 남기므로(누가·언제) 되돌릴 수 있습니다.
export const MAX_VIP_EXTRA = 9999;
export type VipAdjust = {baseline?:string|null;resolution?:number|null};
type Carriage = {vipBaseline?:Record<string,string>;vipResolution?:Record<string,number>;[key:string]:unknown};

function invalid(message:string):never{throw Error(message);}
const FORBIDDEN=['__proto__','constructor','prototype'];
const isDate=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
/** 한국 시간 기준 오늘 날짜 */
export const kstToday=(now=Date.now())=>new Date(now+9*3_600_000).toISOString().slice(0,10);

/** 조정 내용을 마차 자료에 반영한 새 자료를 돌려줍니다(원본은 바꾸지 않음). baseline/resolution 은 주지 않으면 그대로, null 이면 지움. */
export function applyVipAdjust(data:unknown,memberId:string,canonical:string,change:VipAdjust,today:string):Carriage{
 if(!data||typeof data!=='object')invalid('자료 형식을 확인해 주세요.');
 if(!memberId||!canonical||FORBIDDEN.includes(memberId)||FORBIDDEN.includes(canonical))invalid('길드원을 확인해 주세요.');
 const hasBaseline=change.baseline!==undefined,hasResolution=change.resolution!==undefined;
 if(!hasBaseline&&!hasResolution)invalid('바꿀 내용을 확인해 주세요.');
 const next=structuredClone(data) as Carriage;
 if(hasBaseline){
  const baseline={...(next.vipBaseline||{})};
  if(change.baseline===null)delete baseline[memberId];
  else{if(!isDate(change.baseline)||change.baseline>today||change.baseline<'2020-01-01')invalid('기준일을 확인해 주세요. 오늘까지의 날짜만 쓸 수 있습니다.');baseline[memberId]=change.baseline;}
  next.vipBaseline=baseline;
 }
 if(hasResolution){
  const resolution={...(next.vipResolution||{})};
  if(change.resolution===null)delete resolution[canonical];
  else{if(!Number.isSafeInteger(change.resolution)||(change.resolution as number)<0||(change.resolution as number)>MAX_VIP_EXTRA)invalid('횟수를 확인해 주세요.');resolution[canonical]=change.resolution as number;}
  next.vipResolution=resolution;
 }
 return next;
}
