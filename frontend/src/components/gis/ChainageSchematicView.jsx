import React, { useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";

const SEV_COLOR = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#d97706",
  Low: "#0284c7",
  None: "#059669",
};

function EngineeringIcon({ type }) {
  if (type === "bridge") {
    return (
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 10h20" /><path d="M4 10v6" /><path d="M20 10v6" />
        <path d="M4 16c2.5-3.5 5.5-3.5 8 0 2.5-3.5 5.5-3.5 8 0" /><path d="M2 7h20" />
      </svg>
    );
  }
  if (type === "culvert") {
    return (
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <circle cx="9" cy="12" r="2.2" /><circle cx="15" cy="12" r="2.2" />
      </svg>
    );
  }
  if (type === "underpass") {
    return (
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8h18" /><path d="M5 8v10" /><path d="M19 8v10" />
        <path d="M9 18v-5a3 3 0 0 1 6 0v5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 15c5-6 15-6 20 0" /><path d="M12 9v9" /><path d="M6 12v6" /><path d="M18 12v6" />
    </svg>
  );
}

export default function ChainageSchematicView({
  structures,
  totalLengthKm,
  selected,
  onSelect,
}) {
  const [zoomPx, setZoomPx] = useState(1400);

  const withChainage = structures
    .filter((s) => s.chainage_km != null && s.chainage_km >= 0)
    .sort((a, b) => a.chainage_km - b.chainage_km);

  const withoutChainage = structures.filter((s) => s.chainage_km == null);

  const maxKm = Math.max(
    10,
    totalLengthKm || 0,
    withChainage.length > 0 ? withChainage[withChainage.length - 1].chainage_km : 0
  );

  const stepKm = maxKm > 100 ? 20 : maxKm > 40 ? 10 : 5;
  const ticks = [];
  for (let k = 0; k <= maxKm; k += stepKm) {
    ticks.push(k);
  }

  return (
    <div className="space-y-3">
      {/* Mode B Banner & Zoom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold uppercase tracking-wide">
            Schematic – Not Geographically Georeferenced
          </span>
          <span className="text-xs text-slate-600">
            {withChainage.length} chainage-positioned • {withoutChainage.length} unspecified chainage
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <button
            onClick={() => setZoomPx((z) => Math.max(900, z - 400))}
            className="p-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100"
            title="Zoom Out Schematic"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setZoomPx((z) => Math.min(4200, z + 400))}
            className="p-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100"
            title="Zoom In Schematic"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Linear Highway Alignment Strip */}
      <div className="border border-slate-200 rounded-lg bg-slate-50 overflow-x-auto p-4">
        <div style={{ width: `${zoomPx}px` }} className="relative h-64 mx-2">
          {/* Highway Asphalt Ribbon */}
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-8 bg-slate-700 rounded border-y-2 border-emerald-600 flex items-center">
            <div className="w-full border-t-2 border-dashed border-slate-200/80" />
          </div>

          {/* Kilometer Ruler Ticks */}
          {ticks.map((k) => {
            const leftPct = (k / maxKm) * 100;
            return (
              <div
                key={k}
                style={{ left: `${leftPct}%` }}
                className="absolute top-1/2 translate-y-5 -translate-x-1/2 flex flex-col items-center"
              >
                <div className="w-px h-2 bg-slate-400" />
                <span className="text-[10px] font-semibold text-slate-500 tabular-nums">Km {k}</span>
              </div>
            );
          })}

          {/* Chainage-Positioned Engineering Markers */}
          {withChainage.map((s, idx) => {
            const leftPct = Math.min(98, Math.max(2, (s.chainage_km / maxKm) * 100));
            const isAbove = idx % 2 === 0;
            const isSelected = selected?.identifier === s.identifier;
            const isCritical = s.max_severity === "Critical";
            const color =
              s.location_status === "unverified" && !s.has_discrepancy
                ? "#059669"
                : SEV_COLOR[s.max_severity] || SEV_COLOR.None;

            return (
              <div
                key={s.id}
                style={{ left: `${leftPct}%` }}
                className={`absolute top-1/2 -translate-x-1/2 ${
                  isAbove ? "-translate-y-20" : "translate-y-6"
                } flex flex-col items-center z-10`}
              >
                <button
                  onClick={() => onSelect(s)}
                  title={`${s.identifier} (${s.node_type}) • Km ${s.chainage}`}
                  className="relative flex flex-col items-center group cursor-pointer"
                >
                  {isCritical && (
                    <span
                      style={{ backgroundColor: color }}
                      className="absolute w-9 h-9 rounded-full opacity-40 animate-ping"
                    />
                  )}
                  <div
                    style={{
                      backgroundColor: color,
                      border: isSelected ? "3px solid #0f2744" : "2px solid #ffffff",
                    }}
                    className={`relative w-7 h-7 rounded-full shadow-md flex items-center justify-center transition-transform ${
                      isSelected ? "scale-125" : "group-hover:scale-110"
                    }`}
                  >
                    <EngineeringIcon type={s.node_type} />
                  </div>
                  <div
                    className={`mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold whitespace-nowrap shadow-sm border ${
                      isSelected
                        ? "bg-navy-800 text-white border-navy-900"
                        : "bg-white text-navy-800 border-slate-300"
                    }`}
                  >
                    {s.identifier} • {s.chainage}
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Unspecified Chainage Bay (if any structures lacked chainage text) */}
      {withoutChainage.length > 0 && (
        <div className="border border-slate-200 rounded-lg p-3 bg-white">
          <div className="text-[11px] font-semibold text-slate-600 mb-2">
            Structures Without Parsed Chainage ({withoutChainage.length})
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
            {withoutChainage.map((s) => (
              <button
                key={s.id}
                onClick={() => onSelect(s)}
                className={`px-2 py-1 rounded border text-[10px] font-semibold ${
                  selected?.identifier === s.identifier
                    ? "bg-navy-800 text-white border-navy-800"
                    : "bg-slate-50 text-navy-800 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {s.identifier} ({s.node_type})
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
