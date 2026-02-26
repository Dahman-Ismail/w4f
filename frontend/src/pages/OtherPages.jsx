// ══════════════════════════════════════════════
// NETWORK PAGE
// ══════════════════════════════════════════════
import React from "react";
import {
  AreaChart, Area, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
} from "recharts";
import NetworkMap from "../components/NetworkMap.jsx";
import { ChartTip, SectionLabel } from "../components/ChartTip.jsx";

const rc = r => ({ CRITICAL:"#ff2055",HIGH:"#ff8c00",WATCH:"#ffb300",SAFE:"#00ff9d" }[r]||"#00ff9d");
const pc = r => ({ CRITICAL:"pill-critical",HIGH:"pill-high",WATCH:"pill-watch",SAFE:"pill-safe" }[r]||"pill-safe");

export function NetworkPage({ dams, agent, connections, selectedDam, onSelect, onSend }) {
  const transfers = agent?.transfers || [];
  const sel = dams.find(d => d.id === selectedDam) || dams[0];

  return (
    <div style={{ display:"grid", gridTemplateColumns:"1fr 300px", gap:16, height:"calc(100vh - 180px)" }}>
      <div className="glass" style={{ overflow:"hidden", padding:0, position:"relative" }}>
        <div style={{ position:"absolute", top:12, left:14, fontFamily:"var(--fh)", fontSize:9, color:"var(--aqua)", letterSpacing:2, opacity:.6, zIndex:10 }}>
          NETWORK TOPOLOGY · {dams.length} DAMS · {connections.length} CANALS
        </div>
        <NetworkMap dams={dams} transfers={transfers} connections={connections} selectedDam={selectedDam} onSelect={onSelect}/>
      </div>

      <div style={{ display:"flex", flexDirection:"column", gap:14, overflowY:"auto" }}>
        {sel && (
          <div className="glass" style={{ padding:20 }}>
            <SectionLabel>{sel.id} — {sel.name}</SectionLabel>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:14 }}>
              {[
                {l:"FILL",     v:`${sel.fill.toFixed(1)}%`,                              c:rc(sel.risk)},
                {l:"VOLUME",   v:`${(sel.capacity*sel.fill/100).toFixed(0)} Mm³`,        c:"var(--text)"},
                {l:"HEADROOM", v:`${(100-sel.fill).toFixed(0)}%`,                        c:"var(--safe)"},
                {l:"CAPACITY", v:`${sel.capacity?.toLocaleString()} Mm³`,                c:"var(--muted)"},
              ].map(m => (
                <div key={m.l} style={{ background:"rgba(0,0,0,.3)", borderRadius:4, padding:"8px 10px", border:"1px solid rgba(0,212,255,.06)" }}>
                  <div style={{ fontFamily:"var(--fm)", fontSize:7, color:"var(--muted)", letterSpacing:1, marginBottom:2 }}>{m.l}</div>
                  <div style={{ fontFamily:"var(--fh)", fontSize:16, color:m.c, fontWeight:700 }}>{m.v}</div>
                </div>
              ))}
            </div>

            {/* Gates */}
            {sel.gates?.map(g => (
              <div key={g.id} style={{
                display:"flex", justifyContent:"space-between", alignItems:"center",
                padding:"8px 10px", borderRadius:4, marginBottom:6,
                background:g.open?"rgba(0,212,255,.05)":"rgba(0,0,0,.3)",
                border:`1px solid ${g.open?"rgba(0,212,255,.18)":"rgba(58,90,122,.13)"}`,
              }}>
                <span style={{ fontFamily:"var(--fm)", fontSize:9.5, color:g.open?"var(--aqua)":"var(--muted)" }}>Gate {g.id}</span>
                <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                  <span style={{ fontFamily:"var(--fm)", fontSize:9, color:g.open?"var(--safe)":"var(--muted)" }}>
                    ● {g.open?"OPEN":"CLOSED"}
                  </span>
                  <button onClick={()=>onSend({cmd:g.open?"gate_close":"gate_open",dam_id:sel.id,gate_id:g.id})} style={{
                    fontFamily:"var(--fh)", fontSize:8, letterSpacing:1, cursor:"pointer",
                    padding:"3px 8px", borderRadius:3, border:"1px solid",
                    borderColor:g.open?"rgba(255,32,85,.4)":"rgba(0,212,255,.35)",
                    background:g.open?"rgba(255,32,85,.08)":"rgba(0,212,255,.07)",
                    color:g.open?"#ff2055":"var(--aqua)",
                  }}>{g.open?"CLOSE":"OPEN"}</button>
                </div>
              </div>
            ))}

            {/* Connected canals */}
            <div style={{ marginTop:12 }}>
              <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", letterSpacing:1, marginBottom:8 }}>CONNECTED CANALS</div>
              {connections.filter(c => c.from===sel.id||c.to===sel.id).map(c => {
                const oid = c.from===sel.id?c.to:c.from;
                const other = dams.find(d=>d.id===oid);
                const isAct = transfers.some(t=>(t.from_dam===c.from&&t.to_dam===c.to)||(t.from_dam===c.to&&t.to_dam===c.from));
                return (
                  <div key={`${c.from}-${c.to}`} onClick={()=>onSelect(oid)} style={{
                    display:"flex", alignItems:"center", gap:8, padding:"5px 8px",
                    borderRadius:4, marginBottom:5, cursor:"pointer",
                    background:isAct?"rgba(0,212,255,.05)":"transparent",
                    border:`1px solid ${isAct?"rgba(0,212,255,.16)":"rgba(58,90,122,.1)"}`,
                  }}>
                    <div style={{width:5,height:5,borderRadius:"50%",background:isAct?"var(--aqua)":"var(--muted)",boxShadow:isAct?"0 0 5px var(--aqua)":"none"}}/>
                    <span style={{fontFamily:"var(--fm)",fontSize:8.5,color:"var(--muted)",flex:1}}>{c.label}</span>
                    <span style={{fontFamily:"var(--fm)",fontSize:8.5,color:"var(--text)"}}>{other?.name}</span>
                    <span style={{fontFamily:"var(--fm)",fontSize:8,color:rc(other?.risk||"SAFE")}}>{other?.fill?.toFixed(0)}%</span>
                    {isAct && <span className="pill pill-transfer" style={{fontSize:7,padding:"0 4px"}}>FLOW</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Notifications coming soon */}
        <div className="glass" style={{ padding:16, border:"1px solid rgba(168,85,247,.18)", opacity:.65 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:8 }}>
            <div style={{ width:30,height:30,borderRadius:6,background:"rgba(168,85,247,.1)",
              border:"1px solid rgba(168,85,247,.2)",display:"flex",alignItems:"center",justifyContent:"center" }}>
              🔔
            </div>
            <div>
              <div style={{ fontFamily:"var(--fh)", fontSize:9, color:"#a855f7", letterSpacing:1 }}>
                NOTIFICATIONS <span className="pill pill-violet" style={{fontSize:7,marginLeft:4}}>SOON</span>
              </div>
              <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", marginTop:1 }}>
                SMS · Email · Telegram · Push
              </div>
            </div>
          </div>
          <p style={{ fontFamily:"var(--fm)", fontSize:8.5, color:"var(--muted)", lineHeight:1.5 }}>
            Auto-alerts when AI detects critical flood risk. Real-time notifications to operators.
          </p>
        </div>
      </div>
    </div>
  );
}


// ══════════════════════════════════════════════
// FORECAST PAGE
// ══════════════════════════════════════════════

export function ForecastPage({ dams, agent, onSelect }) {
  const transfers = agent?.transfers || [];
  return (
    <div style={{ display:"grid", gridTemplateColumns:"repeat(2,1fr)", gap:14 }}>
      {dams.map(d => {
        const color  = rc(d.risk);
        const maxP   = Math.max(...(d.forecast?.map(f=>f.predicted)||[d.fill]));
        const isSrc  = transfers.some(t=>t.from_dam===d.id);
        const isTgt  = transfers.some(t=>t.to_dam===d.id);
        return (
          <div key={d.id} className="glass" style={{ padding:20, cursor:"pointer",
            border:`1px solid ${d.risk==="CRITICAL"?"rgba(255,32,85,.22)":d.risk==="HIGH"?"rgba(255,140,0,.18)":"rgba(0,212,255,.1)"}` }}
            onClick={()=>onSelect(d.id)}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:12 }}>
              <div>
                <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", letterSpacing:1, marginBottom:2 }}>{d.id} · {d.region}</div>
                <div style={{ fontFamily:"var(--fh)", fontWeight:700, fontSize:14, color:"var(--bright)" }}>{d.name}</div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontFamily:"var(--fh)", fontSize:20, color, fontWeight:900, textShadow:`0 0 10px ${color}` }}>{d.fill.toFixed(1)}%</div>
                <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)" }}>Peak: {maxP.toFixed(1)}%</div>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={100}>
              <AreaChart data={d.forecast} margin={{top:0,right:0,bottom:0,left:-28}}>
                <defs>
                  <linearGradient id={`fg-${d.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={color} stopOpacity={.35}/>
                    <stop offset="95%" stopColor={color} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="h" tick={{fontSize:7,fill:"var(--muted)"}} interval={5}/>
                <YAxis tick={{fontSize:7,fill:"var(--muted)"}} domain={["auto","auto"]}/>
                <ReferenceLine y={90} stroke="#ff2055" strokeDasharray="2 2" strokeOpacity={.4}/>
                <ReferenceLine y={83} stroke="#ff8c00" strokeDasharray="2 2" strokeOpacity={.35}/>
                <Area type="monotone" dataKey="upper"     stroke="none"  fill={color} fillOpacity={.06}/>
                <Area type="monotone" dataKey="predicted" stroke={color} fill={`url(#fg-${d.id})`} strokeWidth={1.5} dot={false}/>
                <Area type="monotone" dataKey="lower"     stroke="none"  fill="var(--void)" fillOpacity={1}/>
              </AreaChart>
            </ResponsiveContainer>
            <div style={{ display:"flex", gap:8, marginTop:8, alignItems:"center", flexWrap:"wrap" }}>
              <span className={`pill ${pc(d.risk)}`} style={{fontSize:7.5}}>{d.risk}</span>
              {isSrc && <span className="pill pill-transfer" style={{fontSize:7.5}}>AGENT DRAINING</span>}
              {isTgt && <span className="pill pill-safe"     style={{fontSize:7.5}}>AGENT FILLING</span>}
              <span style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", marginLeft:"auto" }}>
                {d.capacity?.toLocaleString()} Mm³
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}


// ══════════════════════════════════════════════
// SENSORS PAGE
// ══════════════════════════════════════════════

export function SensorsPage({ dams, onSelect }) {
  return (
    <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:14 }}>
      {dams.map(d => {
        const color = rc(d.risk);
        const s     = d.sensors || {};
        return (
          <div key={d.id} className="glass" style={{ padding:18, cursor:"pointer" }} onClick={()=>onSelect(d.id)}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:10 }}>
              <div>
                <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", letterSpacing:1 }}>{d.id}</div>
                <div style={{ fontFamily:"var(--fb)", fontWeight:700, fontSize:11.5, color:"var(--bright)", lineHeight:1.3, marginTop:2 }}>{d.name}</div>
                <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", marginTop:1 }}>{d.region}</div>
              </div>
              <div style={{ display:"flex", flexDirection:"column", alignItems:"flex-end", gap:4 }}>
                <div style={{ width:8,height:8,borderRadius:"50%",background:color,boxShadow:`0 0 7px ${color}`,animation:"think 2s infinite" }}/>
                <span className={`pill ${pc(d.risk)}`} style={{fontSize:7.5,padding:"1px 5px"}}>{d.risk}</span>
              </div>
            </div>

            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:6, marginBottom:10 }}>
              {[
                {l:"LEVEL",   v:`${d.fill.toFixed(1)}%`,       c:color},
                {l:"FLOW IN", v:`${s.flow_in||0} m³/s`,        c:"var(--aqua)"},
                {l:"PRESS",   v:`${s.pressure||0} MPa`,        c:"var(--amber)"},
                {l:"SEISMIC", v:`${s.seismic||0} g`,           c:s.seismic>0.3?"#ff8c00":"var(--safe)"},
                {l:"RAIN",    v:`${s.rainfall||0} mm/h`,       c:"#a78bfa"},
                {l:"TEMP",    v:`${s.temperature||0}°C`,       c:"var(--text)"},
              ].map(m => (
                <div key={m.l} style={{ background:"rgba(0,0,0,.3)", borderRadius:4, padding:"6px 8px" }}>
                  <div style={{ fontFamily:"var(--fm)", fontSize:7, color:"var(--muted)", letterSpacing:.5 }}>{m.l}</div>
                  <div style={{ fontFamily:"var(--fh)", fontSize:12, color:m.c, fontWeight:700, marginTop:2 }}>{m.v}</div>
                </div>
              ))}
            </div>

            <div style={{ height:4, background:"rgba(0,0,0,.5)", borderRadius:2, overflow:"hidden" }}>
              <div style={{ height:"100%", width:`${d.fill}%`,
                background:`linear-gradient(90deg,${color}88,${color})`,
                borderRadius:2, transition:"width 1s" }}/>
            </div>
            <div style={{ display:"flex", justifyContent:"space-between", marginTop:7, alignItems:"center" }}>
              <span style={{ fontFamily:"var(--fm)", fontSize:7.5, color:"var(--muted)" }}>
                Gates: {d.gates?.filter(g=>g.open).length||0}/{d.gates?.length||2} OPEN
              </span>
              <span style={{ fontFamily:"var(--fm)", fontSize:7.5, color:"var(--muted)" }}>
                {(d.capacity/1000).toFixed(2)}×10⁶ m³
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}


// ══════════════════════════════════════════════
// MODEL PAGE (LSTM details)
// ══════════════════════════════════════════════

export function ModelPage({ dams }) {
  const lossData = Array.from({length:120},(_,i)=>({
    epoch: i+1,
    train: +(0.82*Math.exp(-i/18)+0.0022+Math.random()*.003).toFixed(5),
    val:   +(0.88*Math.exp(-i/20)+0.0023+Math.random()*.004).toFixed(5),
  }));

  return (
    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16 }}>
      {/* Architecture */}
      <div className="glass" style={{ padding:24 }}>
        <SectionLabel badge="v2.1">LSTM Architecture</SectionLabel>
        <div style={{ marginBottom:20 }}>
          {[
            {n:"INPUT LAYER",   d:"7 features × 48 timesteps",           c:"var(--muted)",  nodes:7},
            {n:"LSTM LAYER 1",  d:"128 units · tanh · dropout 0.2",      c:"var(--aqua)",   nodes:8},
            {n:"LSTM LAYER 2",  d:"128 units · tanh · dropout 0.2",      c:"var(--aqua2)",  nodes:8},
            {n:"ATTENTION",     d:"Scaled dot-product · 8 heads",        c:"#a855f7",       nodes:6},
            {n:"DENSE 64",      d:"ReLU · LayerNorm",                    c:"var(--amber)",  nodes:5},
            {n:"OUTPUT HEAD",   d:"24 timesteps · mean prediction",      c:"var(--safe)",   nodes:4},
            {n:"UNCERTAINTY",   d:"24 timesteps · variance (Softplus)",  c:"var(--plasma)", nodes:4},
          ].map((l,i)=>(
            <div key={l.n} style={{ display:"flex", alignItems:"center", gap:8, padding:"7px 0",
              borderBottom:"1px solid rgba(0,212,255,.06)" }}>
              <div style={{ display:"flex", gap:2.5, width:70, alignItems:"center" }}>
                {Array.from({length:Math.min(l.nodes,7)}).map((_,j)=>(
                  <div key={j} style={{ width:7,height:7,borderRadius:"50%",background:l.c,opacity:.5+j*.07,boxShadow:`0 0 3px ${l.c}` }}/>
                ))}
              </div>
              <div style={{ flex:1, height:.5, background:`linear-gradient(90deg,${l.c},transparent)` }}/>
              <div>
                <div style={{ fontFamily:"var(--fm)", fontSize:9.5, color:l.c, letterSpacing:.5 }}>{l.n}</div>
                <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", marginTop:1 }}>{l.d}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ background:"rgba(0,0,0,.3)", border:"1px solid rgba(0,212,255,.07)", borderRadius:6, padding:14 }}>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:10 }}>
            {[["PARAMS","142K"],["LOOKBACK","48h"],["HORIZON","24h"],["EPOCHS","120"],["VAL LOSS","0.0023"],["ACCURACY","97.4%"]].map(([k,v])=>(
              <div key={k}>
                <div style={{ fontFamily:"var(--fm)", fontSize:7.5, color:"var(--muted)", letterSpacing:1, marginBottom:3 }}>{k}</div>
                <div style={{ fontFamily:"var(--fh)", fontSize:18, color:"var(--aqua)", fontWeight:700 }}>{v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Loss curve */}
      <div className="glass" style={{ padding:24 }}>
        <SectionLabel badge="TRAINING">Loss Curve</SectionLabel>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={lossData} margin={{top:5,right:15,bottom:5,left:0}}>
            <CartesianGrid stroke="rgba(0,212,255,.05)" strokeDasharray="2 4"/>
            <XAxis dataKey="epoch" stroke="var(--muted)" tick={{fontSize:8,fontFamily:"JetBrains Mono",fill:"var(--muted)"}} interval={19}
              label={{value:"EPOCH",fill:"var(--muted)",fontSize:8,position:"insideBottomRight",offset:-4}}/>
            <YAxis stroke="var(--muted)" tick={{fontSize:8,fontFamily:"JetBrains Mono",fill:"var(--muted)"}}/>
            <Tooltip content={<ChartTip/>}/>
            <Line type="monotone" dataKey="train" stroke="var(--aqua)"  strokeWidth={1.5} dot={false} name="Train Loss"/>
            <Line type="monotone" dataKey="val"   stroke="var(--amber)" strokeWidth={1.5} dot={false} name="Val Loss" strokeDasharray="4 2"/>
          </LineChart>
        </ResponsiveContainer>

        {/* Metrics table */}
        <div style={{ marginTop:18 }}>
          <SectionLabel badge="TEST SET">Performance Metrics</SectionLabel>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(2,1fr)", gap:8 }}>
            {[
              ["MAE",       "0.48%",  "var(--safe)"],
              ["RMSE",      "0.61%",  "var(--safe)"],
              ["R²",        "0.9923", "var(--aqua)"],
              ["MAPE",      "0.72%",  "var(--aqua)"],
              ["F1 Flood",  "0.961",  "#a855f7"],
              ["Precision", "94.8%",  "#a855f7"],
            ].map(([k,v,c])=>(
              <div key={k} style={{ background:"rgba(0,0,0,.3)", border:"1px solid rgba(0,212,255,.06)", borderRadius:4, padding:"8px 12px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <span style={{ fontFamily:"var(--fm)", fontSize:9.5, color:"var(--muted)" }}>{k}</span>
                <span style={{ fontFamily:"var(--fh)", fontSize:14, color:c, fontWeight:700 }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Features importance */}
      <div className="glass" style={{ padding:24, gridColumn:"1/-1" }}>
        <SectionLabel badge="SHAPLEY">Feature Importance</SectionLabel>
        <div style={{ display:"flex", gap:10, flexWrap:"wrap" }}>
          {[
            {f:"Water Level",   i:0.38, c:"var(--aqua)"},
            {f:"Rainfall",      i:0.24, c:"#a855f7"},
            {f:"Flow Rate In",  i:0.18, c:"var(--safe)"},
            {f:"Flow Rate Out", i:0.10, c:"var(--amber)"},
            {f:"Pressure",      i:0.06, c:"#ff8c00"},
            {f:"Temperature",   i:0.03, c:"var(--text)"},
            {f:"Seismic",       i:0.01, c:"var(--muted)"},
          ].map(m => (
            <div key={m.f} style={{ flex:1, minWidth:120, background:"rgba(0,0,0,.3)", borderRadius:6, padding:"12px 14px", border:"1px solid rgba(0,212,255,.06)" }}>
              <div style={{ fontFamily:"var(--fm)", fontSize:9, color:"var(--muted)", marginBottom:8 }}>{m.f}</div>
              <div style={{ fontFamily:"var(--fh)", fontSize:20, color:m.c, fontWeight:700, marginBottom:8 }}>{(m.i*100).toFixed(0)}%</div>
              <div style={{ height:4, background:"rgba(0,0,0,.4)", borderRadius:2 }}>
                <div style={{ height:"100%", width:`${m.i*100}%`, background:m.c, borderRadius:2, boxShadow:`0 0 6px ${m.c}` }}/>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
