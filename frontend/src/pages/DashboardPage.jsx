import React from "react";
import {
  AreaChart, Area, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine
} from "recharts";
import { ChartTip, SectionLabel } from "../components/ChartTip.jsx";

const rc = r => ({ CRITICAL:"#ff2055",HIGH:"#ff8c00",WATCH:"#ffb300",SAFE:"#00ff9d" }[r]||"#00ff9d");
const pc = r => ({ CRITICAL:"pill-critical",HIGH:"pill-high",WATCH:"pill-watch",SAFE:"pill-safe" }[r]||"pill-safe");

export default function DashboardPage({ dams, selectedDam, onSelect, agent }) {
  const sel       = dams.find(d => d.id === selectedDam) || dams[0];
  const transfers = agent?.transfers || [];
  const isSrc     = transfers.some(t => t.from_dam === sel?.id);
  const isTgt     = transfers.some(t => t.to_dam   === sel?.id);
  const riskColor = rc(sel?.risk);
  const maxPred   = sel?.forecast ? Math.max(...sel.forecast.map(f => f.predicted)) : sel?.fill;

  return (
    <div style={{ display:"grid", gridTemplateColumns:"260px 1fr 280px", gap:16 }}>

      {/* ── LEFT: Dam selector ── */}
      <div className="glass" style={{ padding:16, maxHeight:"calc(100vh - 200px)", overflowY:"auto" }}>
        <SectionLabel>Select Dam</SectionLabel>
        {dams.map(d => {
          const color = rc(d.risk);
          return (
            <div key={d.id} onClick={() => onSelect(d.id)} style={{
              display:"flex", alignItems:"center", gap:10, padding:"10px 12px",
              borderRadius:6, cursor:"pointer", marginBottom:5,
              background: selectedDam===d.id?"rgba(0,212,255,.07)":"transparent",
              border:`1px solid ${selectedDam===d.id?"rgba(0,212,255,.28)":"transparent"}`,
              transition:"all .2s",
            }}>
              {/* Donut */}
              <div style={{
                width:34, height:34, borderRadius:"50%", flexShrink:0,
                background: `conic-gradient(${color} ${d.fill}%, rgba(58,90,122,.2) 0)`,
                display:"flex", alignItems:"center", justifyContent:"center",
              }}>
                <div style={{ width:24,height:24,borderRadius:"50%",background:"var(--deep)",
                  display:"flex",alignItems:"center",justifyContent:"center" }}>
                  <span style={{ fontFamily:"var(--fh)", fontSize:8, color }}>{d.fill.toFixed(0)}</span>
                </div>
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontFamily:"var(--fb)", fontWeight:700, fontSize:11, color:"var(--bright)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{d.name}</div>
                <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)" }}>{d.region}</div>
              </div>
              <span className={`pill ${pc(d.risk)}`} style={{fontSize:7,padding:"1px 5px"}}>{d.risk}</span>
            </div>
          );
        })}
      </div>

      {/* ── CENTER ── */}
      {sel && (
        <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
          {/* Header card */}
          <div className="glass" style={{ padding:24 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
              <div>
                <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", letterSpacing:2, marginBottom:6 }}>{sel.id} · {sel.region}</div>
                <div style={{ fontFamily:"var(--fh)", fontWeight:900, fontSize:26, color:"var(--bright)", letterSpacing:2, lineHeight:1 }}>{sel.name}</div>
                <div style={{ fontFamily:"var(--fm)", fontSize:9, color:"var(--muted)", marginTop:5 }}>
                  Capacity: {sel.capacity?.toLocaleString()} Mm³ · Max outflow: {sel.max_outflow} m³/s
                </div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontFamily:"var(--fh)", fontSize:50, fontWeight:900, color:riskColor, lineHeight:1,
                  textShadow:`0 0 30px ${riskColor}` }}>
                  {sel.fill?.toFixed(1)}<span style={{fontSize:18}}>%</span>
                </div>
                <div style={{ display:"flex", justifyContent:"flex-end", gap:6, marginTop:8 }}>
                  <span className={`pill ${pc(sel.risk)}`}>{sel.risk}</span>
                  {isSrc && <span className="pill pill-transfer">DRAINING</span>}
                  {isTgt && <span className="pill pill-safe">RECEIVING</span>}
                </div>
              </div>
            </div>

            {/* Fill bar */}
            <div style={{ marginTop:20 }}>
              <div style={{ height:18, background:"rgba(0,0,0,.4)", borderRadius:3, overflow:"hidden",
                border:"1px solid rgba(0,212,255,.1)", position:"relative" }}>
                <div style={{
                  position:"absolute", top:0, left:0, bottom:0, width:`${sel.fill}%`,
                  background:`linear-gradient(90deg,${sel.fill>90?"#ff2055,#ff5040":sel.fill>82?"#ff8c00,#ffb300":"var(--aqua3),var(--aqua)"})`,
                  transition:"width 1.2s ease",
                }}>
                  <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(255,255,255,.12),transparent)"}}/>
                </div>
                {[75,83,90].map(th => (
                  <div key={th} style={{ position:"absolute",top:0,bottom:0,left:`${th}%`,width:1,
                    background:th===90?"#ff2055":th===83?"#ff8c00":"#ffb300",opacity:.5 }}/>
                ))}
              </div>
              <div style={{ display:"flex", justifyContent:"space-between", marginTop:2 }}>
                {[0,25,50,75,83,90,100].map(v => (
                  <span key={v} style={{ fontFamily:"var(--fm)", fontSize:7,
                    color: v>=90?"#ff2055":v>=83?"#ff8c00":v>=75?"#ffb300":"var(--muted)" }}>{v}%</span>
                ))}
              </div>
            </div>

            {/* Gates */}
            <div style={{ display:"flex", gap:10, marginTop:16, alignItems:"center", flexWrap:"wrap" }}>
              <span style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", letterSpacing:1 }}>GATES:</span>
              {sel.gates?.map((g,i) => (
                <div key={g.id} style={{
                  padding:"4px 12px", borderRadius:4,
                  background:g.open?"rgba(0,212,255,.07)":"rgba(58,90,122,.1)",
                  border:`1px solid ${g.open?"rgba(0,212,255,.28)":"rgba(58,90,122,.2)"}`,
                  display:"flex", alignItems:"center", gap:5,
                }}>
                  <div style={{ width:7,height:7,borderRadius:1,
                    background:g.open?"var(--aqua)":"var(--muted)",
                    boxShadow:g.open?"0 0 7px var(--aqua)":"none",transition:"all .5s" }}/>
                  <span style={{ fontFamily:"var(--fm)", fontSize:9, color:g.open?"var(--aqua)":"var(--muted)" }}>
                    {g.id} {g.open?"OPEN":"CLOSED"}
                  </span>
                </div>
              ))}
              {/* Sensor KPIs */}
              {sel.sensors && [
                {l:"Flow In",    v:`${sel.sensors.flow_in} m³/s`,    c:"var(--aqua)"},
                {l:"Pressure",   v:`${sel.sensors.pressure} MPa`,    c:"var(--amber)"},
                {l:"Rainfall",   v:`${sel.sensors.rainfall} mm/h`,   c:"#a78bfa"},
                {l:"Seismic",    v:`${sel.sensors.seismic} g`,       c:sel.sensors.seismic>0.3?"#ff8c00":"var(--safe)"},
              ].map(s => (
                <div key={s.l} style={{
                  padding:"4px 10px", borderRadius:4,
                  background:"rgba(0,0,0,.3)", border:"1px solid rgba(0,212,255,.07)",
                  display:"flex", flexDirection:"column",
                }}>
                  <span style={{ fontFamily:"var(--fm)", fontSize:7, color:"var(--muted)" }}>{s.l}</span>
                  <span style={{ fontFamily:"var(--fh)", fontSize:11, color:s.c }}>{s.v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* History chart */}
          <div className="glass" style={{ padding:20 }}>
            <SectionLabel badge="48H">Water Level History</SectionLabel>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={sel.history} margin={{top:5,right:10,bottom:0,left:0}}>
                <defs>
                  <linearGradient id="histFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={riskColor} stopOpacity={.3}/>
                    <stop offset="95%" stopColor={riskColor} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(0,212,255,.05)" strokeDasharray="2 4"/>
                <XAxis dataKey="t" stroke="var(--muted)" tick={{fontSize:8,fontFamily:"JetBrains Mono",fill:"var(--muted)"}} interval={7}/>
                <YAxis stroke="var(--muted)" tick={{fontSize:8,fontFamily:"JetBrains Mono",fill:"var(--muted)"}} domain={["auto","auto"]}/>
                <Tooltip content={<ChartTip/>}/>
                <ReferenceLine y={83} stroke="#ff8c00" strokeDasharray="3 2" strokeOpacity={.5}/>
                <ReferenceLine y={90} stroke="#ff2055" strokeDasharray="3 2" strokeOpacity={.5}/>
                <Area type="monotone" dataKey="v" stroke={riskColor} fill="url(#histFill)" strokeWidth={2} dot={false} name="Level %"/>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── RIGHT: Forecast + risk ── */}
      <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
        {sel && (
          <div className="glass" style={{ padding:20 }}>
            <SectionLabel badge="+24H" color="#a855f7">LSTM Forecast</SectionLabel>
            <ResponsiveContainer width="100%" height={210}>
              <AreaChart data={sel.forecast} margin={{top:5,right:5,bottom:0,left:0}}>
                <defs>
                  <linearGradient id="predFill2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#a855f7" stopOpacity={.3}/>
                    <stop offset="95%" stopColor="#a855f7" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(0,212,255,.05)" strokeDasharray="2 4"/>
                <XAxis dataKey="h" stroke="var(--muted)" tick={{fontSize:7,fontFamily:"JetBrains Mono",fill:"var(--muted)"}} interval={5}/>
                <YAxis stroke="var(--muted)" tick={{fontSize:7,fontFamily:"JetBrains Mono",fill:"var(--muted)"}} domain={["auto","auto"]}/>
                <Tooltip content={<ChartTip/>}/>
                <ReferenceLine y={90} stroke="#ff2055" strokeDasharray="2 2" strokeOpacity={.6}/>
                <ReferenceLine y={83} stroke="#ff8c00" strokeDasharray="2 2" strokeOpacity={.5}/>
                <Area type="monotone" dataKey="upper"     stroke="none"   fill="#a855f7" fillOpacity={.06}/>
                <Area type="monotone" dataKey="predicted" stroke="#a855f7" fill="url(#predFill2)" strokeWidth={2} dot={false} name="Predicted"/>
                <Area type="monotone" dataKey="lower"     stroke="none"   fill="var(--void)" fillOpacity={1}/>
              </AreaChart>
            </ResponsiveContainer>
            <div style={{ marginTop:8, display:"flex", justifyContent:"space-between", fontFamily:"var(--fm)", fontSize:8.5 }}>
              <span style={{ color:"var(--muted)" }}>Peak forecast:</span>
              <span style={{ color:maxPred>90?"#ff2055":maxPred>83?"#ff8c00":"#a855f7", fontWeight:700 }}>{maxPred?.toFixed(1)}%</span>
            </div>
          </div>
        )}

        {/* Risk summary for dangerous dams */}
        {dams.filter(d => d.risk==="CRITICAL"||d.risk==="HIGH").map(d => (
          <div key={d.id} className="glass" style={{ padding:16, border:`1px solid ${rc(d.risk)}33` }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
              <div>
                <div style={{ fontFamily:"var(--fb)", fontWeight:700, fontSize:11, color:"var(--bright)" }}>{d.name}</div>
                <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)" }}>{d.region}</div>
              </div>
              <span className={`pill ${pc(d.risk)}`} style={{fontSize:8}}>{d.risk}</span>
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <div style={{ flex:1, height:7, background:"rgba(0,0,0,.4)", borderRadius:2, overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${d.fill}%`,
                  background:`linear-gradient(90deg,${rc(d.risk)}99,${rc(d.risk)})`,
                  borderRadius:2, transition:"width 1s" }}/>
              </div>
              <span style={{ fontFamily:"var(--fh)", fontSize:13, color:rc(d.risk), minWidth:36 }}>{d.fill.toFixed(0)}%</span>
            </div>
            <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", marginTop:5 }}>
              Peak forecast: <span style={{color:rc(d.risk)}}>{Math.max(...(d.forecast?.map(f=>f.predicted)||[d.fill])).toFixed(1)}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
