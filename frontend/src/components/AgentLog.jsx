import React from "react";

const TYPE_CFG = {
  predict:  { label:"PREDICT",  cls:"act-predict",  color:"#a855f7" },
  open:     { label:"OPEN",     cls:"act-open",     color:"var(--plasma)" },
  close:    { label:"CLOSE",    cls:"act-close",    color:"var(--muted)" },
  transfer: { label:"TRANSFER", cls:"act-transfer", color:"var(--aqua)" },
  alert:    { label:"ALERT",    cls:"act-alert",    color:"var(--crimson)" },
  complete: { label:"DONE",     cls:"act-complete", color:"var(--safe)" },
  scan:     { label:"SCAN",     cls:"act-scan",     color:"var(--aqua3)" },
};

export default function AgentLog({ actions }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:6, overflowY:"auto" }}>
      {(actions || []).map((a, i) => {
        const cfg = TYPE_CFG[a.type] || TYPE_CFG.scan;
        return (
          <div key={a.id || i} className={`agent-action ${cfg.cls}`} style={{ animationDelay:`${i*.04}s` }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:4 }}>
              <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                <span style={{ fontFamily:"var(--fm)", fontSize:8, color:cfg.color, letterSpacing:.5, fontWeight:600 }}>
                  [{cfg.label}]
                </span>
                <span style={{ fontFamily:"var(--fb)", fontWeight:700, fontSize:11, color:"var(--bright)" }}>
                  {a.title}
                </span>
              </div>
              <span style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", whiteSpace:"nowrap", marginLeft:8 }}>
                {a.timestamp}
              </span>
            </div>
            <p style={{ fontFamily:"var(--fm)", fontSize:9.5, color:"var(--text)", lineHeight:1.55 }}>
              {a.desc}
            </p>
            {a.reasons?.length > 0 && (
              <div style={{ marginTop:6, paddingTop:6, borderTop:"1px solid rgba(0,212,255,.07)" }}>
                {a.reasons.map((r, j) => (
                  <div key={j} style={{ display:"flex", gap:5, marginBottom:2 }}>
                    <span style={{ color:"var(--aqua3)", fontSize:9, fontFamily:"var(--fm)", flexShrink:0 }}>→</span>
                    <span style={{ color:"var(--muted)", fontSize:9, fontFamily:"var(--fm)", lineHeight:1.4 }}>{r}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {(!actions || actions.length === 0) && (
        <div style={{ textAlign:"center", padding:"30px 20px", color:"var(--muted)", fontFamily:"var(--fm)", fontSize:11 }}>
          Agent log empty
        </div>
      )}
    </div>
  );
}
