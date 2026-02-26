import React from "react";

const POS = {
  D1:{x:190,y:280}, D2:{x:390,y:140}, D3:{x:90,y:155},
  D4:{x:340,y:320}, D5:{x:85,y:390},  D6:{x:540,y:195},
  D7:{x:620,y:320}, D8:{x:475,y:365},
};

const rc = r => ({ CRITICAL:"#ff2055", HIGH:"#ff8c00", WATCH:"#ffb300", SAFE:"#00ff9d" }[r]||"#00ff9d");

export default function NetworkMap({ dams, transfers, connections, selectedDam, onSelect }) {
  const damMap = Object.fromEntries(dams.map(d => [d.id, d]));
  const activeEdges = new Set(transfers.flatMap(t => [`${t.from_dam}-${t.to_dam}`, `${t.to_dam}-${t.from_dam}`]));

  return (
    <svg viewBox="0 0 720 480" style={{ width:"100%", height:"100%" }}>
      <defs>
        <pattern id="mapgrid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(0,212,255,.04)" strokeWidth=".5"/>
        </pattern>
        <radialGradient id="mapbg" cx="50%" cy="50%" r="70%">
          <stop offset="0%"   stopColor="rgba(0,212,255,.05)"/>
          <stop offset="100%" stopColor="rgba(0,0,0,0)"/>
        </radialGradient>
        <filter id="glow2">
          <feGaussianBlur stdDeviation="3" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <marker id="arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L0,6 L6,3z" fill="var(--aqua)" opacity=".6"/>
        </marker>
        <marker id="arr-act" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L0,6 L6,3z" fill="var(--plasma)"/>
        </marker>
      </defs>

      <rect width="720" height="480" fill="url(#mapbg)"/>
      <rect width="720" height="480" fill="url(#mapgrid)"/>

      {/* Connections */}
      {connections.map(c => {
        const f = POS[c.from], t = POS[c.to];
        if (!f || !t) return null;
        const key = `${c.from}-${c.to}`;
        const isAct = activeEdges.has(key) || activeEdges.has(`${c.to}-${c.from}`);
        const mx = (f.x + t.x) / 2, my = (f.y + t.y) / 2;
        return (
          <g key={key}>
            {/* Base line */}
            <line x1={f.x} y1={f.y} x2={t.x} y2={t.y}
              stroke={isAct ? "rgba(64,224,255,.3)" : "rgba(0,212,255,.1)"}
              strokeWidth={isAct ? 3 : 1.5}
              markerEnd={isAct ? "url(#arr-act)" : "url(#arr)"}
            />
            {/* Animated flow dashes */}
            {isAct && (
              <line x1={f.x} y1={f.y} x2={t.x} y2={t.y}
                stroke="var(--aqua)" strokeWidth="2.5" strokeDasharray="9 7" strokeOpacity=".55"
                style={{ animation:"flow-dash 1s linear infinite" }}
              />
            )}
            {/* Moving particle */}
            {isAct && (
              <circle r="5" fill="var(--plasma)" filter="url(#glow2)" opacity=".85">
                <animateMotion dur="1.8s" repeatCount="indefinite"
                  path={`M${f.x},${f.y} L${t.x},${t.y}`}/>
                <animate attributeName="opacity" values="0;1;1;0" dur="1.8s" repeatCount="indefinite"/>
              </circle>
            )}
            {/* Canal label */}
            <text x={mx} y={my - 6} fill="rgba(0,212,255,.4)" fontSize="7.5"
              fontFamily="JetBrains Mono" textAnchor="middle">{c.label}</text>
          </g>
        );
      })}

      {/* Dam nodes */}
      {dams.map(d => {
        const pos = POS[d.id];
        if (!pos) return null;
        const color = rc(d.risk);
        const isSel = selectedDam === d.id;
        const isSrc = transfers.some(t => t.from_dam === d.id);
        const isTgt = transfers.some(t => t.to_dam   === d.id);
        const fill  = d.fill / 100;

        return (
          <g key={d.id} style={{ cursor:"pointer" }} onClick={() => onSelect(d.id)}>
            {/* Critical ring */}
            {d.risk === "CRITICAL" && (
              <circle cx={pos.x} cy={pos.y} r="22" fill="none" stroke="#ff2055" strokeWidth="1">
                <animate attributeName="r" values="20;34;20" dur="2s" repeatCount="indefinite"/>
                <animate attributeName="opacity" values=".7;0;.7" dur="2s" repeatCount="indefinite"/>
              </circle>
            )}
            {/* Selection dashes */}
            {isSel && <circle cx={pos.x} cy={pos.y} r="26" fill="none" stroke="var(--aqua)" strokeWidth="1.5" strokeDasharray="5 3"/>}

            {/* Body */}
            <circle cx={pos.x} cy={pos.y} r="20" fill="rgba(4,22,40,.96)"
              stroke={color} strokeWidth={isSel?2:1}
              filter={isSel || d.risk==="CRITICAL" ? "url(#glow2)" : undefined}/>

            {/* Fill arc */}
            <circle cx={pos.x} cy={pos.y} r="15" fill="none" stroke={color}
              strokeWidth="5" strokeOpacity=".25"
              strokeDasharray={`${fill*2*Math.PI*15} ${2*Math.PI*15}`}
              strokeLinecap="round" transform={`rotate(-90 ${pos.x} ${pos.y})`}/>
            <circle cx={pos.x} cy={pos.y} r="15" fill="none" stroke={color}
              strokeWidth="2.5"
              strokeDasharray={`${fill*2*Math.PI*15} ${2*Math.PI*15}`}
              strokeLinecap="round" transform={`rotate(-90 ${pos.x} ${pos.y})`}
              style={{ filter:`drop-shadow(0 0 4px ${color})` }}/>

            {/* % text */}
            <text x={pos.x} y={pos.y+4} textAnchor="middle" fill={color}
              fontSize="9" fontFamily="Orbitron" fontWeight="700">
              {d.fill.toFixed(0)}%
            </text>

            {/* Name */}
            <text x={pos.x} y={pos.y+30} textAnchor="middle"
              fill="rgba(184,212,232,.75)" fontSize="7.5" fontFamily="Syne" fontWeight="600">
              {d.name.split(" ")[0]}
            </text>

            {/* Transfer badges */}
            {isSrc && (
              <g>
                <circle cx={pos.x+18} cy={pos.y-18} r="7" fill="#ff2055" opacity=".9"/>
                <text x={pos.x+18} y={pos.y-14} textAnchor="middle" fill="white" fontSize="10">↑</text>
              </g>
            )}
            {isTgt && (
              <g>
                <circle cx={pos.x+18} cy={pos.y-18} r="7" fill="#00ff9d" opacity=".9"/>
                <text x={pos.x+18} y={pos.y-14} textAnchor="middle" fill="#001a0d" fontSize="10" fontWeight="bold">↓</text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
