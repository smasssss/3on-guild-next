(function(root){
'use strict';
const R={};
R.int=max=>{if(!Number.isInteger(max)||max<1)throw new Error('invalid range');const arr=new Uint32Array(1);const limit=4294967296-4294967296%max;do{crypto.getRandomValues(arr)}while(arr[0]>=limit);return arr[0]%max};
R.rand=()=>R.int(16777216)/16777216;
R.shuffle=arr=>{const a=arr.slice();for(let i=a.length-1;i>0;i--){let j=R.int(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
R.best=(players,score)=>{const max=Math.max(...players.map(score)),tied=players.filter(p=>score(p)===max);return tied[R.int(tied.length)]};
R.plan=members=>{const a=R.shuffle(members),waves=[];let n=a.length,idx=0;while(n>1){let next=n<=4?n-1:Math.max(3,Math.floor(n*.69));if(next>=n)next=n-1;waves.push({victims:a.slice(idx,idx+n-next),left:next});idx+=n-next;n=next}return{waves,winner:a.at(-1)}};
const raceEvents={
 horse:[
  {id:'slip',icon:'🍌',title:'바나나 미끄러짐!',detail:'바나나를 밟아 한 바퀴 돌며 감속!',factor:.12,dur:1.6,color:'#ffe35c'},
  {id:'reverse',icon:'↩️',title:'역주행!',detail:'말이 반대로 돌아 달립니다!',factor:-.85,dur:1.4,color:'#ff93b0'},
  {id:'slow',icon:'💦',title:'진흙탕!',detail:'발이 빠져 속도가 뚝 떨어집니다!',factor:.22,dur:2.5,color:'#dbad79'},
  {id:'jump',icon:'🪽',title:'날개 점프!',detail:'공중으로 솟아오르며 앞질러 갑니다!',factor:2.7,dur:1.2,color:'#b5f4ff'},
  {id:'boost',icon:'⚡',title:'질주 부스터!',detail:'순간 가속으로 순위를 역전합니다!',factor:2.5,dur:2.0,color:'#ffe477'},
  {id:'freeze',icon:'🧊',title:'얼음 정지!',detail:'말이 얼어붙어 잠시 멈춥니다!',factor:0,dur:1.2,color:'#b1e9ff'}
 ],
 rocket:[
  {id:'slip',icon:'☄️',title:'운석 충돌!',detail:'충돌로 회전하며 급감속!',factor:.09,dur:1.6,color:'#ffb18a'},
  {id:'reverse',icon:'🕳️',title:'블랙홀 역류!',detail:'중력에 붙잡혀 뒤로 밀려납니다!',factor:-.95,dur:1.4,color:'#cfb5ff'},
  {id:'slow',icon:'🌫️',title:'성운 지대!',detail:'짙은 성운이 추진력을 약화시킵니다!',factor:.25,dur:2.5,color:'#b9baff'},
  {id:'jump',icon:'🌀',title:'워프 도약!',detail:'공간을 가로질러 빠르게 전진!',factor:2.9,dur:1.2,color:'#acf5ff'},
  {id:'boost',icon:'🔥',title:'로켓 풀부스터!',detail:'추진력을 폭발시켜 추월합니다!',factor:2.7,dur:2,color:'#ffc076'},
  {id:'freeze',icon:'🧊',title:'엔진 셧다운!',detail:'엔진이 멈춰 잠시 정지!',factor:0,dur:1.2,color:'#b1e9ff'}
 ]
};
R.raceEvents=raceEvents;
R.race=(members,duration,kind='rocket')=>{
 const variants=raceEvents[kind]||raceEvents.rocket,lanes=R.shuffle(members),paths=new Map(),dt=.1;
 // Every racer uses the same distribution; the actual simulated first arrival wins.
 for(let i=0;i<lanes.length;i++){
  const p=lanes[i],lane=(i+.5)/lanes.length,base=(.97+R.rand()*.12)/duration,steps=[0],effects=[];let rawFinish=duration*3;
  let distance=0,time=0,next=1.3+R.rand()*4.0,active=null,pace=.84+R.rand()*.32,nextPace=1+R.rand()*2;
  while(time<duration*3&&distance<1){
   if(time>=nextPace){pace=.70+R.rand()*.67;nextPace=time+1.3+R.rand()*2.1}
   if(active&&time>=active.end){active=null;next=time+1.1+R.rand()*3.2}
   if(!active&&time>=next){const def=variants[R.int(variants.length)];active={...def,start:time,end:time+def.dur*(.8+R.rand()*.45)};effects.push(active)}
   const speed=base*pace*(active?active.factor:1);const nextDist=Math.max(0,distance+speed*dt);
   if(nextDist>=1){rawFinish=time+dt*(1-distance)/(nextDist-distance);distance=1;steps.push(1);break}
   distance=nextDist;steps.push(distance);time+=dt;
  }
  if(distance<1){rawFinish=time+duration*.25;while(time<rawFinish){time+=dt;steps.push(Math.min(1,distance+(1-distance)*(1-(rawFinish-time)/(duration*.25))))}}
  paths.set(p,{steps,rawFinish,events:effects,lane,seed:R.rand()*6.283,dt});
 }
 const fastest=Math.min(...Array.from(paths.values(),p=>p.rawFinish));
 const tied=members.filter(p=>Math.abs(paths.get(p).rawFinish-fastest)<1e-8),winner=tied[R.int(tied.length)],scale=duration/fastest;
 for(const [racer,path] of paths){path.finish=racer===winner?duration:Math.max(duration+1e-7,path.rawFinish*scale);path.scale=scale;path.events=path.events.map(e=>({...e,start:e.start*scale,end:e.end*scale}));}
 return{winner,paths};
};
R.progress=(data,time)=>{
 const raw=Math.max(0,time/data.scale),index=Math.floor(raw/data.dt),f=raw/data.dt-index;
 const p=time>=data.finish?1:Math.min(.999999,(data.steps[Math.min(index,data.steps.length-1)]||0)*(1-f)+(data.steps[Math.min(index+1,data.steps.length-1)]||0)*f);
 const event=data.events.find(e=>time>=e.start&&time<e.end&&time<data.finish)||null;
 return{p,x:Math.max(.014,Math.min(.986,data.lane+Math.sin(time*.7+data.seed)*.018)),event,u:event?(time-event.start)/(event.end-event.start):0};
};
const hazards={
 doors:[['🚪','함정 문','잘못 열린 문 뒤의 함정!'],['🕳️','숨겨진 구덩이','바닥이 갑자기 열립니다!'],['🔄','문 위치 교환','문이 뒤섞이며 운명이 바뀝니다!']],
 tower:[['🧱','블록 붕괴','발판이 부서져 아래로 떨어집니다!'],['💨','돌풍','바람에 무너들이 휘청거립니다!'],['⚡','충격파','탑이 흔들리며 균열이 생깁니다!']],
 train:[['🚂','객차 분리','열차 뒷부분이 떨어져 나갑니다!'],['💨','급제동','무너들이 앞으로 쏠립니다!'],['💥','철로 장애물','객차가 충격에 흔들립니다!']],
 magnet:[['🧲','자기장 흡인','강력한 자석이 무너를 끌어당깁니다!'],['🔄','극성 반전','반대 방향으로 튕겨 나갑니다!'],['⚡','전류 폭발','연구소에서 전자기장이 폭주합니다!']],
 siege:[['💣','포탄 낙하','공성 포탄이 날아옵니다!'],['🔥','화염 충격','왕성 전장에 불길이 번집니다!'],['💥','성벽 충격','충격파가 무너들을 밀어냅니다!']],
 belt:[['🔨','거대 망치','망치가 떨어집니다!'],['⚙️','회전 기어','기어에 밀려납니다!'],['↩️','벨트 역회전','컨베이어가 반대로 돌아갑니다!']]
};
R.hazards=(members,id)=>{
 let live=members.slice(),waves=[];
 while(live.length>1){
  const n=live.length,cut=n<=4?1:n-Math.max(3,Math.floor(n*.69));
  const shuffled=R.shuffle(live),threats=shuffled.slice(0,Math.min(n,cut+Math.max(1,Math.round(cut*.36)))),protectedCount=Math.min(threats.length-cut,Math.max(1,Math.floor(cut*.45)));
  const saved=R.shuffle(threats).slice(0,protectedCount),victims=R.shuffle(threats.filter(p=>!saved.includes(p))).slice(0,cut);
  const spare=threats.filter(p=>!saved.includes(p)&&!victims.includes(p));saved.push(...spare);
  const type=(hazards[id]||hazards.tower)[R.int(3)];
  const saves=saved.map(p=>({p,icon:R.int(2)?'🛡️':'🪽'}));
  live=live.filter(p=>!victims.includes(p));waves.push({victims,threats,saved:saves,left:live.length,hazard:{icon:type[0],title:type[1],detail:type[2]}});
 }
 return{waves,winner:live[0]};
};
const attackTypes=[
 {id:'punch',icon:'👊',title:'연속 펀치',damage:()=>10+R.int(11),color:'#ffe6be'},
 {id:'kick',icon:'💥',title:'회전 킥',damage:()=>15+R.int(11),color:'#ffb47b'},
 {id:'ultimate',icon:'🔥',title:'필살기 폭발!',damage:()=>34+R.int(19),color:'#ff6f8b'},
 {id:'counter',icon:'⚡',title:'카운터 어택!',damage:()=>24+R.int(17),color:'#b4f4ff'},
 {id:'guard',icon:'🛡️',title:'완벽 방어!',damage:()=>2+R.int(6),color:'#a8e4ff'},
 {id:'dodge',icon:'💨',title:'회피 성공!',damage:()=>0,color:'#cbe6fa'}
];
R.fight=(a,b)=>{
 const hp=[100,100],actors=[a,b],steps=[];let last=-1;
 for(let i=0;i<14&&hp.every(v=>v>0);i++){
  const atk=R.int(2),def=1-atk,roll=R.int(100);
  const type=roll<26?attackTypes[0]:roll<46?attackTypes[1]:roll<66?attackTypes[2]:roll<78?attackTypes[3]:roll<90?attackTypes[4]:attackTypes[5];
  const actual=type.id==='counter'?def:atk,target=1-actual,dmg=type.damage(),before=hp.slice();
  hp[target]=Math.max(0,hp[target]-dmg);last=actual;
  steps.push({id:type.id,icon:type.icon,title:type.title,color:type.color,attacker:actors[actual],target:actors[target],damage:dmg,before,after:hp.slice()});
 }
 let idx=hp[0]===hp[1]?R.int(2):hp[0]>hp[1]?0:1;
 if(hp.every(v=>v>0)){const before=hp.slice(),dmg=hp[1-idx];hp[1-idx]=0;steps.push({id:'ultimate',icon:'🔥',title:'연장전 결정타!',color:'#ff759e',attacker:actors[idx],target:actors[1-idx],damage:dmg,before,after:hp.slice()})}
 return{a,b,winner:actors[idx],loser:actors[1-idx],steps,hp};
};
R.duels=members=>{let live=R.shuffle(members),waves=[];while(live.length>1){const shuffled=R.shuffle(live),pairs=[],victims=[],next=[];for(let i=0;i<shuffled.length;i+=2){const a=shuffled[i],b=shuffled[i+1];if(b===undefined){pairs.push({a,b:null,winner:a,loser:null,steps:[],hp:[100,0]});next.push(a);continue}const match=R.fight(a,b);pairs.push(match);victims.push(match.loser);next.push(match.winner)}waves.push({pairs,victims,left:next.length});live=next}return{waves,winner:live[0]}};
R.fightFrame=(pair,u)=>{if(!pair?.steps?.length)return null;const n=pair.steps.length,v=Math.max(0,Math.min(.999999,(u-.10)/.87)),index=Math.min(n-1,Math.floor(v*n)),step=pair.steps[index],phase=v*n-index;return{step,index,phase,hp:phase>=.52?step.after:step.before}};
R.cards=members=>{let live=members.slice(),gone=[],waves=[],turn=0;while(live.length>1){turn++;if(turn===3&&gone.length&&live.length>=2){const revive=R.shuffle(gone).slice(0,Math.min(2,gone.length));live.push(...revive);gone=gone.filter(x=>!revive.includes(x));waves.push({victims:[],revive,left:live.length,card:'부활'});continue}const n=live.length,remove=n<=3?1:Math.max(1,Math.floor(n*.27));const threats=R.shuffle(live).slice(0,Math.min(n,remove+1)),protectedP=threats.length>remove?threats[R.int(threats.length)]:null,victims=R.shuffle(threats.filter(p=>p!==protectedP)).slice(0,remove);gone.push(...victims);live=live.filter(p=>!victims.includes(p));waves.push({victims,revive:[],saved:protectedP?[{p:protectedP,icon:'🛡️'}]:[],threats,left:live.length,card:turn%3===0?'운명 교환':turn%3===1?'즉시 탈락':'방패와 함정'})}return{waves,winner:live[0]}};
root.MuneoRules=R;if(typeof module!=='undefined')module.exports=R;
})(typeof window!=='undefined'?window:globalThis);
