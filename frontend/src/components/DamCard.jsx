import React from "react";

const riskColor = (risk) => ({
  CRITICAL: "#ff2055", HIGH: "#ff8c00", WATCH: "#ffb300", SAFE: "#00ff9d"
}[risk] || "#00ff9d");

const pillClass = (risk) => ({
  CRITICAL: "pill-critical", HIGH: "pill-high", WATCH: "pill-watch", SAFE: "pill-safe"
}[risk] || "pill-safe");

export default function DamCard({ dam, selected, onClick, isSource, isTarget }) {
  const fill  = Math.max(0, Math.min(100, dam.fill));
  const waterH = (fill / 100) * 64;
  const rc    = riskColor(dam.risk);
  const wc    = dam.risk === "CRITICAL" ? "rgba(255,32,85,.65)"
               : dam.risk === "HIGH"    ? "rgba(255,140,0,.55)"
               : "rgba(0,180,220,.6)";

  return (
    <div
      onClick={onClick}
      style={{
        cursor: "pointer",
        background: selected
          ? "linear-gradient(135deg,rgba(0,212,255,.1),rgba(0,212,255,.04))"
          : "linear-gradient(135deg,rgba(7,31,56,.95),rgba(4,22,40,.9))",
        border: `1px solid ${
          selected  ? "rgba(0,212,255,.55)"
          : isSource ? "rgba(255,32,85,.45)"
          : isTarget ? "rgba(0,255,157,.45)"
          : "rgba(0,212,255,.1)"
        }`,
        borderRadius: 10,
        padding: "14px 12px 10px",
        transition: "all .3s",
        position: "relative",
        overflow: "hidden",
        boxShadow: selected ? "0 0 28px rgba(0,212,255,.12)" : isSource ? "0 0 18px rgba(255,32,85,.08)" : "none",
      }}
    >
      {/* Top transfer beam */}
      {(isSource || isTarget) && (
        <div style={{
          position: "absolute", top: 0, left: 0, right: 0, height: 2,
          background: `linear-gradient(90deg,transparent,${isSource?"#ff2055":"#00ff9d"},transparent)`,
          animation: "shimmer 1.5s linear infinite", backgroundSize: "200% auto",
        }}/>
      )}

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom: 10 }}>
        <div>
          <div style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", letterSpacing:1.5, marginBottom:2 }}>{dam.id}</div>
          <div style={{ fontFamily:"var(--fb)", fontWeight:800, fontSize:11, color:"var(--bright)", lineHeight:1.25, maxWidth:80 }}>{dam.name}</div>
        </div>
        <div style={{ textAlign:"right" }}>
          <div style={{ fontFamily:"var(--fh)", fontSize:17, fontWeight:900, color:rc, lineHeight:1, textShadow:`0 0 12px ${rc}` }}>
            {fill.toFixed(0)}<span style={{fontSize:9}}>%</span>
          </div>
          {isSource && <div style={{fontSize:8,color:"#ff2055",fontFamily:"var(--fm)",marginTop:2,animation:"think 1s infinite"}}>DRAINING</div>}
          {isTarget && <div style={{fontSize:8,color:"#00ff9d",fontFamily:"var(--fm)",marginTop:2,animation:"think 1s infinite"}}>RECEIVING</div>}
        </div>
      </div>

      {/* SVG Dam */}
      <svg viewBox="0 0 120 80" style={{ width:"100%", height:76, display:"block", marginBottom:6 }}>
        {/* Walls */}
        <rect x="0"   y="14" width="10" height="60" rx="2" fill="rgba(2,13,26,.9)" stroke="rgba(0,212,255,.2)" strokeWidth=".6"/>
        <rect x="110" y="14" width="10" height="60" rx="2" fill="rgba(2,13,26,.9)" stroke="rgba(0,212,255,.2)" strokeWidth=".6"/>
        <rect x="0"   y="74" width="120" height="6" rx="1" fill="rgba(2,13,26,.95)" stroke="rgba(0,212,255,.18)" strokeWidth=".5"/>

        {/* Water clip */}
        <clipPath id={`cl-${dam.id}`}>
          <rect x="10" y={80 - waterH - 6} width="100" height={waterH + 6}/>
        </clipPath>

        {/* Water body */}
        <rect x="10" y={80 - waterH - 6} width="100" height={waterH + 6}
          fill={`${wc.replace(".6","").replace(".55","").replace(".65","")}22`}
          clipPath={`url(#cl-${dam.id})`}/>

        {/* Animated waves */}
        <g clipPath={`url(#cl-${dam.id})`}>
          <svg x="10" y={80 - waterH - 6} width="100" height="18" viewBox="0 0 100 18" preserveAspectRatio="none">
            <path fill={wc} opacity=".9">
              <animate attributeName="d"
                values="M0,9 C15,4 30,14 45,9 S70,4 85,9 S95,14 100,9 V18 H0Z;M0,12 C15,7 30,17 45,12 S70,7 85,12 V18 H0Z;M0,9 C15,4 30,14 45,9 S70,4 85,9 V18 H0Z"
                dur="2.8s" repeatCount="indefinite"/>
            </path>
          </svg>
        </g>

        {/* Level line */}
        <line x1="10" y1={80-waterH-6} x2="110" y2={80-waterH-6} stroke={rc} strokeWidth=".8" strokeOpacity=".6" strokeDasharray="3 2"/>

        {/* Thresholds */}
        <line x1="10" y1={80-0.83*64-6} x2="110" y2={80-0.83*64-6} stroke="#ff8c00" strokeWidth=".5" strokeOpacity=".35" strokeDasharray="2 3"/>
        <line x1="10" y1={80-0.90*64-6} x2="110" y2={80-0.90*64-6} stroke="#ff2055" strokeWidth=".5" strokeOpacity=".35" strokeDasharray="2 3"/>

        {/* Gates */}
        {dam.gates?.map((g, i) => (
          <g key={g.id}>
            <rect x={40+i*24} y="70" width="14" height="10" rx="1.5"
              fill="rgba(2,13,26,.9)"
              stroke={g.open ? "rgba(0,212,255,.5)" : "rgba(58,90,122,.3)"} strokeWidth=".8"/>
            {g.open && (
              <rect x={42+i*24} y="72" width="10" height="6" rx="1" fill="rgba(0,212,255,.2)"/>
            )}
            {g.open && (
              <line x1={47+i*24} y1="80" x2={47+i*24} y2="87"
                stroke="var(--aqua)" strokeWidth="1.5" strokeOpacity=".7">
                <animate attributeName="y2" values="80;90;80" dur="1.4s" repeatCount="indefinite"/>
              </line>
            )}
          </g>
        ))}

        {/* Critical pulse */}
        {dam.risk === "CRITICAL" && (
          <circle cx="60" cy={80-waterH-14} r="4" fill="none" stroke="#ff2055" strokeWidth=".8">
            <animate attributeName="r" values="3;9;3" dur="1.4s" repeatCount="indefinite"/>
            <animate attributeName="strokeOpacity" values="1;0;1" dur="1.4s" repeatCount="indefinite"/>
          </circle>
        )}
      </svg>

      {/* Footer */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <span style={{ fontFamily:"var(--fm)", fontSize:7.5, color:"var(--muted)" }}>
          {(dam.capacity/1000).toFixed(2)}×10⁶ m³
        </span>
        <span className={`pill ${pillClass(dam.risk)}`} style={{fontSize:7.5,padding:"1px 6px"}}>
          {dam.risk}
        </span>
      </div>
    </div>
  );
}
