/* 3ON 연결 부품: 서버가 준 추첨 번호(seed)로 경기를 똑같이 다시 만들 수 있게 합니다. 원본 rules.js 는 고치지 않습니다.
   당첨자는 서버가 이미 정했고, 여기의 난수는 경기 장면에만 씁니다. seed 가 없으면 원본의 난수를 그대로 씁니다. */
(root=>{'use strict';
const R=root.MuneoRules,original=R.int;let state=null;
R.seed=hex=>{state=hex==null?null:parseInt(hex,16)>>>0;};
const next=()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return (t^t>>>14)>>>0;};
R.int=max=>{if(state===null)return original(max);if(!Number.isInteger(max)||max<1)throw Error('invalid range');const limit=4294967296-4294967296%max;let v;do v=next();while(v>=limit);return v%max;};
})(typeof window!=='undefined'?window:globalThis);
