/* Public, read-only monitor state. No provider, repository or secret access. */
const isInt=x=>Number.isSafeInteger(x)&&x>=0;
const isNum=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
const date=x=>typeof x==="string"?Date.parse(x):NaN;
const string=x=>typeof x==="string"&&x.length>0&&x.length<180;
const valid=e=>e&&e.schema_version===1&&string(e.model_id)&&string(e.lineage_id)&&string(e.session_id)&&isInt(e.sequence)&&isInt(e.step)&&isInt(e.tokens_seen)&&isInt(e.session_start_step)&&isInt(e.session_start_tokens)&&e.step>=e.session_start_step&&e.tokens_seen>=e.session_start_tokens&&isInt(e.target_tokens)&&e.target_tokens>0&&isInt(e.session_target_step)&&isNum(e.session_elapsed_sec)&&Number.isFinite(date(e.reported_at))&&["running","completed","failed"].includes(e.status);
const byRecent=(a,b)=>date(b.latest.reported_at)-date(a.latest.reported_at)||b.order-a.order;
const newRun=(e,order)=>({session:e.session_id,lineage:e.lineage_id,model:e.model_id,latest:e,heartbeat:null,validation:null,local:null,series:[],order});
export const freshState=()=>({
  mode:"observed_snapshot",
  runs:new Map(),lineages:new Map(),sessions:new Set(),
  activeId:null,selectedId:null,order:0,
  latest:null,heartbeat:null,validation:null,durable:null,local:null,
  series:[],lineageSeries:[],history:[]
});
export function accept(state,e){
  if(!valid(e))return false;
  const t=date(e.reported_at);
  let line=state.lineages.get(e.lineage_id);
  let run=state.runs.get(e.session_id);
  if(line&&line.model!==e.model_id)return false;
  if(run){
    // A session belongs to one model and lineage for its whole life.
    if(run.lineage!==e.lineage_id||run.model!==e.model_id)return false;
    const p=run.latest;
    if(p.status!=="running")return false;
    if(e.sequence<=p.sequence||t<date(p.reported_at)||e.step<p.step||e.tokens_seen<p.tokens_seen||e.session_elapsed_sec<p.session_elapsed_sec)return false;
    if(e.session_start_step!==p.session_start_step||e.session_start_tokens!==p.session_start_tokens)return false;
  }else{
    if(state.sessions.has(e.session_id))return false;
    if(line){
      // A new session in an existing lineage must resume from a verified durable checkpoint.
      // Several sessions may start from the same durable checkpoint; each is tracked as its own branch.
      const d=line.durable;
      if(!d||e.session_start_step!==d.step||e.session_start_tokens!==d.tokens)return false;
      if(t<line.latestAt)return false;
    }else{
      line={id:e.lineage_id,model:e.model_id,sessions:[],durable:null,latestAt:t};
      state.lineages.set(line.id,line);
    }
    run=newRun(e,++state.order);
    state.runs.set(run.session,run);
    line.sessions.push(run.session);
  }
  state.sessions.add(e.session_id);
  if(t>(line.latestAt??-Infinity))line.latestAt=t;
  const hbAt=e.last_heartbeat_at, hbStep=e.last_heartbeat_step;
  if(Number.isFinite(date(hbAt))&&isInt(hbStep)&&hbStep<=e.step&&(!run.heartbeat||hbStep>run.heartbeat.step||hbStep===run.heartbeat.step&&date(hbAt)>date(run.heartbeat.at)&&e.event_type==="heartbeat")){
    run.heartbeat={at:hbAt,step:hbStep};
  }
  if(isNum(e.validation_bpb)&&isInt(e.validation_step)&&e.validation_step<=e.step&&Number.isFinite(date(e.validation_reported_at))&&(!run.validation||e.validation_step>run.validation.step||e.validation_step===run.validation.step&&date(e.validation_reported_at)>date(run.validation.at)&&e.event_type==="validation")){
    run.validation={step:e.validation_step,at:e.validation_reported_at,bpb:e.validation_bpb,loss:isNum(e.validation_loss)?e.validation_loss:null};
  }
  if(isInt(e.durable_checkpoint_step)&&e.durable_checkpoint_step<=e.step&&Number.isFinite(date(e.durable_checkpoint_reported_at))&&(!line.durable||e.durable_checkpoint_step>line.durable.step)){
    // Exposures per step must be established by a current run's measured counters.
    let tokens=isInt(e.durable_checkpoint_tokens)?e.durable_checkpoint_tokens:null;
    if(tokens===null&&e.durable_checkpoint_step===e.step)tokens=e.tokens_seen;
    if(tokens===null&&e.durable_checkpoint_step===e.session_start_step)tokens=e.session_start_tokens;
    if(tokens===null)for(const sid of line.sessions){const row=state.runs.get(sid)?.series.find(r=>r.step===e.durable_checkpoint_step);if(isInt(row?.tokens)){tokens=row.tokens;break}}
    if(isInt(tokens))line.durable={step:e.durable_checkpoint_step,tokens,at:e.durable_checkpoint_reported_at};
  }
  if(e.checkpoint_status==="local"&&isInt(e.checkpoint_step)&&e.checkpoint_step<=e.step&&(!run.local||e.checkpoint_step>run.local.step))run.local={step:e.checkpoint_step,session:e.session_id};
  run.latest=e;
  const row={session:e.session_id,step:e.step,tokens:e.tokens_seen,loss:isNum(e.loss)?e.loss:null,val:run.validation?.step===e.step?run.validation.bpb:null};
  const last=run.series.at(-1);
  if(!last||last.step!==row.step||last.val!==row.val||last.loss!==row.loss)run.series.push(row);
  refresh(state);
  return true;
}
function pickActive(state){
  if(state.selectedId&&state.runs.has(state.selectedId))return state.runs.get(state.selectedId);
  if(!state.lineages.size)return null;
  const lines=[...state.lineages.values()];
  const running=lines.filter(l=>l.sessions.some(s=>state.runs.get(s).latest.status==="running"));
  const pool=(running.length?running:lines).slice().sort((a,b)=>(b.latestAt??-Infinity)-(a.latestAt??-Infinity));
  const line=pool[0];
  // The newest session started in the active lineage is its current branch.
  return state.runs.get(line.sessions.at(-1));
}
function refresh(state){
  const a=pickActive(state);
  state.activeId=a?a.session:null;
  state.latest=a?.latest??null;
  state.heartbeat=a?.heartbeat??null;
  state.validation=a?.validation??null;
  state.local=a?.local??null;
  const line=a?state.lineages.get(a.lineage):null;
  state.durable=line?.durable??null;
  state.series=a?a.series.slice():[];
  const history=[],path=[],seenSteps=new Set();
  if(a){
    const start=a.latest.session_start_step;
    for(const sid of line.sessions){
      const r=state.runs.get(sid);
      for(const row of r.series)history.push({...row,abandoned:r.session!==a.session&&row.step>start});
      // Ancestor observations up to the resume checkpoint stay on the plotted lineage.
      if(r.session!==a.session)for(const row of r.series)if(row.step<=start&&!seenSteps.has(row.step)){seenSteps.add(row.step);path.push({...row})}
    }
    for(const row of a.series){const i=path.findIndex(x=>x.step===row.step);if(i>=0)path[i]={...row};else path.push({...row})}
    path.sort((x,y)=>x.step-y.step);
  }
  state.history=history;
  state.lineageSeries=path;
}
export function selectRun(state,id){
  if(id===null){state.selectedId=null;refresh(state);return true}
  if(!state.runs.has(id))return false;
  state.selectedId=id;refresh(state);return true;
}
export function runList(state){
  return [...state.runs.values()].sort((a,b)=>{
    const ar=a.latest.status==="running"?1:0,br=b.latest.status==="running"?1:0;
    return br-ar||byRecent(a,b);
  }).map(r=>({session:r.session,lineage:r.lineage,model:r.model,latest:r.latest,heartbeat:r.heartbeat,validation:r.validation,local:r.local,durable:state.lineages.get(r.lineage)?.durable??null,active:r.session===state.activeId}));
}
export function ingest(state,doc){
  if(doc?.schema_version!==1||!Array.isArray(doc.events)||doc.events.length>20000)return 0;
  let n=0;
  for(const e of doc.events)if(accept(state,e))n++;
  if(n)state.mode=doc.mode==="automated_telemetry"?"automated_telemetry":"observed_snapshot";
  return n;
}
export function freshness(state,now=Date.now()){
  if(!state.latest)return {label:"No verified observation",stale:true};
  if(state.latest.status!=="running")return {label:"Last observed "+state.latest.status,stale:false};
  if(!state.heartbeat)return {label:"No verified heartbeat",stale:true};
  // The observer publishes periodically; merely re-fetching a packet never refreshes it.
  const maxAge=state.mode==="automated_telemetry"?180000:900000;
  const age=Math.max(0,now-date(state.heartbeat.at));
  return {label:age>maxAge?"Stale · last observed running":"Last observed running",stale:age>maxAge};
}
// Only accepted session IDs count, numbered within their own lineage; the rehearsal is not a numbered training session.
export function sessionLabel(state,id=state.activeId){
  const run=state.runs.get(id);
  if(!run)return "Session not yet observed";
  if(id==="text04-rehearsal")return "Rehearsal";
  if(Number.isSafeInteger(run.latest.session_number)&&run.latest.session_number>=1)return "Session "+run.latest.session_number;
  const m=/-s(\d+)$/.exec(id);
  if(m)return "Session "+Number(m[1]);
  const line=state.lineages.get(run.lineage);
  const number=line.sessions.filter(s=>s!=="text04-rehearsal").indexOf(id)+1;
  return "Session "+number;
}
