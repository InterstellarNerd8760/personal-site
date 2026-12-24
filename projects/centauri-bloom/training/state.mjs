/* Public, read-only monitor state. No provider, repository or secret access. */
const isInt=x=>Number.isSafeInteger(x)&&x>=0;
const isNum=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
const date=x=>typeof x==="string"?Date.parse(x):NaN;
const string=x=>typeof x==="string"&&x.length>0&&x.length<180;
const valid=e=>e&&e.schema_version===1&&e.model_id==="bloom-text-0.4"&&string(e.lineage_id)&&string(e.session_id)&&isInt(e.sequence)&&isInt(e.step)&&isInt(e.tokens_seen)&&isInt(e.session_start_step)&&isInt(e.session_start_tokens)&&e.step>=e.session_start_step&&e.tokens_seen>=e.session_start_tokens&&isInt(e.target_tokens)&&e.target_tokens>0&&isInt(e.session_target_step)&&isNum(e.session_elapsed_sec)&&Number.isFinite(date(e.reported_at))&&["running","completed","failed"].includes(e.status);
export const freshState=()=>({latest:null,heartbeat:null,validation:null,durable:null,local:null,sessions:new Set(),series:[],lineageSeries:[],history:[],mode:"observed_snapshot"});
export function accept(state,e){
  if(!valid(e))return false;
  const p=state.latest, newSession=!!p&&e.session_id!==p.session_id;
  if(p&&e.lineage_id!==p.lineage_id)return false;
  if(newSession){
    // An old session can't become current again. Restart only from proven lineage.
    if(state.sessions.has(e.session_id)||date(e.reported_at)<date(p.reported_at)||!state.durable||e.session_start_step!==state.durable.step||e.session_start_tokens!==state.durable.tokens)return false;
    state.series=[]; state.local=null; state.heartbeat=null;
    if(p.step>e.session_start_step){for(const row of state.history)if(row.session===p.session_id&&row.step>e.session_start_step)row.abandoned=true;state.lineageSeries=state.lineageSeries.filter(row=>row.step<=e.session_start_step)}
    // Any validation from an abandoned path beyond the resume checkpoint must not survive.
    if(state.validation?.step>e.session_start_step)state.validation=null;
  }else if(p&&(e.sequence<=p.sequence||date(e.reported_at)<date(p.reported_at)||e.step<p.step||e.tokens_seen<p.tokens_seen||e.session_elapsed_sec<p.session_elapsed_sec))return false;
  state.sessions.add(e.session_id);state.latest=e;
  const hbAt=e.last_heartbeat_at, hbStep=e.last_heartbeat_step;
  if(Number.isFinite(date(hbAt))&&isInt(hbStep)&&hbStep<=e.step&&(!state.heartbeat||hbStep>state.heartbeat.step||hbStep===state.heartbeat.step&&date(hbAt)>date(state.heartbeat.at)&&e.event_type==="heartbeat")){
    state.heartbeat={at:hbAt,step:hbStep};
  }
  if(isNum(e.validation_bpb)&&isInt(e.validation_step)&&e.validation_step<=e.step&&Number.isFinite(date(e.validation_reported_at))&&(!state.validation||e.validation_step>state.validation.step||e.validation_step===state.validation.step&&date(e.validation_reported_at)>date(state.validation.at)&&e.event_type==="validation")){
    state.validation={step:e.validation_step,at:e.validation_reported_at,bpb:e.validation_bpb,loss:isNum(e.validation_loss)?e.validation_loss:null};
  }
  if(isInt(e.durable_checkpoint_step)&&e.durable_checkpoint_step<=e.step&&Number.isFinite(date(e.durable_checkpoint_reported_at))&&(!state.durable||e.durable_checkpoint_step>state.durable.step)){
    // Exposures per step must be established by a current run's measured counters.
    const durableTokens=isInt(e.durable_checkpoint_tokens)?e.durable_checkpoint_tokens:e.durable_checkpoint_step===e.step?e.tokens_seen:e.durable_checkpoint_step===e.session_start_step?e.session_start_tokens:state.lineageSeries.find(r=>r.step===e.durable_checkpoint_step)?.tokens;
    if(isInt(durableTokens))state.durable={step:e.durable_checkpoint_step,tokens:durableTokens,at:e.durable_checkpoint_reported_at};
  }
  if(e.checkpoint_status==="local"&&isInt(e.checkpoint_step)&&e.checkpoint_step<=e.step&&(!state.local||e.checkpoint_step>state.local.step))state.local={step:e.checkpoint_step,session:e.session_id};
  const row={session:e.session_id,step:e.step,tokens:e.tokens_seen,loss:isNum(e.loss)?e.loss:null,val:state.validation?.step===e.step?state.validation.bpb:null};
  const last=state.series.at(-1);
  if(!last||last.step!==row.step||last.val!==row.val||last.loss!==row.loss){
    state.series.push(row);state.history.push(row);state.lineageSeries.push(row);
  }
  return true;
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

// Only accepted session IDs count; the rehearsal is not a numbered training session.
export function sessionLabel(state,id=state.latest?.session_id){
  if(!state.sessions.has(id))return "Session not yet observed";
  if(id==="text04-rehearsal")return "Rehearsal";
  const number=[...state.sessions].filter(s=>s!=="text04-rehearsal").indexOf(id)+1;
  return "Session "+number;
}
