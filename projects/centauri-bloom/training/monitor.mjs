import {freshState,ingest,freshness,sessionLabel,selectRun,runList} from "./state.mjs";
const $=id=>document.getElementById(id), set=(id,v)=>{$(id).textContent=v;};
const state=freshState();
const FEED="https://raw.githubusercontent.com/InterstellarNerd8760/centauri-bloom/refs/heads/training-telemetry/status.json";
const num=x=>Number.isFinite(x)?Math.round(x).toLocaleString("en-US"):"—";
const compact=x=>Number.isFinite(x)?new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:2}).format(x):"—";
const dec=x=>Number.isFinite(x)?x.toFixed(4):"—";
function duration(s){if(!Number.isFinite(s))return "—";const n=Math.floor(s),h=Math.floor(n/3600),m=Math.floor(n%3600/60),sec=n%60;return (h?h+"h ":"")+m+"m "+String(sec).padStart(2,"0")+"s"}
function status(){
  if(!state.latest)return;
  const f=freshness(state), obs=state.heartbeat?.at??state.latest.reported_at;
  set("status-badge",f.label);$("status-badge").dataset.stale=String(f.stale);
  const time=new Date(obs).toLocaleString("en-GB",{timeZone:"UTC",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"});
  set("freshness",(state.mode==="automated_telemetry"?"Reported telemetry":"Observed provider snapshot")+" · "+time+" UTC. "+(f.stale?"No fresh heartbeat; values remain at the last verified observation.":"Values advance only when a new measurement is published."));
}
function chart(host,points,key){
  const el=$(host);el.replaceChildren();const rows=points.filter(r=>Number.isFinite(r[key]));
  if(!rows.length){el.textContent="No measurements published.";return}
  const ns="http://www.w3.org/2000/svg", create=(tag,attrs,txt)=>{let x=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,String(v));if(txt!==undefined)x.textContent=txt;return x};
  const svg=create("svg",{viewBox:"0 0 340 170",preserveAspectRatio:"xMidYMid meet"});
  const max=Math.max(...rows.map(r=>r[key])), min=Math.min(...rows.map(r=>r[key])), spread=Math.max(.1,max-min);
  const hi=max+spread*.08,lo=Math.max(0,min-spread*.08),a=rows[0].step,b=rows.at(-1).step;
  const X=step=>44+(step-a)/Math.max(1,b-a)*280,Y=value=>140-(value-lo)/Math.max(.1,hi-lo)*125;
  for(let i=0;i<=3;i++){const value=lo+(hi-lo)*i/3,y=Y(value);svg.append(create("line",{x1:44,x2:324,y1:y,y2:y,stroke:"var(--line-2)","stroke-width":.6}),create("text",{x:36,y:y+3,"text-anchor":"end",fill:"var(--text-2)","font-size":9,"font-family":"var(--mono)"},value.toFixed(2)))}
  svg.append(create("text",{x:44,y:160,fill:"var(--text-2)","font-size":9},String(a)),create("text",{x:324,y:160,fill:"var(--text-2)","font-size":9,"text-anchor":"end"},String(b)));
  const color=key==="val"?"var(--sky)":"var(--sage)";
  if(rows.length>1)svg.append(create("polyline",{points:rows.map(r=>X(r.step)+","+Y(r[key])).join(" "),fill:"none",stroke:color,"stroke-width":1.8,"stroke-linejoin":"round"}));
  for(const r of rows)svg.append(create("circle",{cx:X(r.step),cy:Y(r[key]),r:2.5,fill:color}));
  el.append(svg)
}
function renderRuns(){
  const host=$("run-list");if(!host)return;host.replaceChildren();
  const list=runList(state);
  if(!list.length){host.textContent="No runs published.";return}
  for(const r of list){
    const b=document.createElement("button");b.type="button";b.className="monitor-run";b.dataset.active=String(r.active);b.setAttribute("aria-pressed",String(r.active));
    const title=document.createElement("strong");title.textContent=r.model+" · "+sessionLabel(state,r.session);
    const sub=document.createElement("span");sub.textContent=r.lineage+" · "+(typeof r.latest.hardware==="string"?r.latest.hardware:"hardware unstated")+" · step "+num(r.latest.step)+" · "+r.latest.status;
    b.append(title,sub);b.addEventListener("click",()=>{if(selectRun(state,r.session))render()});host.append(b);
  }
}
function render(){
  const p=state.latest;if(!p)return;
  renderRuns();
  const cap=Number.isSafeInteger(p.session_target_tokens)?p.session_target_tokens:(p.step>p.session_start_step?Math.round((p.tokens_seen-p.session_start_tokens)/(p.step-p.session_start_step)*p.session_target_step):null);
  if(cap>0){set("session-percent",Math.min(100,100*p.tokens_seen/cap).toFixed(1)+"%");set("cap",compact(cap));$("session-progress").max=cap;$("session-progress").value=Math.min(cap,p.tokens_seen)}
  set("progress-title",p.model_id+" · "+sessionLabel(state)+" · Current session cap");
  set("exposures",compact(p.tokens_seen));set("step-session","Step "+num(p.step)+" / "+num(p.session_target_step)+" · "+num(p.step-p.session_start_step)+" steps since resume · "+num(p.tokens_seen-p.session_start_tokens)+" exposures this session");
  set("remaining",p.status==="running"&&cap>0&&Number.isFinite(p.tokens_per_sec)&&p.tokens_per_sec>0?"Estimated remaining at last observed rate: "+duration(Math.max(0,cap-p.tokens_seen)/p.tokens_per_sec)+" (not a guarantee).":"Remaining-time estimate unavailable or session ended.");
  set("plan",compact(p.target_tokens));set("session-time",duration(p.session_elapsed_sec));set("total-time",duration(p.cumulative_elapsed_sec));set("throughput",num(p.tokens_per_sec));set("loss",dec(p.loss));set("loss-step","Observed step "+num(p.step)+" · logging rank");
  set("val-bpb",dec(state.validation?.bpb)+(state.validation?" bpb":""));set("val-step",state.validation?"Measured at step "+num(state.validation.step):"No verified validation");
  set("skips",num(p.skipped_steps));set("session-name",sessionLabel(state));set("resumed","Step "+num(p.session_start_step)+" · "+num(p.session_start_tokens)+" exposures");set("local-checkpoint",state.local?"Step "+num(state.local.step)+(state.durable?.step>=state.local.step?" · verified durable":" · not yet durable"):"No in-session save observed");set("durable-checkpoint",state.durable?"Step "+num(state.durable.step)+" · "+num(state.durable.tokens)+" exposures":"No durable checkpoint verified");set("model",p.model_id+" · "+p.lineage);set("dataset",typeof p.dataset_stage==="string"?p.dataset_stage:"—");set("architecture",num(p.parameters)+" parameters"+(typeof p.hardware==="string"?" · "+p.hardware:""));
  chart("train-chart",state.series,"loss");chart("val-chart",state.lineageSeries,"val");
  const body=$("history");body.replaceChildren();for(const r of state.history){const row=document.createElement("tr");for(const v of [sessionLabel(state,r.session)+(r.abandoned?" (other branch)":""),num(r.step),num(r.tokens),dec(r.loss),dec(r.val)]){const td=document.createElement("td");td.textContent=v;row.append(td)}body.append(row)}
  status()
}
let inFlight=false,timer;
async function refresh(remote=true){
  if(inFlight)return;inFlight=true;$("refresh").disabled=true;
  try{
    if(!state.latest){const local=await fetch("./status.json",{cache:"no-store",credentials:"omit"});if(local.ok)ingest(state,await local.json());render()}
    if(remote){
      const response=await fetch(FEED,{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
      if(response.ok){const added=ingest(state,await response.json());if(added)render()}
    }
  }catch{ /* Retain the last accepted observation on network errors. */ }
  finally{inFlight=false;$("refresh").disabled=false;status()}
}
function schedule(){clearTimeout(timer);if(!document.hidden)timer=setTimeout(async()=>{await refresh();schedule()},120000)}
$("refresh").addEventListener("click",()=>refresh());
document.addEventListener("visibilitychange",()=>{if(document.hidden)clearTimeout(timer);else refresh().then(schedule)});
setInterval(status,30000);refresh().then(schedule);
