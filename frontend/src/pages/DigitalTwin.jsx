import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import ReactFlow, { Background, Controls, MiniMap } from "reactflow";
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  Car,
  Layers,
  AlertTriangle,
  Sun,
  Sunset,
  Moon,
  Focus,
  Play,
  Pause,
} from "lucide-react";
import { api } from "../api/client";
import { SeverityBadge } from "../components/StatusBadge";
import HighwayTwinCanvas from "../components/HighwayTwinCanvas";
import { useTwinStore } from "../store/twinStore";

export default function DigitalTwin({ activeProjectId }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const viewportContainerRef = useRef(null);
  const [tab, setTab] = useState("twin");
  const [twinData, setTwinData] = useState(null);
  const [kgData, setKgData] = useState(null);
  const [selectedKgNode, setSelectedKgNode] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const {
    selectedStructure,
    typeFilter,
    severityFilter,
    searchQuery,
    envMode,
    showLabels,
    showIssueHighlights,
    lowQualityMode,
    explodedView,
    customModelUrl,
    trafficEnabled,
    trafficPaused,
    trafficSpeed,
    trafficDensity,
    setSelectedStructure,
    focusStructure,
    setTypeFilter,
    setSeverityFilter,
    setSearchQuery,
    setCameraMode,
    setEnvMode,
    toggleLabels,
    toggleIssueHighlights,
    toggleLowQualityMode,
    toggleExplodedView,
    setCustomModelUrl,
    toggleTraffic,
    toggleTrafficPaused,
    setTrafficSpeed,
    setTrafficDensity,
  } = useTwinStore();

  useEffect(() => {
    if (!activeProjectId) return;
    Promise.all([api.getDigitalTwin(activeProjectId), api.getKnowledgeGraph(activeProjectId)]).then(
      ([t, kg]) => {
        setTwinData(t);
        setKgData(kg);
        const hl = searchParams.get("highlight");
        if (hl) {
          const match = (t.structures || []).find((s) => s.identifier?.toUpperCase() === hl.toUpperCase());
          if (match) focusStructure(match);
        } else {
          setSelectedStructure(null);
        }
        setSelectedKgNode(null);
      }
    );
  }, [activeProjectId, searchParams]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && viewportContainerRef.current) {
      viewportContainerRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  if (!activeProjectId) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
        Select an active project to explore the 3D Highway Digital Twin and NetworkX Knowledge Graph.
      </div>
    );
  }

  const filteredStructures = (twinData?.structures || []).filter((s) => {
    if (typeFilter && s.node_type !== typeFilter) return false;
    if (severityFilter === "Unverified") {
      if (s.sources && s.sources.length >= 2) return false;
    } else if (severityFilter && s.max_severity !== severityFilter) {
      return false;
    }
    if (
      searchQuery &&
      !s.identifier?.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !s.chainage?.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const filteredKgNodes = (kgData?.nodes || []).filter(
    (n) =>
      (!typeFilter || n.node_type === typeFilter) &&
      (!searchQuery ||
        n.label?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.identifier?.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const rfNodes = filteredKgNodes.slice(0, 65).map((n, idx) => {
    const col = idx % 5;
    const row = Math.floor(idx / 5);
    const isLinkedToSelected =
      selectedStructure &&
      (n.identifier?.toUpperCase() === selectedStructure.identifier?.toUpperCase() ||
        n.id === selectedStructure.id);
    return {
      id: n.id,
      position: { x: col * 240, y: row * 110 },
      data: { label: `${n.label} [${n.node_type}]` },
      style: {
        fontSize: 11,
        padding: "8px 10px",
        borderRadius: 6,
        border: isLinkedToSelected
          ? "2.5px solid #0f2744"
          : n.has_discrepancy
          ? "2px solid #dc2626"
          : n.is_disconnected
          ? "2px dashed #d97706"
          : "1px solid #cbd5e1",
        background: isLinkedToSelected
          ? "#e0f2fe"
          : n.has_discrepancy
          ? "#fef2f2"
          : n.is_disconnected
          ? "#fffbeb"
          : "#ffffff",
        color: "#0f2744",
        width: 215,
      },
    };
  });

  const visibleIds = new Set(rfNodes.map((n) => n.id));
  const rfEdges = (kgData?.edges || [])
    .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
    .map((e, idx) => ({
      id: `e-${idx}`,
      source: e.source,
      target: e.target,
      label: e.relation,
      labelStyle: { fontSize: 9, fill: "#475569" },
      style: { stroke: "#94a3b8" },
    }));

  const isIncompleteModel = (twinData?.structures?.length || 0) === 0;
  const linkedDiscrepancies = selectedStructure
    ? (twinData?.discrepancies || []).filter(
        (d) =>
          d.affected_component?.toUpperCase() === selectedStructure.identifier?.toUpperCase() ||
          (selectedStructure.discrepancy_codes || []).includes(d.finding_code)
      )
    : [];

  return (
    <div ref={viewportContainerRef} className="space-y-3 bg-slate-50">
      {/* Compact Engineering Control Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setTab("twin")}
            className={`px-3 py-1.5 text-xs font-semibold rounded ${
              tab === "twin" ? "bg-navy-800 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            3D View
          </button>
          <button
            onClick={() => setTab("kg")}
            className={`px-3 py-1.5 text-xs font-semibold rounded ${
              tab === "kg" ? "bg-navy-800 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Knowledge Graph
          </button>

          {tab === "twin" && (
            <>
              <span className="h-5 w-px bg-slate-200 mx-1" />
              <button
                onClick={() => setCameraMode("perspective")}
                className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 hover:bg-slate-50"
              >
                Perspective
              </button>
              <button
                onClick={() => setCameraMode("top")}
                className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 hover:bg-slate-50"
              >
                Top View
              </button>
              <button
                onClick={() => setCameraMode("side")}
                className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 hover:bg-slate-50"
              >
                Side View
              </button>
              <button
                onClick={() => setCameraMode("flyover")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-emerald-600 text-emerald-700 hover:bg-emerald-50"
                title="Cinematic Corridor Presentation Flyover"
              >
                <Play className="w-3 h-3" /> Flyover Tour
              </button>
              <button
                onClick={() => setCameraMode("reset")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 hover:bg-slate-50"
                title="Reset Camera"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>

              <span className="h-5 w-px bg-slate-200 mx-1" />
              <div className="inline-flex rounded border border-slate-200 overflow-hidden text-xs">
                {[
                  { id: "daylight", icon: Sun, label: "Daylight" },
                  { id: "golden", icon: Sunset, label: "Golden" },
                  { id: "overcast", icon: Sun, label: "Overcast" },
                  { id: "night", icon: Moon, label: "Night" },
                ].map(({ id, icon: Icon, label }) => (
                  <button
                    key={id}
                    onClick={() => setEnvMode(id)}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 ${
                      envMode === id ? "bg-navy-800 text-white" : "bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="w-3 h-3" /> {label}
                  </button>
                ))}
              </div>

              <button
                onClick={toggleTraffic}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border ${
                  trafficEnabled
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Car className="w-3.5 h-3.5" /> Traffic
              </button>

              <button
                onClick={toggleIssueHighlights}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border ${
                  showIssueHighlights
                    ? "bg-red-50 text-red-700 border-red-200"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Highlights
              </button>

              <button
                onClick={toggleFullscreen}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 hover:bg-slate-50"
                title="Fullscreen"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            </>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="border border-slate-300 rounded px-2 py-1 bg-white"
          >
            <option value="">All Structures</option>
            <option value="bridge">Bridges Only</option>
            <option value="culvert">Culverts Only</option>
            <option value="underpass">Underpasses Only</option>
            <option value="overpass">Flyovers / Overpasses</option>
            {tab === "kg" && <option value="boq_item">BOQ Items</option>}
            {tab === "kg" && <option value="drawing">Drawings</option>}
          </select>
          {tab === "twin" && (
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="border border-slate-300 rounded px-2 py-1 bg-white"
            >
              <option value="">All Status</option>
              <option value="Critical">Critical Issues</option>
              <option value="High">High-Risk</option>
              <option value="Medium">Medium-Risk</option>
              <option value="None">Validated</option>
              <option value="Unverified">Unverified</option>
            </select>
          )}
          <input
            type="text"
            placeholder="Search ID / Km..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border border-slate-300 rounded px-2 py-1 w-32"
          />
        </div>
      </div>

      {/* Traffic & Rendering Sub-bar */}
      {tab === "twin" && (
        <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={showLabels} onChange={toggleLabels} />
              <span>Labels</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={lowQualityMode} onChange={toggleLowQualityMode} />
              <span>Eco Rendering Mode</span>
            </label>
            {trafficEnabled && (
              <div className="flex items-center gap-3 border-l border-slate-200 pl-3">
                <button
                  onClick={toggleTrafficPaused}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 font-medium"
                >
                  {trafficPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  {trafficPaused ? "Resume" : "Pause"}
                </button>
                <label className="flex items-center gap-1">
                  <span>Speed:</span>
                  <input
                    type="range"
                    min="0.3"
                    max="3"
                    step="0.1"
                    value={trafficSpeed}
                    onChange={(e) => setTrafficSpeed(Number(e.target.value))}
                    className="w-16"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span>Density:</span>
                  <input
                    type="range"
                    min="4"
                    max="24"
                    step="2"
                    value={trafficDensity}
                    onChange={(e) => setTrafficDensity(Number(e.target.value))}
                    className="w-16"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="flex items-center gap-3 text-[11px] font-medium">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-600"></span>Critical</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-600"></span>High</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-yellow-500"></span>Medium</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-700"></span>Validated</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-slate-500"></span>Unverified</span>
          </div>
        </div>
      )}

      {isIncompleteModel && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900">
          <b>Incomplete Digital Twin State:</b> Insufficient structural entities extracted. Upload DPR, Technical Schedule, or Drawing files and run validation.
        </div>
      )}

      {tab === "twin" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-3 flex flex-col gap-2">
            <div className="h-[540px]">
              <HighwayTwinCanvas twinData={twinData} structures={filteredStructures} />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium whitespace-nowrap">Blender GLTF/GLB Asset URL (Optional):</span>
              <input
                type="text"
                placeholder="https://... or /models/bridge.glb"
                value={customModelUrl}
                onChange={(e) => setCustomModelUrl(e.target.value)}
                className="flex-1 border border-slate-300 rounded px-2.5 py-1 text-xs"
              />
            </div>
          </div>

          {/* Right Structure Inspector & Corridor List */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-4 max-h-[600px] overflow-y-auto text-xs space-y-4">
            {selectedStructure ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-base font-bold text-navy-800">{selectedStructure.identifier}</div>
                    <div className="text-[11px] uppercase text-slate-500">{selectedStructure.node_type}</div>
                  </div>
                  <SeverityBadge
                    severity={selectedStructure.max_severity === "None" ? "Informational" : selectedStructure.max_severity}
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => focusStructure(selectedStructure)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded bg-navy-800 text-white font-semibold hover:bg-navy-700"
                  >
                    <Focus className="w-3.5 h-3.5" /> Focus
                  </button>
                  {selectedStructure.node_type === "bridge" && (
                    <button
                      onClick={toggleExplodedView}
                      className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded font-semibold border ${
                        explodedView
                          ? "bg-amber-600 text-white border-amber-600"
                          : "bg-white text-navy-800 border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" /> {explodedView ? "Collapse" : "Exploded View"}
                    </button>
                  )}
                </div>

                <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-1.5">
                  <div><b>Chainage:</b> Km {selectedStructure.chainage || "Unspecified"}</div>
                  <div><b>Span / Config:</b> {selectedStructure.span || "Not specified in DPR"}</div>
                  <div><b>Deck Width:</b> {selectedStructure.width_m ? `${selectedStructure.width_m} m` : "Not specified"}</div>
                  <div><b>Source Document(s):</b> {(selectedStructure.sources || []).join(", ") || "N/A"}</div>
                  <div><b>Validation Status:</b> {selectedStructure.has_discrepancy ? `Issue (${selectedStructure.max_severity})` : "Validated"}</div>
                </div>

                {selectedStructure.related_boq && selectedStructure.related_boq.length > 0 && (
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-600">Related BOQ Items</div>
                    {selectedStructure.related_boq.map((b) => (
                      <div key={b.id} className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px]">
                        <b>{b.identifier}</b>: {b.label} ({b.quantity} {b.unit})
                      </div>
                    ))}
                  </div>
                )}

                {linkedDiscrepancies.length > 0 && (
                  <div className="space-y-1">
                    <div className="font-semibold text-red-700">Associated Discrepancies ({linkedDiscrepancies.length})</div>
                    {linkedDiscrepancies.map((d) => (
                      <div key={d.id} className="p-2 bg-red-50 border border-red-200 rounded text-[11px] text-red-900">
                        <b>{d.finding_code}</b> ({d.severity}): {d.title}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col gap-1.5 pt-1">
                  <button
                    onClick={() => {
                      setTab("kg");
                      setSearchQuery(selectedStructure.identifier);
                    }}
                    className="w-full px-3 py-1.5 rounded bg-navy-800 text-white font-semibold hover:bg-navy-700"
                  >
                    Highlight in Knowledge Graph
                  </button>
                  <button
                    onClick={() => navigate(`/app/discrepancies?component=${encodeURIComponent(selectedStructure.identifier)}`)}
                    className="w-full px-3 py-1.5 rounded border border-slate-300 text-navy-800 font-semibold hover:bg-slate-50"
                  >
                    Open in Discrepancies & Audit
                  </button>
                  {selectedStructure.lat != null && (
                    <button
                      onClick={() => navigate(`/app/gis?locate=${encodeURIComponent(selectedStructure.identifier)}`)}
                      className="w-full px-3 py-1.5 rounded border border-emerald-600 text-emerald-700 font-semibold hover:bg-emerald-50"
                    >
                      Locate on GIS Map
                    </button>
                  )}
                </div>

                <button
                  onClick={() => setSelectedStructure(null)}
                  className="text-navy-800 font-semibold hover:underline"
                >
                  ← Back to Corridor Structure List
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-navy-800">
                  Corridor Structure List ({filteredStructures.length})
                </h3>
                <p className="text-slate-500">Click any 3D structure or select below to inspect:</p>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded max-h-[470px] overflow-y-auto">
                  {filteredStructures.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => focusStructure(s)}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between"
                    >
                      <div>
                        <span className="font-semibold text-navy-800">{s.identifier}</span>
                        <span className="text-slate-500 ml-1.5">({s.node_type})</span>
                      </div>
                      <span className={s.has_discrepancy ? "text-red-600 font-semibold tabular-nums" : "text-emerald-700 tabular-nums"}>
                        Km {s.chainage || "-"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-3 h-[560px]">
            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
              <span>Showing {rfNodes.length} of {filteredKgNodes.length} nodes (click node to inspect)</span>
              <span className="flex items-center gap-3">
                <span className="text-red-700 font-semibold">Red Border = Discrepancy</span>
                <span className="text-amber-700 font-semibold">Dashed Amber = Disconnected</span>
              </span>
            </div>
            <div className="h-[510px]">
              <ReactFlow
                nodes={rfNodes}
                edges={rfEdges}
                onNodeClick={(_, node) => {
                  const full = (kgData?.nodes || []).find((n) => n.id === node.id);
                  setSelectedKgNode(full || null);
                }}
                fitView
              >
                <Background />
                <Controls />
                <MiniMap />
              </ReactFlow>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 text-xs space-y-3">
            <h3 className="text-sm font-semibold text-navy-800">Knowledge Graph Entity Inspector</h3>
            {selectedKgNode ? (
              <div className="space-y-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-1">
                  <div className="font-bold text-navy-800">{selectedKgNode.label}</div>
                  <div><b>Type:</b> {selectedKgNode.node_type}</div>
                  <div><b>Degree:</b> {selectedKgNode.degree ?? "-"} connections</div>
                  {selectedKgNode.source_doc && <div><b>Source:</b> {selectedKgNode.source_doc}</div>}
                  {selectedKgNode.sources && <div><b>Sources:</b> {selectedKgNode.sources.join(", ")}</div>}
                  {selectedKgNode.is_disconnected && (
                    <div className="text-amber-800 font-semibold mt-1">Disconnected / Unmatched Entity</div>
                  )}
                </div>

                {["bridge", "culvert", "underpass", "overpass"].includes(selectedKgNode.node_type) && (
                  <button
                    onClick={() => {
                      const match = (twinData?.structures || []).find(
                        (s) => s.identifier?.toUpperCase() === selectedKgNode.identifier?.toUpperCase()
                      );
                      if (match) {
                        setTab("twin");
                        focusStructure(match);
                      }
                    }}
                    className="w-full px-3 py-1.5 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800"
                  >
                    Focus Component in 3D Digital Twin
                  </button>
                )}

                <div>
                  <div className="font-semibold text-slate-600 mb-1">Connected Edges</div>
                  <div className="max-h-64 overflow-y-auto space-y-1">
                    {(kgData?.edges || [])
                      .filter((e) => e.source === selectedKgNode.id || e.target === selectedKgNode.id)
                      .map((e, i) => (
                        <div key={i} className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px]">
                          <b>{e.relation}</b>: {e.source} → {e.target}
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-slate-500">Click any node in the Knowledge Graph to inspect its relationships, source documents, and focus it in 3D.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
