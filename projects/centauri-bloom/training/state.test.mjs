import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {accept,ingest,freshState,freshness,sessionLabel,selectRun,runList} from "./state.mjs";
const doc=JSON.parse(readFileSync(new URL("./status.json",import.meta.url)));
const seeded=()=>{const s=freshState();assert.equal(ingest(s,doc),14);return s};
test("observed seed: training, validation, local and durable are independent",()=>{const s=seeded();assert.equal(s.latest.step,503);assert.equal(s.latest.tokens_seen,32964608);assert.equal(s.validation.step,400);assert.equal(s.validation.bpb,1.9356);assert.equal(s.local.step,400);assert.equal(s.durable.step,30);assert.equal(s.durable.tokens,1966080)});
test("replay and old packets cannot move counts or refresh staleness",()=>{const s=seeded(),at=s.heartbeat.at;assert.equal(ingest(s,doc),0);assert.equal(accept(s,{...s.latest,sequence:999,step:430}),false);assert.equal(s.heartbeat.at,at);assert.equal(s.latest.step,503);assert.equal(freshness(s,Date.parse(at)+901000).stale,true)});
test("timed checkpoint null validation does not erase measurement",()=>{const s=seeded();const next={...s.latest,sequence:14,event_type:"checkpoint_local",step:510,tokens_seen:33423360,reported_at:"2026-12-24T00:49:00Z",checkpoint_step:510,validation_step:null,validation_bpb:null};assert.equal(accept(s,next),true);assert.equal(s.validation.step,400);assert.equal(s.heartbeat.step,503);assert.equal(s.local.step,510);assert.equal(s.durable.step,30)});
test("resume only from durable checkpoint; abandoned observations are excluded from lineage",()=>{
  const s=seeded(),p=s.latest;
  assert.equal(accept(s,{...p,session_id:"bad",sequence:1,session_start_step:400,session_start_tokens:26214400}),false);
  assert.equal(accept(s,{...p,session_id:"resume-2",sequence:1,step:31,tokens_seen:2031616,session_start_step:30,session_start_tokens:1966080,session_elapsed_sec:5,reported_at:"2026-12-24T00:50:00Z",last_heartbeat_step:31,last_heartbeat_at:"2026-12-24T00:50:00Z",validation_step:null,validation_bpb:null,checkpoint_status:"none",checkpoint_step:null}),true);
  assert.equal(s.latest.step,31);assert.equal(s.series.length,1);assert.equal(s.history.filter(r=>r.abandoned).length,13);assert.equal(s.lineageSeries.length,2);
  // A stale replay of the old session is rejected.
  assert.equal(accept(s,{...p,sequence:13,reported_at:"2026-12-24T00:51:00Z"}),false);
  // A newer event from the old session is tracked as a parallel branch, not as the current lineage.
  const branch={...p,sequence:999,step:504,tokens_seen:33030144,session_elapsed_sec:p.session_elapsed_sec+1,reported_at:"2026-12-24T00:51:00Z"};
  assert.equal(accept(s,branch),true);
  assert.equal(s.latest.step,31);assert.equal(s.lineageSeries.length,2);assert.equal(s.history.filter(r=>r.abandoned).length,14);
});
test("invalid documents and schema rejected",()=>{const s=freshState();assert.equal(ingest(s,{schema_version:1,events:[{step:2}]}),0);assert.equal(s.latest,null)});

test("numbered session labels count accepted continuations, exclude rehearsal and stay stable on replay",()=>{
  const s=seeded(),p=s.latest;
  assert.equal(sessionLabel(s,"text04-rehearsal"),"Rehearsal");
  assert.equal(sessionLabel(s),"Session 1");
  assert.equal(sessionLabel(s,"text04-200m-continuation"),"Session not yet observed");
  assert.equal(accept(s,{...p,session_id:"text04-200m-continuation",sequence:1,session_start_step:400,session_start_tokens:26214400}),false);
  assert.equal(sessionLabel(s),"Session 1");
  const completed={...p,sequence:14,step:1526,tokens_seen:100007936,reported_at:"2026-12-24T02:00:00Z",status:"completed",durable_checkpoint_step:1526,durable_checkpoint_tokens:100007936,durable_checkpoint_reported_at:"2026-12-24T02:00:00Z"};
  assert.equal(accept(s,completed),true);
  const second={...completed,session_id:"text04-200m-continuation",sequence:1,step:3052,tokens_seen:200015872,session_start_step:1526,session_start_tokens:100007936,reported_at:"2026-12-24T04:00:00Z",durable_checkpoint_step:3052,durable_checkpoint_tokens:200015872,durable_checkpoint_reported_at:"2026-12-24T04:00:00Z",session_elapsed_sec:6200};
  assert.equal(accept(s,second),true);
  assert.equal(sessionLabel(s),"Session 2");
  assert.equal(sessionLabel(s,p.session_id),"Session 1");
  const third={...second,session_id:"text04-500m-continuation",sequence:1,step:3053,tokens_seen:200081408,session_start_step:3052,session_start_tokens:200015872,session_target_step:7630,session_elapsed_sec:4,reported_at:"2026-12-24T04:10:00Z",status:"running"};
  assert.equal(accept(s,third),true);
  assert.equal(sessionLabel(s),"Session 3");
  assert.equal(s.durable.step,3052);
  assert.equal(accept(s,{...second,sequence:999,reported_at:"2026-12-24T04:11:00Z"}),false);
  assert.equal(sessionLabel(s),"Session 3");
  assert.equal(sessionLabel(s,second.session_id),"Session 2");
});

test("independent model lineages are accepted side by side and the newest running lineage is selected",()=>{
  const s=seeded();
  const fresh={...s.latest,model_id:"bloom-text-0.3",lineage_id:"bloom03-s6-wikipedia-mac",session_id:"offstage-macstudio-s6-box-01",parameters:98425344,sequence:1,event_type:"run_started",status:"running",reported_at:"2026-12-26T06:38:17Z",last_heartbeat_at:"2026-12-26T06:38:17Z",last_heartbeat_step:100,step:100,tokens_seen:3276800,session_start_step:100,session_start_tokens:3276800,session_elapsed_sec:0.001,target_tokens:2000027648,session_target_step:61036,validation_step:null,validation_bpb:null,validation_reported_at:null,durable_checkpoint_step:null,durable_checkpoint_tokens:null,durable_checkpoint_reported_at:null,checkpoint_status:"none",checkpoint_step:400,loss:null,lr:null,grad_norm:null,skipped_steps:0,dataset_stage:"s6 Wikipedia-expanded 20M-token box mix",hardware:"Mac Studio M5 Max (MPS)"};
  assert.equal(accept(s,fresh),true);
  assert.equal(s.latest.session_id,"offstage-macstudio-s6-box-01");
  assert.equal(s.latest.model_id,"bloom-text-0.3");
  assert.equal(s.series.length,1);
  assert.equal(s.local,null);
  assert.equal(s.durable,null);
  const runs=runList(s);
  assert.equal(runs.length,3);
  assert.equal(runs.find(r=>r.active).session,"offstage-macstudio-s6-box-01");
  // The original 0.4 lineage is untouched.
  assert.equal(selectRun(s,"text04-100m-continuation"),true);
  assert.equal(s.latest.model_id,"bloom-text-0.4");
  assert.equal(s.latest.step,503);
  assert.equal(s.durable.step,30);
  assert.equal(sessionLabel(s,"offstage-macstudio-s6-box-01"),"Session 1");
  // An explicit selection stays pinned while live updates arrive; clearing it restores automatic choice.
  assert.equal(accept(s,{...fresh,sequence:2,event_type:"heartbeat",step:101,tokens_seen:3309568,session_elapsed_sec:30,reported_at:"2026-12-26T06:39:18Z",last_heartbeat_at:"2026-12-26T06:39:18Z",last_heartbeat_step:101,loss:7.1,tokens_per_sec:1000}),true);
  assert.equal(s.latest.session_id,"text04-100m-continuation");
  assert.equal(selectRun(s,null),true);
  assert.equal(s.latest.session_id,"offstage-macstudio-s6-box-01");
  assert.equal(s.latest.step,101);
});

test("multiple sessions may branch from the same durable checkpoint and stay independently visible",()=>{
  const s=seeded(),base=s.latest;
  const start={session_id:"fork-a",sequence:1,step:31,tokens_seen:2031616,session_start_step:30,session_start_tokens:1966080,session_elapsed_sec:1,reported_at:"2026-12-24T00:50:00Z",last_heartbeat_step:31,last_heartbeat_at:"2026-12-24T00:50:00Z",validation_step:null,validation_bpb:null,checkpoint_status:"none",checkpoint_step:null};
  const a={...base,...start};
  assert.equal(accept(s,a),true);
  const b={...a,session_id:"fork-b",session_elapsed_sec:2,reported_at:"2026-12-24T00:50:01Z",last_heartbeat_at:"2026-12-24T00:50:01Z"};
  assert.equal(accept(s,b),true);
  assert.equal(s.latest.session_id,"fork-b");
  assert.equal(sessionLabel(s,"fork-a"),"Session 2");
  assert.equal(sessionLabel(s,"fork-b"),"Session 3");
  // fork-a keeps reporting but remains a parallel branch, not the current lineage.
  assert.equal(accept(s,{...a,sequence:2,step:32,tokens_seen:2097152,session_elapsed_sec:4,reported_at:"2026-12-24T00:50:02Z",last_heartbeat_step:32,last_heartbeat_at:"2026-12-24T00:50:02Z"}),true);
  assert.equal(s.latest.session_id,"fork-b");
  assert.equal(s.latest.step,31);
  const runs=runList(s);
  assert.equal(runs.length,4);
  assert.equal(runs.find(r=>r.session==="fork-a").latest.step,32);
  // Selecting another branch shows its own series, checkpoint and history.
  assert.equal(selectRun(s,"fork-a"),true);
  assert.equal(s.latest.session_id,"fork-a");
  assert.equal(s.latest.step,32);
  assert.equal(s.series.length,2);
  assert.equal(sessionLabel(s),"Session 2");
  assert.equal(selectRun(s,"missing"),false);
  assert.equal(s.latest.session_id,"fork-a");
  // A new lineage cannot reuse a different model on an existing lineage, and old sessions cannot replay or follow completion.
  assert.equal(accept(s,{...a,model_id:"bloom-text-0.3",session_id:"fork-c",sequence:1}),false);
  assert.equal(accept(s,{...a,status:"completed",sequence:3,step:33,tokens_seen:2162688,session_elapsed_sec:6,reported_at:"2026-12-24T00:50:03Z"}),true);
  assert.equal(accept(s,{...a,sequence:4,step:34,tokens_seen:2228224,session_elapsed_sec:6,reported_at:"2026-12-24T00:50:04Z"}),false);
});

test("sessionLabel prefers explicit session_number, then -sN suffix, then lineage order",()=>{
  const s=freshState();
  const base={schema_version:1,model_id:"bloom-text-0.4",lineage_id:"bloom04-text-from-scratch",session_id:"bloom-0.4-s8",sequence:1,step:30620,tokens_seen:2006712320,session_start_step:30532,session_start_tokens:2000945152,target_tokens:4000055296,session_target_step:61036,session_elapsed_sec:10,reported_at:"2026-12-28T16:36:28Z",status:"running"};
  assert.equal(accept(s,base),true);
  assert.equal(sessionLabel(s),"Session 8");
  assert.equal(accept(s,{...base,sequence:2,step:30624,tokens_seen:2006974464,session_elapsed_sec:40,reported_at:"2026-12-28T16:37:02Z",session_number:9}),true);
  assert.equal(sessionLabel(s),"Session 9");
});
