import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {accept,ingest,freshState,freshness,sessionLabel,selectRun,runList} from "./state.mjs";
const doc=JSON.parse(readFileSync(new URL("./status.json",import.meta.url)));
const seeded=()=>{const s=freshState();assert.equal(ingest(s,doc),351);return s};
const resumeFromDurable=(s,overrides={})=>{
  const parent=s.runs.get("text04-s5-continuation").latest;
  return {
    ...parent,
    session_id:"text04-s7-branch",
    sequence:1,
    event_type:"run_started",
    status:"running",
    reported_at:"2026-12-27T08:00:00Z",
    last_heartbeat_at:"2026-12-27T08:00:00Z",
    last_heartbeat_step:22889,
    step:22889,
    tokens_seen:1500053504,
    session_start_step:22888,
    session_start_tokens:1499987968,
    session_target_step:30518,
    session_elapsed_sec:1,
    cumulative_elapsed_sec:null,
    loss:3.1,
    tokens_per_sec:13000,
    skipped_steps:0,
    validation_step:null,
    validation_bpb:null,
    validation_loss:null,
    validation_reported_at:null,
    checkpoint_status:"none",
    checkpoint_step:null,
    durable_checkpoint_step:null,
    durable_checkpoint_tokens:null,
    durable_checkpoint_reported_at:null,
    stop_reason:null,
    finished:false,
    ...overrides
  };
};
test("observed seed: training, validation, local and durable are independent",()=>{
  const s=seeded();
  assert.equal(s.latest.session_id,"text04-s6-continuation");
  assert.equal(s.latest.step,30455);
  assert.equal(s.latest.tokens_seen,1995898880);
  assert.equal(s.latest.status,"completed");
  assert.equal(s.validation.step,30455);
  assert.equal(s.validation.bpb,0.9201914363978789);
  assert.equal(s.local.step,30455);
  assert.equal(s.durable.step,22888);
  assert.equal(s.durable.tokens,1499987968);
  assert.equal(sessionLabel(s),"Session 6");
});
test("replay and old packets cannot move counts or refresh staleness",()=>{
  const s=seeded(),at=s.heartbeat.at;
  assert.equal(ingest(s,doc),0);
  assert.equal(accept(s,{...s.latest,sequence:9999,step:30400,status:"running"}),false);
  assert.equal(s.heartbeat.at,at);
  assert.equal(s.latest.step,30455);
  assert.equal(freshness(s).label,"Last observed completed");
});
test("timed checkpoint null validation does not erase measurement",()=>{
  const s=seeded();
  const start=resumeFromDurable(s);
  assert.equal(accept(s,start),true);
  assert.equal(s.validation,null);
  const measured={...start,sequence:2,event_type:"validation",step:22900,tokens_seen:1500774400,session_elapsed_sec:40,reported_at:"2026-12-27T08:01:00Z",last_heartbeat_at:"2026-12-27T08:01:00Z",last_heartbeat_step:22900,validation_step:22900,validation_bpb:0.93,validation_loss:2.3,validation_reported_at:"2026-12-27T08:01:00Z"};
  assert.equal(accept(s,measured),true);
  const next={...measured,sequence:3,event_type:"checkpoint_local",step:22910,tokens_seen:1501429760,session_elapsed_sec:80,reported_at:"2026-12-27T08:02:00Z",last_heartbeat_at:"2026-12-27T08:02:00Z",last_heartbeat_step:22910,checkpoint_step:22910,checkpoint_status:"local",validation_step:null,validation_bpb:null,validation_loss:null,validation_reported_at:null};
  assert.equal(accept(s,next),true);
  assert.equal(s.validation.step,22900);
  assert.equal(s.heartbeat.step,22910);
  assert.equal(s.local.step,22910);
  assert.equal(s.durable.step,22888);
});
test("resume only from durable checkpoint; abandoned observations are excluded from lineage",()=>{
  const s=seeded(),p=s.latest;
  assert.equal(accept(s,{...p,session_id:"bad",sequence:1,status:"running",session_start_step:30455,session_start_tokens:1995898880,reported_at:"2026-12-27T08:00:00Z"}),false);
  const start=resumeFromDurable(s);
  assert.equal(accept(s,start),true);
  assert.equal(s.latest.step,22889);
  assert.equal(s.series.length,1);
  assert.ok(s.history.filter(r=>r.abandoned).length>0);
  assert.equal(accept(s,{...p,sequence:7628,status:"running",reported_at:"2026-12-27T08:01:00Z"}),false);
  const branch={...p,sequence:7628,status:"running",step:30456,tokens_seen:1995964416,session_elapsed_sec:p.session_elapsed_sec+1,reported_at:"2026-12-27T08:01:00Z"};
  assert.equal(accept(s,branch),false);
  assert.equal(s.latest.step,22889);
});
test("invalid documents and schema rejected",()=>{const s=freshState();assert.equal(ingest(s,{schema_version:1,events:[{step:2}]}),0);assert.equal(s.latest,null)});

test("numbered session labels count accepted continuations, exclude rehearsal and stay stable on replay",()=>{
  const s=seeded();
  assert.equal(sessionLabel(s,"text04-rehearsal"),"Rehearsal");
  assert.equal(sessionLabel(s,"text04-100m-continuation"),"Session 1");
  assert.equal(sessionLabel(s,"text04-s5-continuation"),"Session 5");
  assert.equal(sessionLabel(s),"Session 6");
  assert.equal(sessionLabel(s,"text04-200m-continuation"),"Session 2");
  assert.equal(accept(s,resumeFromDurable(s,{session_id:"text04-s7-continuation",session_start_step:30455,session_start_tokens:1995898880})),false);
  assert.equal(sessionLabel(s),"Session 6");
  const start=resumeFromDurable(s,{session_id:"text04-s7-continuation"});
  assert.equal(accept(s,start),true);
  assert.equal(sessionLabel(s),"Session 7");
  assert.equal(sessionLabel(s,"text04-s6-continuation"),"Session 6");
  assert.equal(s.durable.step,22888);
  assert.equal(ingest(s,doc),0);
  assert.equal(sessionLabel(s),"Session 7");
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
  assert.equal(runs.length,8);
  assert.equal(runs.find(r=>r.active).session,"offstage-macstudio-s6-box-01");
  assert.equal(selectRun(s,"text04-s6-continuation"),true);
  assert.equal(s.latest.model_id,"bloom-text-0.4");
  assert.equal(s.latest.step,30455);
  assert.equal(s.durable.step,22888);
  assert.equal(sessionLabel(s,"offstage-macstudio-s6-box-01"),"Session 1");
  assert.equal(accept(s,{...fresh,sequence:2,event_type:"heartbeat",step:101,tokens_seen:3309568,session_elapsed_sec:30,reported_at:"2026-12-26T06:39:18Z",last_heartbeat_at:"2026-12-26T06:39:18Z",last_heartbeat_step:101,loss:7.1,tokens_per_sec:1000}),true);
  assert.equal(s.latest.session_id,"text04-s6-continuation");
  assert.equal(selectRun(s,null),true);
  assert.equal(s.latest.session_id,"offstage-macstudio-s6-box-01");
  assert.equal(s.latest.step,101);
});

test("multiple sessions may branch from the same durable checkpoint and stay independently visible",()=>{
  const s=seeded();
  const a=resumeFromDurable(s,{session_id:"fork-a"});
  assert.equal(accept(s,a),true);
  const b={...a,session_id:"fork-b",session_elapsed_sec:2,reported_at:"2026-12-27T08:00:01Z",last_heartbeat_at:"2026-12-27T08:00:01Z"};
  assert.equal(accept(s,b),true);
  assert.equal(s.latest.session_id,"fork-b");
  assert.equal(sessionLabel(s,"fork-a"),"Session 7");
  assert.equal(sessionLabel(s,"fork-b"),"Session 8");
  assert.equal(accept(s,{...a,sequence:2,step:22890,tokens_seen:1500119040,session_elapsed_sec:4,reported_at:"2026-12-27T08:00:02Z",last_heartbeat_step:22890,last_heartbeat_at:"2026-12-27T08:00:02Z"}),true);
  assert.equal(s.latest.session_id,"fork-b");
  assert.equal(s.latest.step,22889);
  const runs=runList(s);
  assert.equal(runs.length,9);
  assert.equal(runs.find(r=>r.session==="fork-a").latest.step,22890);
  assert.equal(selectRun(s,"fork-a"),true);
  assert.equal(s.latest.session_id,"fork-a");
  assert.equal(s.latest.step,22890);
  assert.equal(s.series.length,2);
  assert.equal(sessionLabel(s),"Session 7");
  assert.equal(selectRun(s,"missing"),false);
  assert.equal(s.latest.session_id,"fork-a");
  assert.equal(accept(s,{...a,model_id:"bloom-text-0.3",session_id:"fork-c",sequence:1}),false);
  assert.equal(accept(s,{...a,status:"completed",sequence:3,step:22891,tokens_seen:1500184576,session_elapsed_sec:6,reported_at:"2026-12-27T08:00:03Z"}),true);
  assert.equal(accept(s,{...a,sequence:4,step:22892,tokens_seen:1500250112,session_elapsed_sec:6,reported_at:"2026-12-27T08:00:04Z"}),false);
});

test("bundled fallback stays compatible with the live Session 6 feed",async()=>{
  const s=freshState();
  assert.equal(ingest(s,doc),351);
  const response=await fetch("https://raw.githubusercontent.com/InterstellarNerd8760/centauri-bloom/refs/heads/training-telemetry/status.json",{cache:"no-store"});
  assert.equal(response.ok,true);
  const live=await response.json();
  assert.equal(live.schema_version,1);
  assert.equal(ingest(s,live),0);
  assert.equal(s.latest.step,30455);
  assert.equal(s.durable.step,22888);
});
