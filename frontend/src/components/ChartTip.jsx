import React from "react";

export function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "rgba(4,22,40,.97)", border: "1px solid rgba(0,212,255,.2)",
      borderRadius: 6, padding: "8px 12px", fontFamily: "var(--fm)", fontSize: 10,
    }}>
      <div style={{ color:"var(--muted)", marginBottom:5, letterSpacing:.5 }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ color: p.color || "var(--aqua)", marginBottom:2 }}>
          {p.name}: <strong>{typeof p.value === "number" ? p.value.toFixed(2) : p.value}</strong>
        </div>
      ))}
    </div>
  );
}

export function SectionLabel({ icon: Icon, children, badge, color = "var(--aqua)" }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14 }}>
      <span style={{ width:6, height:6, borderRadius:"50%", background:color, boxShadow:`0 0 6px ${color}`, flexShrink:0 }}/>
      {Icon && <Icon size={13} color={color}/>}
      <span style={{ fontFamily:"var(--fh)", fontSize:9, color, letterSpacing:2, textTransform:"uppercase" }}>
        {children}
      </span>
      {badge && (
        <span style={{ fontFamily:"var(--fm)", fontSize:8, color:"var(--muted)", background:"rgba(58,90,122,.3)", padding:"1px 6px", borderRadius:2, letterSpacing:1 }}>
          {badge}
        </span>
      )}
    </div>
  );
}
