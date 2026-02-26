import { useState, useEffect, useMemo } from "react";
import { useHydraWS } from "./hooks/useHydraWS.js";
import AgentPage from "./pages/AgentPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import { NetworkPage, ForecastPage, SensorsPage, ModelPage } from "./pages/OtherPages.jsx";

// ──────────────────────────────────────────────
//  FALLBACK DATA (when WS not connected)
// ──────────────────────────────────────────────
const FALLBACK_DAMS = [
  {id:"D1",name:"Bin El Ouidane",region:"Beni-Mellal",capacity:1384,fill:89,risk:"CRITICAL",color:"#ff2055",gates:[{id:"G1",open:false},{id:"G2",open:false}],sensors:{flow_in:280,flow_out:120,rainfall:18,pressure:3.72,temperature:16,seismic:.08},history:[],forecast:[],max_outflow:320},
  {id:"D2",name:"Al Wahda",region:"Ouazzane",capacity:3793,fill:82,risk:"HIGH",color:"#ff8c00",gates:[{id:"G1",open:false},{id:"G2",open:false}],sensors:{flow_in:510,flow_out:210,rainfall:14,pressure:3.45,temperature:17,seismic:.05},history:[],forecast:[],max_outflow:580},
  {id:"D3",name:"Oued Makhazine",region:"Larache",capacity:718,fill:44,risk:"SAFE",color:"#00ff9d",gates:[{id:"G1",open:false},{id:"G2",open:false}],sensors:{flow_in:180,flow_out:95,rainfall:7,pressure:2.05,temperature:19,seismic:.02},history:[],forecast:[],max_outflow:210},
  {id:"D4",name:"Hassan II",region:"Midelt",capacity:403,fill:51,risk:"SAFE",color:"#00ff9d",gates:[{id:"G1",open:false},{id:"G2",open:false}],sensors:{flow_in:120,flow_out:68,rainfall:4,pressure:2.22,temperature:14,seismic:.03},history:[],forecast:[],max_outflow:160},
  {id:"D5",name:"Mansour Eddahbi",region:"Ouarzazate",capacity:560,fill:38,risk:"SAFE",color:"#00ff9d",gates:[{id:"G1",open:false},{id:"G2",open:false}],sensors:{flow_in:145,flow_out:70,rainfall:3,pressure:1.85,temperature:22,seismic:.01},history:[],forecast:[],max_outflow:200},
  {id:"D6",name:"Idriss I",region:"Fès",capacity:1186,fill:74,risk:"WATCH",color:"#ffb300",gates:[{id:"G1",open:false},{id:"G2",open:false}],sensors:{flow_in:280,flow_out:130,rainfall:12,pressure:2.98,temperature:15,seismic:.04},history:[],forecast:[],max_outflow:290},
  {id:"D7",name:"Mohamed V",region:"Nador",capacity:727,fill:67,risk:"WATCH",color:"#ffb300",gates:[{id:"G1",open:false},{id:"G2",open:false}],sensors:{flow_in:195,flow_out:110,rainfall:9,pressure:2.75,temperature:16,seismic:.03},history:[],forecast:[],max_outflow:190},
  {id:"D8",name:"Allal Al Fassi",region:"Sefrou",capacity:63,fill:29,risk:"SAFE",color:"#00ff9d",gates:[{id:"G1",open:false},{id:"G2",open:false}],sensors:{flow_in:55,flow_out:30,rainfall:2,pressure:1.45,temperature:15,seismic:.01},history:[],forecast:[],max_outflow:80},
];

const FALLBACK_CONNECTIONS = [
  {from:"D1",to:"D3",label:"Canal-A",max_flow:320},
  {from:"D1",to:"D5",label:"Canal-B",max_flow:280},
  {from:"D2",to:"D3",label:"Canal-C",max_flow:450},
  {from:"D2",to:"D4",label:"Canal-D",max_flow:390},
  {from:"D6",to:"D7",label:"Canal-E",max_flow:260},
  {from:"D6",to:"D8",label:"Canal-F",max_flow:150},
  {from:"D7",to:"D4",label:"Canal-G",max_flow:210},
];

// ──────────────────────────────────────────────
//  LOCAL SIMULATION (used when backend offline)
// ──────────────────────────────────────────────
function useLocalSim(enabled) {
  const [dams, setDams] = useState(FALLBACK_DAMS.map(d => ({
    ...d,
    history:  Array.from({length:48},(_,i)=>({t:`${String(i%24).padStart(2,"0")}:00`,v:+(d.fill+(Math.random()-.46)*(i*.1)).toFixed(2)})),
    forecast: Array.from({length:24},(_,j)=>{ let v=d.fill+(j*(d.fill>80?.5:.1)); return {h:`+${j+1}h`,predicted:+Math.min(100,v).toFixed(2),upper:+Math.min(100,v+3).toFixed(2),lower:+Math.max(0,v-3).toFixed(2)}; }),
  })));
  const [agent, setAgent] = useState({ enabled:true, thinking:false, actions:[
    {id:1,type:"scan",title:"HYDRA Agent Initialized",desc:"8 dams loaded. Monitoring active.",timestamp:"00:00:00",reasons:[]},
  ], transfers:[] });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      setTick(t => t+1);
      setDams(prev => prev.map(d => ({
        ...d,
        fill: +Math.max(10,Math.min(99.9,d.fill+(Math.random()-.46)*.15)).toFixed(2),
      })));
    }, 1200);
    return () => clearInterval(id);
  }, [enabled]);

  // Simulate agent decisions every 8s
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      const crit = dams.filter(d=>d.fill>85);
      if (crit.length > 0) {
        const d = crit[0];
        setAgent(prev => ({
          ...prev,
          thinking: true,
          actions: [{
            id: Date.now(), type:"predict", title:`LSTM Alert — ${d.name}`,
            desc:`Fill at ${d.fill.toFixed(1)}%. Model predicts continued rise. Evaluating transfer targets.`,
            timestamp: new Date().toLocaleTimeString("fr",{hour:"2-digit",minute:"2-digit",second:"2-digit"}),
            reasons:[`Current fill: ${d.fill.toFixed(1)}%`,`Risk level: CRITICAL`,"Scanning canal network for targets..."],
          }, ...prev.actions].slice(0,50),
        }));
        setTimeout(() => setAgent(prev=>({...prev,thinking:false})), 1500);
      }
    }, 8000);
    return () => clearInterval(id);
  }, [dams, enabled]);

  return { dams, agent, tick, connections:FALLBACK_CONNECTIONS };
}

// ──────────────────────────────────────────────
//  TABS CONFIG
// ──────────────────────────────────────────────
const TABS = [
  { id:"agent",     label:"AI AGENT" },
  { id:"dashboard", label:"DASHBOARD" },
  { id:"network",   label:"NETWORK" },
  { id:"forecast",  label:"FORECAST" },
  { id:"sensors",   label:"SENSORS" },
  { id:"model",     label:"AI MODEL" },
];

// ──────────────────────────────────────────────
//  APP
// ──────────────────────────────────────────────
export default function App() {
  const { state, connected, send } = useHydraWS();
  const localSim = useLocalSim(!connected);

  const dams        = connected ? (state?.dams        || FALLBACK_DAMS)        : localSim.dams;
  const agent       = connected ? (state?.agent       || {})                   : localSim.agent;
  const connections = connected ? (state?.connections || FALLBACK_CONNECTIONS) : localSim.connections;
  const tick        = connected ? (state?.tick        || 0)                    : localSim.tick;

  const [tab,         setTab]         = useState("agent");
  const [selectedDam, setSelectedDam] = useState("D1");
  const [clock,       setClock]       = useState(new Date().toLocaleTimeString("fr",{hour:"2-digit",minute:"2-digit",second:"2-digit"}));

  useEffect(() => {
    const id = setInterval(() => setClock(new Date().toLocaleTimeString("fr",{hour:"2-digit",minute:"2-digit",second:"2-digit"})), 1000);
    return () => clearInterval(id);
  }, []);

  const criticalCount = dams.filter(d=>d.risk==="CRITICAL"||d.risk==="HIGH").length;
  const transfers     = agent?.transfers || [];

  const handleSend = (msg) => {
    if (connected) send(msg);
    // Also handle locally if needed
  };

  return (
    <div style={{ minHeight:"100vh", display:"flex", flexDirection:"column", background:"var(--void)" }}>

      {/* ══ HEADER ══ */}
      <header style={{
        background:"linear-gradient(180deg,rgba(0,10,20,.98),rgba(2,13,26,.96))",
        borderBottom:"1px solid rgba(0,212,255,.1)",
        padding:"0 24px", display:"flex", alignItems:"center",
        height:60, position:"sticky", top:0, zIndex:200,
        backdropFilter:"blur(20px)",
      }}>
        {/* Logo */}
        <div style={{ display:"flex", alignItems:"center", gap:13, marginRight:36, minWidth:200 }}>
          <svg width="34" height="34" viewBox="0 0 40 40" style={{ filter:"drop-shadow(0 0 10px rgba(0,212,255,.45))" }}>
            <polygon points="20,3 37,33 3,33" fill="none" stroke="url(#lgrad)" strokeWidth="1.5"/>
            <polygon points="20,10 31,29 9,29" fill="rgba(0,212,255,.06)" stroke="rgba(0,212,255,.28)" strokeWidth=".7"/>
            <circle cx="20" cy="24" r="3.5" fill="var(--aqua)" style={{filter:"drop-shadow(0 0 7px var(--aqua))"}}/>
            <defs>
              <linearGradient id="lgrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%"   stopColor="#00d4ff"/>
                <stop offset="100%" stopColor="#00ffea"/>
              </linearGradient>
            </defs>
          </svg>
          <div>
            <div className="shimmer-text" style={{ fontFamily:"var(--fh)", fontWeight:900, fontSize:20, letterSpacing:4, lineHeight:1 }}>
              HYDRANET
            </div>
            <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", letterSpacing:2.5, marginTop:2 }}>
              AI DAM INTELLIGENCE · v3.0
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav style={{ display:"flex", gap:2, flex:1 }}>
          {TABS.map(t => (
            <button key={t.id} className={`nav-btn ${tab===t.id?"active":"inactive"}`} onClick={()=>setTab(t.id)}>
              {t.label}
              {t.id==="agent" && criticalCount>0 && (
                <span style={{ background:"#ff2055", color:"#fff", borderRadius:"50%", width:15, height:15,
                  display:"flex", alignItems:"center", justifyContent:"center",
                  fontSize:8, fontFamily:"var(--fm)", animation:"blink2 1s step-end infinite" }}>
                  {criticalCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* Right status */}
        <div style={{ display:"flex", alignItems:"center", gap:16 }}>
          {/* Agent toggle indicator */}
          <div style={{ display:"flex", alignItems:"center", gap:6 }}>
            <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", letterSpacing:1 }}>AGENT</div>
            <div style={{ width:36,height:18,borderRadius:9,
              background:agent?.enabled?"rgba(0,212,255,.1)":"rgba(58,90,122,.15)",
              border:`1px solid ${agent?.enabled?"rgba(0,212,255,.35)":"rgba(58,90,122,.25)"}`,
              position:"relative",
            }}>
              <div style={{ position:"absolute",top:3,width:12,height:12,borderRadius:"50%",
                background:agent?.enabled?"var(--aqua)":"var(--muted)",
                left:agent?.enabled?20:3, transition:"all .3s",
                boxShadow:agent?.enabled?"0 0 7px var(--aqua)":"none",
              }}/>
            </div>
          </div>

          {agent?.thinking && (
            <div style={{ display:"flex", alignItems:"center", gap:5 }}>
              <div style={{ width:16,height:16,borderRadius:"50%",border:"2px solid rgba(0,212,255,.2)",
                borderTopColor:"var(--aqua)",animation:"rot 1s linear infinite" }}/>
              <span style={{ fontFamily:"var(--fm)", fontSize:9, color:"var(--aqua)" }}>REASONING</span>
            </div>
          )}

          {criticalCount>0 && (
            <div style={{ fontFamily:"var(--fm)", fontSize:9, color:"#ff2055", animation:"blink2 1.2s step-end infinite", display:"flex", alignItems:"center", gap:4 }}>
              <span>⚠</span> {criticalCount} CRITICAL
            </div>
          )}

          {transfers.length>0 && (
            <span style={{ fontFamily:"var(--fm)", fontSize:9, color:"var(--plasma)", animation:"think 1s infinite" }}>
              ↕ {transfers.length} TRANSFER{transfers.length>1?"S":""}
            </span>
          )}

          <div style={{ display:"flex", alignItems:"center", gap:6 }}>
            <div style={{ width:7,height:7,borderRadius:"50%",
              background:connected?"var(--safe)":"#ff8c00",
              boxShadow:`0 0 7px ${connected?"var(--safe)":"#ff8c00"}`,
              animation:connected?"think 3s infinite":"think 1s infinite",
            }}/>
            <span style={{ fontFamily:"var(--fm)", fontSize:9, color:"var(--muted)" }}>{connected?"LIVE":"LOCAL SIM"}</span>
          </div>

          <div style={{ fontFamily:"var(--fm)", fontSize:9, color:"var(--muted)",
            borderLeft:"1px solid rgba(0,212,255,.08)", paddingLeft:12 }}>
            <div style={{ color:"var(--text)" }}>{clock}</div>
            <div>MOROCCO UTC+1</div>
          </div>
        </div>
      </header>

      {/* ══ TRANSFER BANNER ══ */}
      {transfers.length>0 && (
        <div style={{
          background:"rgba(0,212,255,.04)", borderBottom:"1px solid rgba(0,212,255,.12)",
          padding:"6px 24px", display:"flex", alignItems:"center", gap:14,
          animation:"shimmer 3s linear infinite", backgroundSize:"200% auto",
        }}>
          <div style={{ display:"flex", alignItems:"center", gap:6, flexShrink:0 }}>
            <div style={{ width:7,height:7,borderRadius:"50%",background:"var(--aqua)",animation:"think .8s infinite" }}/>
            <span style={{ fontFamily:"var(--fm)", fontSize:9.5, color:"var(--aqua)", letterSpacing:.5 }}>
              AGENT ACTIVE TRANSFERS ({transfers.length})
            </span>
          </div>
          <div style={{ display:"flex", gap:14, flexWrap:"wrap" }}>
            {transfers.map(t => {
              const src=dams.find(d=>d.id===t.from_dam), tgt=dams.find(d=>d.id===t.to_dam);
              return (
                <span key={t.id} style={{ fontFamily:"var(--fm)", fontSize:9 }}>
                  <span style={{ color:"#ff2055" }}>{src?.name||t.from_dam}</span>
                  <span style={{ color:"var(--muted)" }}> → </span>
                  <span style={{ color:"#00ff9d" }}>{tgt?.name||t.to_dam}</span>
                  <span style={{ color:"var(--muted)" }}> · {t.rate_m3s?.toFixed(0)} m³/s · {(t.transferred||0).toFixed(3)} Mm³</span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* ══ CONTENT ══ */}
      <main style={{ flex:1, padding:"18px 24px", maxWidth:1800, margin:"0 auto", width:"100%" }}>
        {tab==="agent"     && <AgentPage     dams={dams} agent={agent} connections={connections} selectedDam={selectedDam} onSelect={setSelectedDam} onSend={handleSend}/>}
        {tab==="dashboard" && <DashboardPage dams={dams} agent={agent} selectedDam={selectedDam} onSelect={setSelectedDam}/>}
        {tab==="network"   && <NetworkPage   dams={dams} agent={agent} connections={connections} selectedDam={selectedDam} onSelect={setSelectedDam} onSend={handleSend}/>}
        {tab==="forecast"  && <ForecastPage  dams={dams} agent={agent} onSelect={(id)=>{setSelectedDam(id);setTab("dashboard")}}/>}
        {tab==="sensors"   && <SensorsPage   dams={dams} onSelect={(id)=>{setSelectedDam(id);setTab("dashboard")}}/>}
        {tab==="model"     && <ModelPage     dams={dams}/>}
      </main>

      {/* ══ FOOTER ══ */}
      <footer style={{
        borderTop:"1px solid rgba(0,212,255,.07)",
        background:"rgba(1,8,16,.98)",
        padding:"7px 24px",
        display:"flex", alignItems:"center", justifyContent:"space-between",
      }}>
        <div style={{ display:"flex", gap:22, alignItems:"center" }}>
          <span style={{ fontFamily:"var(--fh)", fontSize:8.5, color:"var(--aqua)", letterSpacing:2 }}>◈ HYDRANET v3.0</span>
          <span style={{ fontFamily:"var(--fm)", fontSize:8.5, color:"var(--muted)" }}>
            LSTM: ACTIVE · 8 DAMS · 7 CANALS
          </span>
          <span style={{ fontFamily:"var(--fm)", fontSize:8.5, color:agent?.enabled?"var(--safe)":"var(--muted)" }}>
            AGENT: {agent?.enabled?"AUTONOMOUS":"STANDBY"}
          </span>
        </div>
        <div style={{ display:"flex", gap:14, alignItems:"center" }}>
          {transfers.length>0 && (
            <span style={{ fontFamily:"var(--fm)", fontSize:8.5, color:"var(--plasma)", animation:"think 1s infinite" }}>
              {transfers.length} ACTIVE TRANSFER{transfers.length>1?"S":""}
            </span>
          )}
          <span style={{ fontFamily:"var(--fm)", fontSize:8.5, color:"var(--muted)" }}>TICK #{tick}</span>
          <div style={{ display:"flex", gap:4, alignItems:"center" }}>
            <div style={{ width:5,height:5,borderRadius:"50%",background:"var(--safe)",boxShadow:"0 0 5px var(--safe)" }}/>
            <span style={{ fontFamily:"var(--fm)", fontSize:8.5, color:"var(--muted)" }}>SYSTEMS NOMINAL</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
