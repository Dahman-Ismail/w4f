import React from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import DamCard from "../components/DamCard.jsx";
import AgentLog from "../components/AgentLog.jsx";
import { ChartTip, SectionLabel } from "../components/ChartTip.jsx";

const rc = r => ({ CRITICAL:"#ff2055", HIGH:"#ff8c00", WATCH:"#ffb300", SAFE:"#00ff9d" }[r]||"#00ff9d");

function TransferCard({ transfer, dams }) {
  const src = dams.find(d => d.id === transfer.from_dam);
  const tgt = dams.find(d => d.id === transfer.to_dam);
  if (!src || !tgt) return null;
  return (
    <div style={{
      background:"linear-gradient(135deg,rgba(255,32,85,.05),rgba(0,212,255,.05))",
      border:"1px solid rgba(0,212,255,.18)", borderRadius:8, padding:"14px 16px",
      position:"relative", overflow:"hidden", marginBottom:10,
    }}>
      <div style={{position:"absolute",top:0,left:0,right:0,height:1,
        background:"linear-gradient(90deg,transparent,var(--plasma),transparent)",
        animation:"shimmer 2s linear infinite",backgroundSize:"200% auto"}}/>

      <div style={{ display:"flex", alignItems:"center", gap:12 }}>
        <div style={{ textAlign:"center", minWidth:82 }}>
          <div style={{ fontFamily:"var(--fh)", fontSize:8, color:"#ff2055", letterSpacing:1, marginBottom:2 }}>SOURCE</div>
          <div style={{ fontFamily:"var(--fb)", fontWeight:800, fontSize:12, color:"var(--bright)", lineHeight:1.3 }}>{src.name}</div>
          <div style={{ fontFamily:"var(--fh)", fontSize:14, color:"#ff2055", marginTop:3 }}>{src.fill.toFixed(1)}%</div>
        </div>
        <div style={{ flex:1, textAlign:"center" }}>
          <div style={{ fontFamily:"var(--fm)", fontSize:9, color:"var(--aqua)", marginBottom:4 }}>{transfer.rate_m3s?.toFixed(0)} m³/s</div>
          <div style={{ position:"relative", height:8, background:"rgba(0,212,255,.08)", borderRadius:4, overflow:"hidden" }}>
            <div style={{ position:"absolute", inset:0, background:"linear-gradient(90deg,transparent,var(--aqua),var(--plasma),transparent)",
              animation:"shimmer 1.2s linear infinite", backgroundSize:"200% auto"}}/>
          </div>
          <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", marginTop:4 }}>via {transfer.canal}</div>
          <div style={{ display:"flex", justifyContent:"center", gap:2, marginTop:5 }}>
            {[...Array(8)].map((_,i)=>(
              <div key={i} style={{ width:5,height:5,borderRadius:"50%",background:"var(--aqua)",opacity:.15+(i%4)*.15,transition:"opacity .1s" }}/>
            ))}
          </div>
        </div>
        <div style={{ textAlign:"center", minWidth:82 }}>
          <div style={{ fontFamily:"var(--fh)", fontSize:8, color:"#00ff9d", letterSpacing:1, marginBottom:2 }}>TARGET</div>
          <div style={{ fontFamily:"var(--fb)", fontWeight:800, fontSize:12, color:"var(--bright)", lineHeight:1.3 }}>{tgt.name}</div>
          <div style={{ fontFamily:"var(--fh)", fontSize:14, color:"#00ff9d", marginTop:3 }}>{tgt.fill.toFixed(1)}%</div>
        </div>
      </div>
      <div style={{ marginTop:10, display:"flex", gap:16, justifyContent:"center" }}>
        {[
          ["Transferred", `${(transfer.transferred||0).toFixed(3)} Mm³`],
          ["Duration",    `${transfer.elapsed_min||0}m`],
          ["Gate",        transfer.gate_open?"OPEN":"PENDING"],
        ].map(([l,v]) => (
          <div key={l} style={{ fontFamily:"var(--fm)", fontSize:9, color:"var(--muted)" }}>
            {l}: <span style={{ color:"var(--aqua)" }}>{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AgentPage({ dams, agent, connections, onSelect, selectedDam, onSend }) {
  const transfers    = agent?.transfers || [];
  const agentEnabled = agent?.enabled   ?? true;
  const thinking     = agent?.thinking  ?? false;
  const criticalDams = dams.filter(d => d.risk === "CRITICAL" || d.risk === "HIGH");

  return (
    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gridTemplateRows:"auto auto", gap:16 }}>

      {/* ── Agent Status ── */}
      <div className="glass" style={{ padding:24, position:"relative", overflow:"hidden", animation:"slide-u .4s ease" }}>
        <div style={{
          position:"absolute", right:-25, top:-25, width:130, height:130, borderRadius:"50%",
          background:"radial-gradient(circle,rgba(0,212,255,.05),transparent)",
          border:"1px solid rgba(0,212,255,.07)",
        }}/>
        <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:20 }}>
          <div style={{
            width:48, height:48, borderRadius:"50%",
            background:"radial-gradient(circle,rgba(0,212,255,.14),rgba(0,212,255,.02))",
            border:`2px solid ${agentEnabled?"rgba(0,212,255,.5)":"rgba(58,90,122,.3)"}`,
            display:"flex", alignItems:"center", justifyContent:"center",
            boxShadow: agentEnabled?"0 0 22px rgba(0,212,255,.25)":"none",
            transition:"all .5s",
          }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L2 7L12 12L22 7L12 2Z" stroke="var(--aqua)" strokeWidth="1.5" fill="rgba(0,212,255,.1)"/>
              <path d="M2 17L12 22L22 17" stroke="var(--aqua2)" strokeWidth="1.5"/>
              <path d="M2 12L12 17L22 12" stroke="var(--aqua3)" strokeWidth="1.5"/>
            </svg>
          </div>
          <div>
            <div style={{ fontFamily:"var(--fh)", fontSize:13, color:"var(--bright)", letterSpacing:1.5 }}>HYDRA AGENT</div>
            <div style={{ fontFamily:"var(--fm)", fontSize:9, marginTop:2, letterSpacing:.5,
              color: agentEnabled?(thinking?"#ffb300":"var(--safe)"):"var(--muted)" }}>
              {agentEnabled ? (thinking ? "● REASONING..." : "● OPERATIONAL") : "○ STANDBY"}
            </div>
          </div>
          {/* Toggle */}
          <div onClick={() => onSend({ cmd:"agent_toggle", value:!agentEnabled })}
            style={{
              width:42, height:22, borderRadius:11, cursor:"pointer", marginLeft:"auto",
              background:agentEnabled?"rgba(0,212,255,.12)":"rgba(58,90,122,.15)",
              border:`1px solid ${agentEnabled?"rgba(0,212,255,.4)":"rgba(58,90,122,.25)"}`,
              position:"relative", transition:"all .3s",
            }}>
            <div style={{
              position:"absolute", top:3, width:16, height:16, borderRadius:"50%",
              background:agentEnabled?"var(--aqua)":"var(--muted)",
              left: agentEnabled?22:3, transition:"all .3s",
              boxShadow: agentEnabled?"0 0 8px var(--aqua)":"none",
            }}/>
          </div>
        </div>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:18 }}>
          {[
            {l:"MONITORED",  v:dams.length,          c:"var(--aqua)"},
            {l:"TRANSFERS",  v:transfers.length,      c:transfers.length?"var(--plasma)":"var(--muted)"},
            {l:"CRITICAL",   v:criticalDams.length,   c:criticalDams.length?"#ff2055":"var(--safe)"},
            {l:"DECISIONS",  v:agent?.actions?.length||0, c:"#a855f7"},
          ].map(m => (
            <div key={m.l} style={{
              background:"rgba(0,0,0,.3)", border:"1px solid rgba(0,212,255,.07)",
              borderRadius:6, padding:"10px 12px",
            }}>
              <div style={{ fontFamily:"var(--fm)", fontSize:7.5, color:"var(--muted)", letterSpacing:1, marginBottom:4 }}>{m.l}</div>
              <div style={{ fontFamily:"var(--fh)", fontSize:22, color:m.c, fontWeight:700 }}>{m.v}</div>
            </div>
          ))}
        </div>

        <div style={{ borderTop:"1px solid rgba(0,212,255,.07)", paddingTop:14 }}>
          <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", letterSpacing:1, marginBottom:9 }}>CAPABILITIES</div>
          {[
            ["LSTM Forecast",     "24h per dam, 95% CI bounds"],
            ["Auto Gate Control", "Emergency & preventive release"],
            ["Canal Routing",     "Optimal path in network"],
            ["Risk Assessment",   "Multi-factor scoring"],
            ["Push Alerts",       "SMS · Email · Push — SOON"],
          ].map(([k,v]) => (
            <div key={k} style={{ display:"flex", gap:8, marginBottom:5, alignItems:"center" }}>
              <div style={{ width:5,height:5,borderRadius:"50%",background:"var(--aqua)",flexShrink:0,opacity:.7 }}/>
              <span style={{ fontFamily:"var(--fm)", fontSize:8.5, color:"var(--aqua)", minWidth:130 }}>{k}</span>
              <span style={{ fontFamily:"var(--fm)", fontSize:8.5, color:"var(--muted)" }}>{v}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Active Transfers ── */}
      <div className="glass" style={{ padding:24, animation:"slide-u .4s ease .05s both" }}>
        <SectionLabel>Active Water Transfers</SectionLabel>
        {transfers.length === 0 ? (
          <div style={{ textAlign:"center", padding:"40px 20px", color:"var(--muted)", fontFamily:"var(--fm)", fontSize:11 }}>
            <div style={{ fontSize:36, marginBottom:12, opacity:.3 }}>〜</div>
            <div>No active transfers</div>
            <div style={{ fontSize:8.5, marginTop:4, color:"var(--aqua3)" }}>Agent monitoring {dams.length} dams</div>
          </div>
        ) : transfers.map(t => <TransferCard key={t.id} transfer={t} dams={dams}/>)}

        <div style={{ marginTop:16, borderTop:"1px solid rgba(0,212,255,.07)", paddingTop:14 }}>
          <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", letterSpacing:1, marginBottom:10 }}>CANAL STATUS</div>
          {(connections||[]).map(c => {
            const isAct = transfers.some(t=>(t.from_dam===c.from&&t.to_dam===c.to)||(t.from_dam===c.to&&t.to_dam===c.from));
            return (
              <div key={`${c.from}-${c.to}`} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6,
                padding:"5px 8px", borderRadius:4,
                background:isAct?"rgba(0,212,255,.05)":"transparent",
                border:`1px solid ${isAct?"rgba(0,212,255,.18)":"transparent"}` }}>
                <div style={{ width:5,height:5,borderRadius:"50%",background:isAct?"var(--aqua)":"var(--muted)",
                  boxShadow:isAct?"0 0 5px var(--aqua)":"none",transition:"all .5s" }}/>
                <span style={{ fontFamily:"var(--fm)", fontSize:8.5, color:"var(--muted)", flex:1 }}>{c.label}</span>
                <span style={{ fontFamily:"var(--fm)", fontSize:8, color:isAct?"var(--aqua)":"var(--muted)" }}>{c.from}↔{c.to}</span>
                {isAct && <span className="pill pill-transfer" style={{ fontSize:7, padding:"0 4px" }}>FLOW</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Agent Log ── */}
      <div className="glass" style={{ padding:24, gridRow:"1/3", display:"flex", flexDirection:"column", animation:"slide-r .4s ease" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
          <SectionLabel>Decision Log</SectionLabel>
          <span style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)" }}>{agent?.actions?.length||0} entries</span>
        </div>
        {thinking && (
          <div style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 12px",
            background:"rgba(0,212,255,.05)", border:"1px solid rgba(0,212,255,.14)",
            borderRadius:6, marginBottom:10 }}>
            <div style={{ width:20,height:20,borderRadius:"50%",border:"2px solid rgba(0,212,255,.25)",
              borderTopColor:"var(--aqua)", animation:"rot 1s linear infinite" }}/>
            <span style={{ fontFamily:"var(--fm)", fontSize:9.5, color:"var(--aqua)" }}>Agent analyzing sensor data...</span>
          </div>
        )}
        <div style={{ flex:1, overflowY:"auto" }}>
          <AgentLog actions={agent?.actions}/>
        </div>
      </div>

      {/* ── Dam Grid ── */}
      <div className="glass" style={{ padding:22, gridColumn:"1/3", animation:"slide-u .4s ease .1s both" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
          <SectionLabel>Dam Network — Live</SectionLabel>
          <div style={{ display:"flex", gap:12 }}>
            {["SAFE","WATCH","HIGH","CRITICAL"].map(r=>{
              const c = {SAFE:"var(--safe)",WATCH:"var(--amber)",HIGH:"#ff8c00",CRITICAL:"#ff2055"}[r];
              const n = dams.filter(d=>d.risk===r).length;
              return n > 0 && (
                <div key={r} style={{ display:"flex", alignItems:"center", gap:4 }}>
                  <div style={{width:6,height:6,borderRadius:"50%",background:c}}/>
                  <span style={{ fontFamily:"var(--fm)", fontSize:8.5, color:c }}>{n} {r}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(8,1fr)", gap:10 }}>
          {dams.map(d => (
            <DamCard key={d.id} dam={d} selected={selectedDam===d.id} onClick={()=>onSelect(d.id)}
              isSource={transfers.some(t=>t.from_dam===d.id)}
              isTarget={transfers.some(t=>t.to_dam===d.id)} />
          ))}
        </div>
      </div>
    </div>
  );
}
