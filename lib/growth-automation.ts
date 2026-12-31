import { completeRoster, reuseUnlessChanged } from './growth-roster';
// Deterministic Workers/D1 pipeline. No AI service or connector is used here.
export const GG_MAX_AGE=3*86_400_000;
export const ALLIANCE_URL='https://lastasylum.gg/api/alliance/50373046';
// 2026-11-13 사용자 결정: 명단은 Last Asylum Tracker 공개 API(키 필요)에서 받습니다. .gg보다 실제 게임 명단에 빨리 맞습니다.
// 키(TRACKER_API_KEY)가 없거나 트래커가 실패하면 그 시간에는 예전처럼 .gg에서 받습니다. 받은 자료는 .gg와 같은 모양으로 바꿔 저장합니다.
export const TRACKER_URL='https://api.lastasylumtracker.com/v1/alliances/50373046';
export function fromTracker(j:any){
  if(!j||Number(j.union_id)!==50373046||!Array.isArray(j.members))throw Error('WRONG_ALLIANCE');
  const sec=(v:any)=>v==null||!Number.isFinite(Number(v))?null:Math.floor(Number(v));
  return {id:50373046,server:Number(j.sid),tag:String(j.abbr),members:Number(j.member_count),power:Number(j.power),asOf:sec(j.updated_at),source:'lastasylumtracker',
    roster:j.members.map((m:any)=>({id:String(m.uid),name:m.nick_name,power:m.power,castle:m.lv,rank:Number.isInteger(m.rank_code)&&m.rank_code>100&&m.rank_code<=105?m.rank_code-100:null,
      activity:m.active??null,kills:m.kills??null,joined:sec(m.joined_at)===null?null:sec(m.joined_at)!*1000}))};
}
export const COLLECT_CRON='0 * * * *';
export const CLOSE_CRON='10 15 * * *';
// One account Cron slot; only the hourly tick and 15:10 UTC do work.
export const COMBINED_CRON='0,10 * * * *';
export function scheduledAction(cron:string,time:number){
 if(cron===CLOSE_CRON)return 'close';
 if(cron===COLLECT_CRON)return 'collect';
 if(cron!==COMBINED_CRON)return 'idle';
 const d=new Date(time);
 return d.getUTCMinutes()===0?'collect':d.getUTCHours()===15&&d.getUTCMinutes()===10?'close':'idle';
}
const HOUR=3_600_000, DAY=24*HOUR;
type Row={id:string;name:string;power:number;castle:number;rank:number|null;activity:number|null;kills:number|null;joined:number|null};
type Snapshot={id:string;server:number;tag:string;members:number;power:number;asOf:number;roster:Row[]};
type AutoEnv={DB?:D1Database;GROWTH_AUTO_MODE?:string;TRACKER_API_KEY?:string};
export const kstDate=(ms:number)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
export const cutoffFor=(date:string)=>Date.parse(date+'T00:00:00+09:00')+DAY;
const canonical=(x:any):string=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
async function digest(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');}
const number=(n:any,max=999_999_999_999)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const json=(x:any)=>JSON.stringify(x);
const stmt=(db:D1Database,sql:string,...values:any[])=>db.prepare(sql).bind(...values);
const all=async(db:D1Database,sql:string,...v:any[])=>(await stmt(db,sql,...v).all<any>()).results;
const first=async(db:D1Database,sql:string,...v:any[])=>stmt(db,sql,...v).first<any>();
// Select one physical row per game ID before joining; avoid scanning every hourly observation.
export const LATEST_VALID_HOURLY_SQL = `SELECT o.* FROM growth_external_ids e JOIN growth_hourly_observations o ON o.game_id=e.game_id AND o.rowid=(SELECT x.rowid FROM growth_hourly_observations x WHERE x.game_id=e.game_id AND x.status='valid' ORDER BY x.source_as_of DESC LIMIT 1)`;
async function approvedLatest(db:D1Database){return all(db,`WITH RECURSIVE l(batch_id) AS(
  SELECT batch_id FROM (SELECT batch_id FROM growth_batches WHERE state='published' ORDER BY observed_date DESC,published_revision DESC LIMIT 1)
  UNION ALL SELECT parent.batch_id FROM growth_batches b JOIN l USING(batch_id) JOIN growth_batches parent ON parent.batch_id=b.supersedes_batch_id WHERE parent.state IN ('published','superseded'))
  SELECT e.member_id,o.power,o.level,o.rank,o.observed_date FROM growth_external_ids e JOIN growth_observations o ON o.observation_id=(SELECT x.observation_id FROM growth_observations x JOIN l USING(batch_id) WHERE x.member_id=e.member_id AND x.status='active' ORDER BY x.observed_date DESC,x.original_order DESC LIMIT 1)`);}

// The source's member counter and roster list refresh at different moments. The roster
// list is authoritative; only this count comparison has a tolerance. Every other check is unchanged.
export const ROSTER_COUNT_TOLERANCE=2;
export function validateSnapshot(input:any,calledAt:number):Snapshot {
  if(!input||String(input.id)!=='50373046'||input.server!==295||input.tag!=='3ON')throw Error('WRONG_ALLIANCE');
  if(!number(input.asOf,9_999_999_999)||input.asOf*1000>calledAt+300_000||input.asOf*1000<Date.parse('2026-01-01'))throw Error('INVALID_ASOF');
  if(!number(input.power)||!number(input.members,500)||input.members<1||!Array.isArray(input.roster)||input.roster.length<1||Math.abs(input.roster.length-input.members)>ROSTER_COUNT_TOLERANCE)throw Error('INCOMPLETE_ROSTER');
  const ids=new Set<string>();
  for(const r of input.roster){
    if(typeof r.id!=='string'||!/^\d{1,24}$/.test(r.id)||ids.has(r.id))throw Error('DUPLICATE_OR_INVALID_ID');ids.add(r.id);
    if(typeof r.name!=='string'||!r.name.trim()||r.name.length>100||!number(r.power)||!number(r.castle,999)||r.castle<1||(r.rank!=null&&(!Number.isInteger(r.rank)||r.rank<1||r.rank>5)))throw Error('INVALID_PLAYER');
    if(r.activity!=null&&!number(r.activity))throw Error('INVALID_ACTIVITY');
    if(r.kills!=null&&!number(r.kills))throw Error('INVALID_KILLS');
    // Since 2026-11-06 the source sends joined=-1 for an unknown join time: treat it as unknown.
    if(r.joined===-1)r.joined=null;
    if(r.joined!=null&&(!number(r.joined,9_999_999_999_999)||r.joined>calledAt+300_000))throw Error('INVALID_JOINED');
  }
  return input;
}
// Since 2026-11-04 the source has sent a whole-UTC-day asOf on every hourly response.
// A day-aligned asOf is not an observation time, so the stored receipt time is used instead
// (never later than the actual receipt and never in the future); the raw value is kept as evidence.
export const dayAlignedAsOf=(asOf:number)=>asOf%86_400===0;
export function sourceTimeOf(source:{asOf:number},receivedAt:number){return dayAlignedAsOf(source.asOf)?receivedAt:source.asOf*1000;}

// Compare against the last accepted raw observation, never against a guild total.
export function anomaly(r:Row,previous:any):string|null {
  if(!previous)return null;
  if(r.castle<previous.level)return '성 레벨 하락 · 원본 검토 필요';
  if(previous.power>0&&Math.abs(r.power-previous.power)>5_000_000&&(r.power>previous.power*2||r.power<previous.power*.35))return '전투력 급변 · 원본 검토 필요';
  return null;
}

export async function ingestStored(db:D1Database,runId:string,acceptedAt=Date.now()) {
  const run=await first(db,'SELECT * FROM growth_auto_runs WHERE run_id=?',runId);
  if(!run||!run.raw_json)throw Error('RAW_RESPONSE_UNAVAILABLE');
  if(['accepted','partial','duplicate','invalid','stale'].includes(run.status))return {status:run.status,run_id:runId};
  let source:Snapshot;
  try{source=validateSnapshot(JSON.parse(run.raw_json),run.called_at)}catch(e){
    await stmt(db,"UPDATE growth_auto_runs SET status='invalid',error=?,completed_at=? WHERE run_id=?",String((e as Error).message),acceptedAt,runId).run();return {status:'invalid',run_id:runId};
  }
  const aligned=dayAlignedAsOf(source.asOf),sourceTime=sourceTimeOf(source,run.received_at??run.called_at);
  // Raw source time and our call/receipt times are kept apart; receipt time is never a measurement time.
  const timing={source_as_of_raw:source.asOf,source_time_basis:aligned?'received_at':'source_as_of',called_at:run.called_at,received_at:run.received_at??null};
  const contentHash=await digest(canonical({id:source.id,asOf:source.asOf,members:source.members,power:source.power,roster:[...source.roster].sort((a,b)=>a.id.localeCompare(b.id))}));
  const rosterBefore=await completeRoster(db).catch(()=>null),rosterPartial=JSON.parse(run.raw_json).rosterPartial===true;
  // Unchanged data is a duplicate collection (a further hourly confirmation), never new hourly rows.
  // With a whole-day asOf, "unchanged" means identical to the newest stored snapshot.
  const existing=await first(db,aligned
    ?'SELECT s.snapshot_id,r.raw_hash FROM growth_auto_snapshots s JOIN growth_auto_runs r ON r.run_id=s.run_id WHERE s.content_hash=? AND s.source_as_of=(SELECT MAX(source_as_of) FROM growth_auto_snapshots)'
    :'SELECT s.snapshot_id,r.raw_hash FROM growth_auto_snapshots s JOIN growth_auto_runs r ON r.run_id=s.run_id WHERE s.source_as_of=? AND s.content_hash=?',...(aligned?[contentHash]:[sourceTime,contentHash]));
  if(existing){await stmt(db,"UPDATE growth_auto_runs SET status='duplicate',snapshot_id=?,source_as_of=?,content_hash=?,completed_at=?,validation_json=?,raw_json=CASE WHEN raw_hash=? THEN NULL ELSE raw_json END WHERE run_id=?",existing.snapshot_id,sourceTime,contentHash,acceptedAt,json({...timing,content:'unchanged',members:source.members,roster:source.roster.length,count_gap:source.roster.length-source.members}),existing.raw_hash,runId).run();await recordRosterChanges(db,rosterBefore,runId,acceptedAt);return {status:'duplicate',run_id:runId};}
  // The source's own time may not go backwards (an older whole-day asOf is older data).
  const lastRaw=await first(db,"SELECT MAX(COALESCE(json_extract(validation_json,'$.source_as_of_raw')*1000,source_as_of)) t FROM growth_auto_runs WHERE status IN ('accepted','partial')");
  const last=await first(db,'SELECT MAX(source_as_of) t FROM growth_auto_snapshots');
  if(last?.t>sourceTime||lastRaw?.t>source.asOf*1000){await stmt(db,"UPDATE growth_auto_runs SET status='stale',source_as_of=?,content_hash=?,completed_at=?,error='SOURCE_TIME_REGRESSED' WHERE run_id=?",sourceTime,contentHash,acceptedAt,runId).run();return {status:'stale',run_id:runId};}
  if(await first(db,'SELECT snapshot_id FROM growth_auto_snapshots WHERE source_as_of=?',sourceTime)){
    await stmt(db,"UPDATE growth_auto_runs SET status='invalid',source_as_of=?,completed_at=?,error='CHANGED_DATA_WITH_SAME_ASOF' WHERE run_id=?",sourceTime,acceptedAt,runId).run();return {status:'invalid',run_id:runId};
  }
  const snapshotId='auto_'+await digest(sourceTime+':'+contentHash);
  const mappings=await all(db,'SELECT e.*,m.display_name FROM growth_external_ids e LEFT JOIN growth_members m USING(member_id)');
  const byId=new Map(mappings.map(m=>[m.game_id,m]));
  const identities=await all(db,"SELECT member_id,display_name raw FROM growth_members UNION SELECT member_id,legacy_canonical raw FROM growth_members WHERE legacy_canonical IS NOT NULL UNION SELECT member_id,raw_value raw FROM growth_identity_decisions WHERE status='confirmed'");
  const names=new Set(identities.map(r=>r.raw));
  const previous=await all(db,LATEST_VALID_HOURLY_SQL);
  const prev=new Map(previous.map(p=>[p.game_id,p]));
  const approved=new Map((await approvedLatest(db)).map(p=>[p.member_id,p]));
  const revision=await first(db,"SELECT value FROM growth_meta WHERE key='identity_revision'");
  const rows:any[]=[],newMappings:any[]=[],newMembers:any[]=[],events:any[]=[],renames:any[]=[];
  const event=(kind:string,r:any,status:string,before:any,after:any,reason?:string)=>events.push({event_id:snapshotId+'_'+kind+'_'+r.game_id,kind,game_id:r.game_id,member_id:r.member_id,source_as_of:sourceTime,created_at:acceptedAt,status,before_json:before==null?null:json(before),after_json:after==null?null:json(after),reason:reason||null});
  const sameNames=new Map<string,number>();for(const r of source.roster)sameNames.set(r.name,(sameNames.get(r.name)||0)+1);
  for(const r of source.roster){
    let m=byId.get(r.id),reason=anomaly(r,prev.get(r.id)||approved.get(m?.member_id));
    // A missing rank (seen 2026-11-05) holds only this player for review; the roster is still accepted.
    if(r.rank==null)reason=reason||'등급 누락 · 원본 검토 필요';
    if(!m){
      const collision=names.has(r.name)||sameNames.get(r.name)!==1;
      m={game_id:r.id,member_id:collision?null:'game_50373046_'+r.id,source_name:r.name,status:collision?'review':'confirmed',evidence:collision?'동일 이름의 기존 회원 또는 동명이인 · 수동 연결 필요':'새 게임 ID · 완전한 허가 길드 로스터',departed_at:null};
      newMappings.push(m);byId.set(r.id,m);
      if(m.member_id)newMembers.push({member_id:m.member_id,display_name:r.name});
      event(collision?'identity_review':'new',m,collision?'pending':'recorded',null,{name:r.name,joined_at:r.joined});
    }
    if(m.status!=='confirmed')reason=reason||'게임 ID 연결 검토 필요';
    if(m.departed_at){reason=reason||'탈퇴 확정 후 재관측 · 재가입 검토';event('rejoin_candidate',m,'pending',null,{name:r.name});}
    const row={snapshot_id:snapshotId,game_id:r.id,member_id:m.member_id||null,source_as_of:sourceTime,received_at:run.received_at,accepted_at:acceptedAt,source_name:r.name,power:r.power,level:r.castle,rank:r.rank==null?(prev.get(r.id)?.rank??approved.get(m.member_id)?.rank??'R?'):'R'+r.rank,activity:r.activity??null,kills:r.kills??null,joined_at:r.joined??null,status:reason?'review':'valid',reason};rows.push(row);
    if(reason)event('observation_review',m,'pending',prev.get(r.id)||null,row,reason);
    if(!reason&&m.source_name!==r.name){renames.push({...m,source_name:r.name});event('nickname',m,'recorded',{name:m.display_name||m.source_name},{name:r.name});}
    const p=prev.get(r.id)||approved.get(m.member_id);if(!reason&&p?.rank!==undefined&&p.rank!==row.rank)event('rank',m,'recorded',{rank:p.rank},{rank:row.rank});
  }
  const present=new Set(source.roster.map(r=>r.id));
  // Only members still on the confirmed roster can become departure candidates; members the
  // 3-collection rule already removed are not re-flagged every hour.
  const onRoster=rosterBefore?new Set(rosterBefore.gameIds):null;
  // A roster that may be missing people (tracker only, .gg unavailable) raises no absence candidates.
  if(!rosterPartial)for(const m of mappings)if(m.status==='confirmed'&&!m.departed_at&&!present.has(m.game_id)&&(!onRoster||onRoster.has(m.game_id)))event('departure_candidate',m,'pending',null,null,'명단 미관측 · 탈퇴 미확정');
  const guard='auto-ingest-'+runId;
  const statements=[
    stmt(db,"INSERT INTO growth_tx_guards VALUES(?,CASE WHEN NOT EXISTS(SELECT 1 FROM growth_auto_snapshots WHERE source_as_of=? ) AND EXISTS(SELECT 1 FROM growth_auto_runs WHERE run_id=? AND status IN ('received','db_error')) AND (SELECT value FROM growth_meta WHERE key='identity_revision')=? THEN 1 ELSE NULL END,?)",guard,sourceTime,runId,revision.value,new Date(acceptedAt).toISOString()),
    stmt(db,'INSERT INTO growth_auto_snapshots(snapshot_id,source_as_of,content_hash,run_id,received_at,accepted_at,member_count,guild_power) VALUES(?,?,?,?,?,?,?,?)',snapshotId,sourceTime,contentHash,runId,run.received_at,acceptedAt,source.roster.length,source.power),
  ];
  // The explicit column list deliberately keeps all writes out of unrelated tables.
  if(newMembers.length)statements.push(stmt(db,`INSERT INTO growth_members(member_id,legacy_canonical,display_name,source,created_at) SELECT json_extract(value,'$.member_id'),NULL,json_extract(value,'$.display_name'),'lastasylum-game-id',? FROM json_each(?)`,new Date(acceptedAt).toISOString(),json(newMembers)));
  if(newMappings.length)statements.push(stmt(db,`INSERT INTO growth_external_ids(game_id,member_id,source_name,status,evidence,departed_at,created_at,updated_at) SELECT json_extract(value,'$.game_id'),json_extract(value,'$.member_id'),json_extract(value,'$.source_name'),json_extract(value,'$.status'),json_extract(value,'$.evidence'),NULL,?,? FROM json_each(?)`,acceptedAt,acceptedAt,json(newMappings)));
  statements.push(stmt(db,`INSERT INTO growth_hourly_observations SELECT json_extract(value,'$.snapshot_id'),json_extract(value,'$.game_id'),json_extract(value,'$.member_id'),json_extract(value,'$.source_as_of'),json_extract(value,'$.received_at'),json_extract(value,'$.accepted_at'),json_extract(value,'$.source_name'),json_extract(value,'$.power'),json_extract(value,'$.level'),json_extract(value,'$.rank'),json_extract(value,'$.activity'),json_extract(value,'$.kills'),json_extract(value,'$.joined_at'),json_extract(value,'$.status'),json_extract(value,'$.reason') FROM json_each(?)`,json(rows)));
  if(renames.length){
    statements.push(stmt(db,`INSERT OR IGNORE INTO growth_identity_decisions(decision_id,identity_revision,raw_value,decision_kind,member_id,display_name,source,status,created_at)
      SELECT ?||'_'||json_extract(value,'$.game_id'),?,json_extract(value,'$.display_name'),'alias',json_extract(value,'$.member_id'),json_extract(value,'$.source_name'),'lastasylum-game-id','confirmed',? FROM json_each(?) WHERE json_extract(value,'$.display_name') IS NOT NULL`,snapshotId,Number(revision.value)+1,new Date(acceptedAt).toISOString(),json(renames)));
    statements.push(stmt(db,`UPDATE growth_members SET display_name=(SELECT json_extract(value,'$.source_name') FROM json_each(?) WHERE json_extract(value,'$.member_id')=growth_members.member_id) WHERE member_id IN(SELECT json_extract(value,'$.member_id') FROM json_each(?))`,json(renames),json(renames)));
    statements.push(stmt(db,`UPDATE growth_external_ids SET source_name=(SELECT json_extract(value,'$.source_name') FROM json_each(?) WHERE json_extract(value,'$.game_id')=growth_external_ids.game_id),updated_at=? WHERE game_id IN(SELECT json_extract(value,'$.game_id') FROM json_each(?))`,json(renames),acceptedAt,json(renames)));
  }
  if(newMembers.length||renames.length)statements.push(stmt(db,"UPDATE growth_meta SET value=CAST(value AS INTEGER)+1,updated_at=? WHERE key='identity_revision'",new Date(acceptedAt).toISOString()));
  if(events.length)statements.push(stmt(db,`INSERT OR IGNORE INTO growth_auto_events SELECT json_extract(value,'$.event_id'),json_extract(value,'$.kind'),json_extract(value,'$.game_id'),json_extract(value,'$.member_id'),json_extract(value,'$.source_as_of'),json_extract(value,'$.created_at'),json_extract(value,'$.status'),json_extract(value,'$.before_json'),json_extract(value,'$.after_json'),json_extract(value,'$.reason'),NULL FROM json_each(?)`,json(events)));
  // A later complete roster resolves only absence candidates; it never confirms a departure.
  statements.push(stmt(db,`UPDATE growth_auto_events SET status='resolved' WHERE kind='departure_candidate' AND status='pending' AND game_id IN(SELECT json_extract(value,'$.id') FROM json_each(?))`,json(source.roster)));
  const reviewCount=rows.filter(r=>r.status!=='valid').length;
  statements.push(stmt(db,'UPDATE growth_auto_runs SET status=?,source_as_of=?,content_hash=?,snapshot_id=?,completed_at=?,validation_json=? WHERE run_id=?',reviewCount?'partial':'accepted',sourceTime,contentHash,snapshotId,acceptedAt,json({...timing,content:'changed',members:source.members,roster:source.roster.length,count_gap:source.roster.length-source.members,valid:rows.length-reviewCount,review:reviewCount}),runId));
  await db.batch(statements);
  await recordRosterChanges(db,rosterBefore,runId,acceptedAt);
  return {status:reviewCount?'partial':'accepted',run_id:runId,snapshot_id:snapshotId,members:rows.length,review:reviewCount};
}
// Evidence for every settled roster change: the 3 distinct hourly collections that confirmed it.
// Best effort: evidence never blocks or undoes a stored collection.
async function recordRosterChanges(db:D1Database,before:Awaited<ReturnType<typeof completeRoster>>,runId:string,at:number){
  try{
    const after=await completeRoster(db);if(!after)return;
    // A member the 3-collection rule has taken off the roster is a departure: close its open
    // absence candidates (history kept; departed_at untouched so a return still rejoins after 3 collections).
    await stmt(db,`UPDATE growth_auto_events SET status='resolved',reason=COALESCE(reason,'')||' / 수집 3회 연속 미관측 · 탈퇴 처리',after_json=json_set(COALESCE(after_json,'{}'),'$.decision','roster_leave') WHERE kind='departure_candidate' AND status='pending' AND game_id NOT IN(SELECT value FROM json_each(?))`,json(after.gameIds)).run();
    if(!before)return;
    const was=new Set(before.gameIds),now=new Set(after.gameIds),snap=new Set(after.snapshotAdded);
    const events=[...[...now].filter(id=>!was.has(id)).map(id=>['roster_join',id]),...[...was].filter(id=>!now.has(id)).map(id=>['roster_leave',id])].map(([kind,id])=>{
      const r=after.latest.get(id)||before.latest.get(id);
      return {event_id:runId+'_'+kind+'_'+id,kind,game_id:id,member_id:r?.member_id??null,source_as_of:after.source_as_of,created_at:at,status:'recorded',after_json:json({name:r?.display_name||r?.source_name||null,basis:r?.member_id&&snap.has(r.member_id)?'sunday_snapshot':'hourly_collections',collections:r?.member_id&&snap.has(r.member_id)?[]:after.settledEvidence(id)})};
    });
    if(events.length)await stmt(db,`INSERT OR IGNORE INTO growth_auto_events SELECT json_extract(value,'$.event_id'),json_extract(value,'$.kind'),json_extract(value,'$.game_id'),json_extract(value,'$.member_id'),json_extract(value,'$.source_as_of'),json_extract(value,'$.created_at'),json_extract(value,'$.status'),NULL,json_extract(value,'$.after_json'),NULL,NULL FROM json_each(?)`,json(events)).run();
  }catch(e){console.error('Roster change evidence pending:',(e as Error).message);}
}

export async function collect(env:AutoEnv,triggerKind='cron',now=Date.now(),fetcher:typeof fetch=fetch){
  if(env.GROWTH_AUTO_MODE!=='production')return {status:'fixture_only'};
  if(!env.DB)throw Error('DB_UNAVAILABLE');const db=env.DB;
  const hour=new Date(now).toISOString().slice(0,13),runId='collect_'+crypto.randomUUID();
  // A persisted compare-and-set prevents concurrent requests and redeploy retries.
  // 59 minutes tolerates Cron clock jitter; the UTC-hour key still limits one call/hour.
  const reservation=await stmt(db,`UPDATE growth_auto_control SET last_call_at=?,last_hour=?,last_run_id=?,updated_at=? WHERE id=1 AND enabled=1 AND (last_hour IS NULL OR last_hour<>?) AND (last_call_at IS NULL OR last_call_at<=?) RETURNING id`,now,hour,runId,now,hour,now-59*60_000).first();
  if(!reservation)return {status:'throttled_or_paused'};
  await stmt(db,"INSERT INTO growth_auto_runs(run_id,trigger_kind,called_at,status) VALUES(?,?,?,'calling')",runId,triggerKind,now).run();
  try{
    const agent='3ON-Guild/1.0 (295/50373046; authorized hourly collection)';let trackerSnap:any=null,trackerStatus=0,trackerError='';
    if(env.TRACKER_API_KEY){
      try{
        const r=await fetcher(TRACKER_URL,{headers:{Accept:'application/json','User-Agent':agent,Authorization:'Bearer '+env.TRACKER_API_KEY},redirect:'manual',signal:AbortSignal.timeout(25_000)});
        if(!r.ok)throw Error('TRACKER_HTTP_'+r.status);
        const text=await r.text();if(new TextEncoder().encode(text).length>1_000_000)throw Error('TRACKER_RESPONSE_TOO_LARGE');
        const converted=fromTracker(JSON.parse(text));validateSnapshot(structuredClone(converted),now);trackerSnap=converted;trackerStatus=r.status;
      }catch(e){trackerError=(e as Error).message.slice(0,120);}
    }
    // 2026-11-14 사용자 결정: 트래커 길드 목록이 한 명(전각 빈칸 이름)을 빠뜨린 일이 있어, 키가 있어도 .gg를 함께 받아
    // 트래커에 없는 길드원은 .gg 정보로 채웁니다. 한쪽이 실패하면 다른 쪽만 씁니다(한 시간에 두 곳을 각각 한 번씩).
    let ggText='',ggStatus=0,ggError='';
    try{
      const r=await fetcher(ALLIANCE_URL,{headers:{Accept:'application/json','User-Agent':agent},redirect:'manual',signal:AbortSignal.timeout(25_000)});
      ggStatus=r.status;if(!r.ok)throw Error('HTTP_'+r.status);
      ggText=await r.text();if(new TextEncoder().encode(ggText).length>1_000_000)throw Error('RESPONSE_TOO_LARGE');
      if(trackerSnap)validateSnapshot(JSON.parse(ggText),now);
    }catch(e){ggError=(e as Error).message.slice(0,120);ggText='';}
    let raw:string,status:number,note:string|null=null;
    if(trackerSnap&&ggText){
      const gg=JSON.parse(ggText),ids=new Set(trackerSnap.roster.map((r:any)=>r.id));
      // 2027-01-01 사용자 승인: .gg 자료가 3일 넘게 오래됐으면 명단을 채우지 않습니다(이미 나간 사람이 되살아남).
      // 트래커는 멀쩡한 길드원도 빠뜨리므로 .gg를 못 받은 시간과 똑같이 다룹니다: 전투력만 저장하고 가입·탈퇴 판정에는 쓰지 않습니다.
      const ggStale=now-gg.asOf*1000>GG_MAX_AGE,extra=ggStale?[]:gg.roster.filter((r:any)=>!ids.has(String(r.id)));
      // 2026-11-15 사용자 결정: 트래커가 등급(R1~R5)을 빼고 보낸 길드원은 같은 시간 .gg의 등급으로 채웁니다
      // (등급이 비면 '검토 필요'가 되어 마차 VIP 명단에서 빠지기 때문).
      const ggRank=new Map(gg.roster.filter((r:any)=>Number.isInteger(r.rank)&&r.rank>=1&&r.rank<=5).map((r:any)=>[String(r.id),r.rank]));
      const rankFromGg:string[]=[];
      const roster=[...trackerSnap.roster.map((r:any)=>r.rank==null&&ggRank.has(r.id)?(rankFromGg.push(r.id),{...r,rank:ggRank.get(r.id)}):r),...extra];
      raw=JSON.stringify({...trackerSnap,members:roster.length,roster,source:extra.length?'lastasylumtracker+gg':'lastasylumtracker',filledFromGg:extra.map((r:any)=>String(r.id)),ggAsOf:gg.asOf,...(ggStale?{ggStale:true,rosterPartial:true}:{}),...(rankFromGg.length?{rankFromGg}:{})});status=trackerStatus;if(ggStale)note='gg stale: asOf '+new Date(gg.asOf*1000).toISOString().slice(0,10);
    // 2026-11-15 사용자 결정: .gg를 못 받은 시간의 트래커 명단은 빠진 사람이 있을 수 있어(전각 빈칸 이름 누락),
    // 전투력은 저장하되 가입·탈퇴 판정에는 쓰지 않습니다(rosterPartial).
    }else if(trackerSnap){raw=JSON.stringify({...trackerSnap,rosterPartial:true});status=trackerStatus;note='gg unavailable: '+ggError;}
    else if(ggText){raw=ggText;status=ggStatus;note=trackerError?'tracker fallback: '+trackerError:null;}
    else throw Error((ggError||'GG_FAILED')+(trackerError?' / tracker '+trackerError:''));
    const received=Date.now();await stmt(db,"UPDATE growth_auto_runs SET status='received',received_at=?,http_status=?,raw_json=?,raw_hash=?,error=? WHERE run_id=?",received,status,raw,await digest(raw),note,runId).run();
    return await ingestStored(db,runId);
  }catch(e){
    const error=(e as Error).message.slice(0,300);
    await stmt(db,"UPDATE growth_auto_runs SET status=CASE WHEN raw_json IS NULL THEN 'failed' ELSE 'db_error' END,error=?,completed_at=? WHERE run_id=?",error,Date.now(),runId).run();
    throw Error('COLLECTION_FAILED: '+error);
  }
}

export async function fixture(db:D1Database,raw:string,calledAt=Date.now()){
  const runId='fixture_'+crypto.randomUUID();
  await stmt(db,"INSERT INTO growth_auto_runs(run_id,trigger_kind,called_at,received_at,status,raw_json,raw_hash) VALUES(?,'fixture',?,?,'received',?,?)",runId,calledAt,calledAt,raw,await digest(raw)).run();
  return ingestStored(db,runId,calledAt);
}

export async function closeDay(db:D1Database,date:string,now=Date.now()){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(cutoffFor(date))||kstDate(cutoffFor(date)-DAY)!==date||cutoffFor(date)>now)throw Error('INVALID_CLOSE_DATE');
  const done=await first(db,'SELECT * FROM growth_daily_closes WHERE date=?',date);if(done)return {duplicate:true,...done};
  const control=await first(db,'SELECT * FROM growth_auto_control WHERE id=1');if(!control||date<control.start_date)throw Error('BEFORE_AUTOMATION_START');
  const cutoff=cutoffFor(date),latest=await first(db,"SELECT * FROM growth_batches WHERE state='published' ORDER BY observed_date DESC,published_revision DESC LIMIT 1");if(!latest)throw Error('PUBLICATION_UNAVAILABLE');
  if(latest.observed_date>=date){await stmt(db,"INSERT OR IGNORE INTO growth_daily_closes VALUES(?,?,?,'manual_preserved',0,0,?,?)",date,cutoff,latest.batch_id,now,json({reason:'기존 확정자료 유지'})).run();return {status:'manual_preserved'};}
  const roster=await completeRoster(db,cutoff);if(!roster)throw Error('NO_COMPLETE_PREMIDNIGHT_ROSTER');
  const rosterIds=new Set(roster.members.map(m=>m.member_id));
  const selected=await all(db,`SELECT o.*,e.member_id mapped_member_id FROM growth_external_ids e JOIN growth_hourly_observations o ON o.game_id=e.game_id AND o.snapshot_id=(
    SELECT n.snapshot_id FROM growth_hourly_observations n WHERE n.game_id=e.game_id AND n.status='valid' AND n.source_as_of<? AND n.received_at<? AND n.accepted_at<? AND (n.joined_at IS NULL OR n.joined_at<?) ORDER BY n.source_as_of DESC,n.accepted_at DESC LIMIT 1)
    WHERE e.status='confirmed' AND (e.departed_at IS NULL OR e.departed_at>=?) AND e.game_id IN(SELECT game_id FROM growth_hourly_observations WHERE snapshot_id=?) AND e.game_id IN(SELECT json_extract(value,'$.game_id') FROM json_each(?))`,cutoff,cutoff,cutoff,cutoff,cutoff,roster.snapshot_id,json(roster.members));
  if(!selected.length)throw Error('NO_ELIGIBLE_PREMIDNIGHT_DATA');
  const previous=await all(db,'SELECT * FROM growth_membership_snapshots WHERE batch_id=? ORDER BY row_order',latest.batch_id);
  const ids=new Set(selected.map(r=>r.mapped_member_id));if(ids.size!==selected.length)throw Error('IDENTITY_COLLISION');
  const revisions=Object.fromEntries((await all(db,"SELECT key,value FROM growth_meta WHERE key IN ('growth_revision','identity_revision')")).map(r=>[r.key,Number(r.value)]));
  const growthNext=revisions.growth_revision+1,batchId='auto_close_'+date,guard='close_'+date,iso=new Date(now).toISOString();
  const rows=selected.map((r,index)=>({...r,member_id:r.mapped_member_id,row_index:index,row_id:batchId+'_'+r.game_id,stale:cutoff-r.source_as_of>2*HOUR?1:0}));
  const priorPower=await all(db,`WITH RECURSIVE lineage(batch_id) AS(SELECT ? UNION ALL SELECT b.supersedes_batch_id FROM growth_batches b JOIN lineage l ON l.batch_id=b.batch_id WHERE b.supersedes_batch_id IS NOT NULL) SELECT o.* FROM growth_observations o JOIN lineage USING(batch_id) WHERE o.status='active' ORDER BY observed_date,original_order`,latest.batch_id);
  const membershipInfo=await all(db,'SELECT e.member_id,e.departed_at,m.display_name FROM growth_external_ids e JOIN growth_members m USING(member_id)');
  const memberInfo=new Map(membershipInfo.map(m=>[m.member_id,m]));
  const departed=previous.filter(p=>['current','observed','unobserved','new'].includes(p.membership_state)&&(!rosterIds.has(p.member_id)||(memberInfo.get(p.member_id)?.departed_at&&memberInfo.get(p.member_id).departed_at<cutoff))).map(p=>({member_id:p.member_id,display_name:memberInfo.get(p.member_id)?.display_name||p.member_id,before:p.membership_state,after:'missing'}));
  const returned=previous.filter(p=>['missing','archived'].includes(p.membership_state)&&ids.has(p.member_id)).map(p=>({member_id:p.member_id,display_name:memberInfo.get(p.member_id)?.display_name||p.member_id,before:p.membership_state,after:'observed'}));
  const previousDate=kstDate(cutoff-2*DAY);
  const powers=new Map<string,number>();for(const p of priorPower)if(p.observed_date===previousDate)powers.set(p.member_id,p.power);
  const daily=rows.map(r=>({...r,previous_power:powers.get(r.member_id)??null,delta:powers.has(r.member_id)?r.power-powers.get(r.member_id)!:null}));
  const stale=rows.filter(r=>r.stale).length;
  const details={timezone:'Asia/Seoul',cutoff_at:cutoff,previous_date:previousDate,selection:'source_as_of,received_at,accepted_at strictly before cutoff',source:'lastasylum-alliance-asOf',individual_timestamp:false,stale_count:stale,unobserved:roster.members.filter(m=>!ids.has(m.member_id)).length,roster_snapshot_id:roster.snapshot_id,roster_source_as_of:roster.source_as_of,roster_source_count:roster.member_count};
  const hash=await digest(json({date,rows:daily.map(r=>[r.member_id,r.snapshot_id,r.power])}));
  const statements=[
    stmt(db,`INSERT INTO growth_tx_guards VALUES(?,CASE WHEN NOT EXISTS(SELECT 1 FROM growth_daily_closes WHERE date=?) AND (SELECT value FROM growth_meta WHERE key='growth_revision')=? AND (SELECT value FROM growth_meta WHERE key='identity_revision')=? AND EXISTS(SELECT 1 FROM growth_batches WHERE batch_id=? AND state='published') THEN 1 ELSE NULL END,?)`,guard,date,String(revisions.growth_revision),String(revisions.identity_revision),latest.batch_id,iso),
    stmt(db,`INSERT INTO growth_batches(batch_id,package_hash,semantic_hash,operation_id,observed_date,slot,expected_count,source_hashes_json,state,identity_revision,base_growth_revision,draft_revision,validation_json,supersedes_batch_id,created_at,updated_at,published_revision) VALUES(?,?,?,?,?,'auto_close',?,?,'published',?,?,1,?,?,?,?,?)`,batchId,hash,hash,guard,date,rows.length,json([...new Set(rows.map(r=>r.snapshot_id.slice(5)))]),revisions.identity_revision,revisions.growth_revision,json(details),latest.batch_id,iso,iso,growthNext),
    stmt(db,`INSERT INTO growth_batch_rows(row_id,batch_id,row_index,raw_name,resolution_status,resolved_member_id,power,level,rank,source_position_json,membership_state) SELECT json_extract(value,'$.row_id'),?,json_extract(value,'$.row_index'),json_extract(value,'$.source_name'),'resolved',json_extract(value,'$.member_id'),json_extract(value,'$.power'),json_extract(value,'$.level'),json_extract(value,'$.rank'),value,'observed' FROM json_each(?)`,batchId,json(daily)),
    stmt(db,`INSERT INTO growth_observations(observation_id,member_id,batch_id,observed_date,slot,power,level,rank,label,source_type,original_order,status,created_at) SELECT 'obs_'||json_extract(value,'$.row_id'),json_extract(value,'$.member_id'),?,?,'auto_close',json_extract(value,'$.power'),json_extract(value,'$.level'),json_extract(value,'$.rank'),?,'automatic',?+json_extract(value,'$.row_index'),'active',? FROM json_each(?)`,batchId,date,Number(date.slice(5,7))+'/'+Number(date.slice(8)),growthNext*1000,iso,json(daily)),
    stmt(db,`INSERT INTO growth_membership_snapshots SELECT ?,member_id,CASE WHEN EXISTS(SELECT 1 FROM growth_external_ids e WHERE e.member_id=growth_membership_snapshots.member_id AND e.departed_at<?) OR member_id NOT IN(SELECT json_extract(value,'$.member_id') FROM json_each(?)) THEN 'missing' WHEN membership_state IN ('current','observed','unobserved','new') THEN 'unobserved' ELSE membership_state END,row_order+500 FROM growth_membership_snapshots WHERE batch_id=? AND member_id NOT IN(SELECT json_extract(value,'$.member_id') FROM json_each(?))`,batchId,cutoff,json(roster.members),latest.batch_id,json(daily)),
    stmt(db,`INSERT INTO growth_membership_snapshots SELECT ?,json_extract(value,'$.member_id'),'unobserved',500+CAST(key AS INTEGER) FROM json_each(?) WHERE json_extract(value,'$.member_id') NOT IN(SELECT member_id FROM growth_membership_snapshots WHERE batch_id=?) AND json_extract(value,'$.member_id') NOT IN(SELECT json_extract(value,'$.member_id') FROM json_each(?))`,batchId,json(roster.members),batchId,json(daily)),
    stmt(db,`INSERT INTO growth_membership_snapshots SELECT ?,json_extract(value,'$.member_id'),'observed',json_extract(value,'$.row_index') FROM json_each(?)`,batchId,json(daily)),
    stmt(db,"UPDATE growth_batches SET state='superseded',updated_at=? WHERE batch_id=?",iso,latest.batch_id),
    stmt(db,"UPDATE growth_publications SET status='inactive' WHERE batch_id=? AND status='active'",latest.batch_id),
    stmt(db,`INSERT INTO growth_publications VALUES(?,?,?,?, 'active','publish',(SELECT publication_id FROM growth_publications WHERE batch_id=? ORDER BY growth_revision DESC LIMIT 1),'cloudflare-cron',?)`,'pub_'+guard,growthNext,batchId,revisions.identity_revision,latest.batch_id,iso),
    stmt(db,"UPDATE growth_meta SET value=?,updated_at=? WHERE key='growth_revision'",String(growthNext),iso),
    stmt(db,`INSERT INTO growth_daily_sources SELECT ?,json_extract(value,'$.member_id'),json_extract(value,'$.game_id'),json_extract(value,'$.snapshot_id'),json_extract(value,'$.source_as_of'),json_extract(value,'$.received_at'),json_extract(value,'$.accepted_at'),json_extract(value,'$.power'),json_extract(value,'$.previous_power'),json_extract(value,'$.delta'),json_extract(value,'$.stale') FROM json_each(?)`,date,json(daily)),
    stmt(db,'INSERT INTO growth_daily_closes VALUES(?,?,?,?,?,?,?,?)',date,cutoff,batchId,stale||details.unobserved?'delayed':'closed',rows.length,stale,now,json(details)),
    stmt(db,'INSERT INTO growth_mutations VALUES(?,?,?,?)',guard,'automatic_close',json({date,batch_id:batchId,growth_revision:growthNext,...details}),iso),
  ];
  statements.push(stmt(db,`INSERT INTO growth_batch_sources(batch_id,source_hash) SELECT DISTINCT ?,substr(json_extract(value,'$.snapshot_id'),6) FROM json_each(?)`,batchId,json(daily)));
  if(departed.length||returned.length)statements.push(stmt(db,'INSERT INTO growth_mutations VALUES(?,?,?,?)',guard+'_membership','membership_correction',json({batch_id:batchId,observed_date:date,departed,returned,source:'complete-roster-game-id-membership'}),iso));
  await db.batch(statements);return {status:stale||details.unobserved?'delayed':'closed',date,batch_id:batchId,members:rows.length,stale};
}

export function recoveryThrough(time:number){
 const d=new Date(time);
 // The 00:00 KST hourly tick must wait for the promised 00:10 close.
 return kstDate(time-DAY-(d.getUTCHours()===15&&d.getUTCMinutes()<10?DAY:0));
}

async function scheduledWork(controller:{cron:string;scheduledTime:number},env:AutoEnv){
  if(env.GROWTH_AUTO_MODE!=='production'||!env.DB)return;
  const db=env.DB;
  // Closing has no reference to collect/fetch. Failed days remain retryable.
  if(scheduledAction(controller.cron,controller.scheduledTime)==='close'){
    return closeDay(db,kstDate(controller.scheduledTime-DAY),Date.now());
  }
  if(scheduledAction(controller.cron,controller.scheduledTime)!=='collect')return;
  const pending=await all(db,"SELECT run_id FROM growth_auto_runs WHERE status IN ('received','db_error') ORDER BY called_at LIMIT 2");
  for(const r of pending)await ingestStored(db,r.run_id);
  // An hourly recovery closes a failed previous day without any extra API call.
  const yesterday=recoveryThrough(controller.scheduledTime),control=await first(db,'SELECT start_date FROM growth_auto_control WHERE id=1');
  const closed=await first(db,'SELECT MAX(date) date FROM growth_daily_closes');
  let day=closed?.date?kstDate(cutoffFor(closed.date)):control?.start_date;
  for(let i=0;day&&day<=yesterday&&i<7;i++){
    try{await closeDay(db,day)}catch(e){console.error('Daily close pending:',day,(e as Error).message);break;}
    day=kstDate(cutoffFor(day));
  }
  return collect(env,'cron');
}

export async function scheduledAutomation(controller:{cron:string;scheduledTime:number},env:AutoEnv){
  if(env.GROWTH_AUTO_MODE!=='production'||!env.DB)return;
  if(scheduledAction(controller.cron,controller.scheduledTime)==='idle')return {status:'idle'};
  const id=controller.cron+'_'+controller.scheduledTime,db=env.DB;
  await stmt(db,"INSERT OR IGNORE INTO growth_auto_executions(execution_id,cron,scheduled_at,started_at,status) VALUES(?,?,?,?,'running')",id,controller.cron,controller.scheduledTime,Date.now()).run();
  try{const result=await scheduledWork(controller,env);await stmt(db,"UPDATE growth_auto_executions SET completed_at=?,status='success',result_json=?,error=NULL WHERE execution_id=?",Date.now(),json(result??null),id).run();return result;}
  catch(e){await stmt(db,"UPDATE growth_auto_executions SET completed_at=?,status='failed',error=? WHERE execution_id=?",Date.now(),(e as Error).message.slice(0,300),id).run();throw e;}
}

// Public status is reused until collection, events, identities or closes change (D1 read budget).
export async function automaticStatus(db:D1Database,admin=false){
  if(admin)return automaticStatusFresh(db,true);
  const base=await reuseUnlessChanged(db,'automatic-status',()=>automaticStatusFresh(db,false));
  return {...base,delayed:!base.last_good||Date.now()-(base.last_good as {source_as_of:number}).source_as_of>2*HOUR};
}
async function automaticStatusFresh(db:D1Database,admin=false){
  const [control,lastRun,lastGood,close,pending]=await Promise.all([
    first(db,'SELECT enabled,start_date,last_call_at FROM growth_auto_control WHERE id=1'),
    first(db,'SELECT run_id,trigger_kind,called_at,received_at,source_as_of,status,error,http_status,validation_json FROM growth_auto_runs ORDER BY called_at DESC LIMIT 1'),
    first(db,"SELECT s.*,json_extract(r.validation_json,'$.source_time_basis') source_time_basis,json_extract(r.validation_json,'$.source_as_of_raw') source_as_of_raw FROM growth_auto_snapshots s LEFT JOIN growth_auto_runs r ON r.run_id=s.run_id ORDER BY s.source_as_of DESC LIMIT 1"),
    first(db,'SELECT * FROM growth_daily_closes ORDER BY date DESC LIMIT 1'),
    first(db,"SELECT COUNT(*) n FROM growth_auto_events WHERE status='pending'"),
  ]);
  const roster=await completeRoster(db);
  const members=await all(db,`SELECT e.game_id,e.member_id,m.display_name,e.source_name,e.status identity_status,e.departed_at,o.*,p.power closed_power,p.date closed_date,
    CASE WHEN p.power IS NULL THEN NULL ELSE o.power-p.power END delta
    FROM growth_external_ids e LEFT JOIN growth_members m USING(member_id)
    LEFT JOIN growth_hourly_observations o ON o.game_id=e.game_id AND o.snapshot_id=(SELECT snapshot_id FROM growth_hourly_observations x WHERE x.game_id=e.game_id AND x.status='valid' ORDER BY x.source_as_of DESC LIMIT 1)
    LEFT JOIN growth_daily_sources p ON p.member_id=e.member_id AND p.date=(SELECT MAX(date) FROM growth_daily_sources x WHERE x.member_id=e.member_id)
    WHERE e.departed_at IS NULL${roster?" AND e.game_id IN(SELECT value FROM json_each(?))":''} ORDER BY o.power DESC`,...(roster?[json(roster.gameIds)]:[]));
  // The first day uses the existing approved daily observation as its baseline.
  const baseline=await approvedLatest(db);
  const powers=new Map<string,any>();for(const r of baseline)powers.set(r.member_id,r);
  for(const m of members)if(powers.has(m.member_id)){
    const p=powers.get(m.member_id);
    if(m.closed_power==null){m.closed_power=p.power;m.closed_date=p.observed_date;m.delta=m.power==null?null:m.power-p.power;}
    if(m.power==null){m.power=p.power;m.level=p.level;m.rank=p.rank;m.delta=0;m.last_valid_kind='previous_confirmed_record';m.observed_date=p.observed_date;}
  }
  const counts=await first(db,"SELECT COUNT(*) calls FROM growth_auto_runs WHERE trigger_kind<>'fixture' AND status<>'not_dispatched'");
  const changes=await all(db,`SELECT e.kind,e.game_id,e.member_id,e.source_as_of,e.before_json,e.after_json,e.status,m.display_name FROM growth_auto_events e LEFT JOIN growth_members m USING(member_id) WHERE e.kind IN ('nickname','rank','new','departure_candidate','roster_join','roster_leave') AND e.status<>'void' ORDER BY e.created_at DESC LIMIT 30`);
  // One latest confirmed rename per active game ID, independent of the recent-event limit.
  // Full event history stays intact for auditing and identity recovery.
  const nicknameChanges=await all(db,`WITH latest AS (
    SELECT e.*,ROW_NUMBER() OVER(PARTITION BY game_id ORDER BY source_as_of DESC,created_at DESC,event_id DESC) position
    FROM growth_auto_events e WHERE kind='nickname' AND status='recorded'
  ) SELECT e.game_id,x.member_id,COALESCE(m.display_name,x.source_name) current_name,
    json_extract(e.before_json,'$.name') previous_name,e.source_as_of
    FROM latest e JOIN growth_external_ids x USING(game_id) LEFT JOIN growth_members m ON m.member_id=x.member_id
    WHERE e.position=1 AND x.status='confirmed' AND x.departed_at IS NULL
    ORDER BY e.source_as_of DESC,e.game_id`);
  const lastExecution=await first(db,'SELECT cron,scheduled_at,started_at,completed_at,status,result_json,error FROM growth_auto_executions ORDER BY scheduled_at DESC LIMIT 1');
  const base={schema:'3on-growth-automation-v1',timezone:'Asia/Seoul',collector_cron:COLLECT_CRON,close_cron:CLOSE_CRON,registered_cron:COMBINED_CRON,ai_calls:0,control,last_run:lastRun,last_good:lastGood,last_close:close,last_execution:lastExecution,pending_count:pending?.n||0,external_calls:counts?.calls||0,delayed:!lastGood||Date.now()-lastGood.source_as_of>2*HOUR,members,roster_pending:roster?.pending||[],changes,nickname_changes:nicknameChanges};
  if(!admin)return base;
  return {...base,all_members:await all(db,'SELECT member_id,display_name,legacy_canonical FROM growth_members ORDER BY display_name'),runs:await all(db,'SELECT run_id,trigger_kind,called_at,source_as_of,status,error,validation_json,raw_hash FROM growth_auto_runs ORDER BY called_at DESC LIMIT 48'),events:await all(db,'SELECT * FROM growth_auto_events ORDER BY created_at DESC LIMIT 150'),mappings:await all(db,'SELECT e.*,m.display_name FROM growth_external_ids e LEFT JOIN growth_members m USING(member_id)'),closes:await all(db,'SELECT * FROM growth_daily_closes ORDER BY date DESC LIMIT 31')};
}
