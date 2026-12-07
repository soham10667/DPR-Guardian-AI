import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import * as turf from "@turf/turf";
import { motion, AnimatePresence } from "framer-motion";
import {
  Box,
  AlertTriangle,
  Layers,
  Ruler,
  RotateCcw,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronUp,
  Navigation,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Database,
} from "lucide-react";
import { api } from "../api/client";
import { SeverityBadge } from "../components/StatusBadge";
import MapLibreCorridorView from "../components/gis/MapLibreCorridorView";
import ChainageSchematicView from "../components/gis/ChainageSchematicView";

const ILLUSTRATIVE_DEMO_GIS = {
  is_demo: true,
  project: {
    id: 0,
    highway_code: "DEMO-NH-753B",
    name: "Illustrative Demo Corridor (Netrang – Sagbara, Gujarat)",
    total_length_km: 38.4,
  },
  document_count: 11,
  processed_count: 11,
  has_coordinates: true,
  georeferenced_structures: [
    { id: "DEMO:BR-01", identifier: "DEMO-BR-01", node_type: "bridge", chainage: "04+200", chainage_km: 4.2, lat: 21.635, lon: 73.372, span: "3x24m", width_m: 12.0, max_severity: "None", has_discrepancy: false, location_status: "gps_verified", sources: ["Illustrative Demo Data"] },
    { id: "DEMO:CUL-01", identifier: "DEMO-CUL-01", node_type: "culvert", chainage: "09+800", chainage_km: 9.8, lat: 21.612, lon: 73.445, span: "1x4m", width_m: 12.0, max_severity: "None", has_discrepancy: false, location_status: "gps_verified", sources: ["Illustrative Demo Data"] },
    { id: "DEMO:VUP-01", identifier: "DEMO-VUP-01", node_type: "underpass", chainage: "16+500", chainage_km: 16.5, lat: 21.588, lon: 73.520, span: "1x20m", width_m: 12.0, max_severity: "Medium", has_discrepancy: true, location_status: "chainage_derived", sources: ["Illustrative Demo Data"] },
    { id: "DEMO:BR-02", identifier: "DEMO-BR-02", node_type: "bridge", chainage: "24+100", chainage_km: 24.1, lat: 21.555, lon: 73.605, span: "4x28m", width_m: 12.0, max_severity: "Critical", has_discrepancy: true, location_status: "gps_verified", sources: ["Illustrative Demo Data"] },
    { id: "DEMO:ROB-01", identifier: "DEMO-ROB-01", node_type: "overpass", chainage: "31+400", chainage_km: 31.4, lat: 21.532, lon: 73.688, span: "1x42m", width_m: 12.0, max_severity: "None", has_discrepancy: false, location_status: "gps_verified", sources: ["Illustrative Demo Data"] },
    { id: "DEMO:BR-03", identifier: "DEMO-BR-03", node_type: "bridge", chainage: "37+900", chainage_km: 37.9, lat: 21.515, lon: 73.760, span: "2x18m", width_m: 12.0, max_severity: "High", has_discrepancy: true, location_status: "gps_verified", sources: ["Illustrative Demo Data"] },
  ],
  chainage_only_structures: [],
  flagged_structures: [],
  discrepancies: [],
  integrity_summary: {
    total_structures: 6,
    gps_verified: 5,
    chainage_derived: 1,
    invalid_outside_india: 0,
    outside_corridor: 0,
    unverified: 0,
  },
};

const SEV_RANK = { Critical: 5, High: 4, Medium: 3, Low: 2, None: 1 };
const SEV_COLOR = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#eab308",
  Low: "#0284c7",
  None: "#15803d",
};

export default function GisIntelligence({ activeProjectId }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const viewportRef = useRef(null);

  const [realGisData, setRealGisData] = useState(null);
  const [dataMode, setDataMode] = useState("real"); // real | demo
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState(null);
  const [mapMode, setMapMode] = useState("street"); // street | satellite | hybrid | terrain
  const [resetTrigger, setResetTrigger] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Panels
  const [showInspector, setShowInspector] = useState(true);
  const [showBottom, setShowBottom] = useState(true);
  const [bottomTab, setBottomTab] = useState("timeline"); // timeline | integrity
  const [showLayerMenu, setShowLayerMenu] = useState(false);

  // Coordinate correction state
  const [editCoords, setEditCoords] = useState({});
  const [coordMsg, setCoordMsg] = useState("");
  const [coordErr, setCoordErr] = useState("");

  // Filters & Sorting
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [sevFilter, setSevFilter] = useState("");
  const [locFilter, setLocFilter] = useState("");
  const [sortBy, setSortBy] = useState("chainage"); // chainage | severity
  const [chainageJump, setChainageJump] = useState("");

  // Layer Manager state
  const [layers, setLayers] = useState({
    alignment: true,
    indiaBoundary: true,
    bridge: true,
    culvert: true,
    underpass: true,
    overpass: true,
    Critical: true,
    High: true,
    Medium: true,
    None: true,
  });

  // Turf.js Spatial Analysis state
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState([]);

  const gisData = dataMode === "demo" ? ILLUSTRATIVE_DEMO_GIS : realGisData;

  const reloadGis = () => {
    if (!activeProjectId) return;
    setLoading(true);
    setLoadError("");
    setRealGisData(null);
    setSelected(null);
    api
      .getGisData(activeProjectId)
      .then((d) => {
        setRealGisData(d);
        const loc = searchParams.get("locate");
        if (loc) {
          const all = [...(d.georeferenced_structures || []), ...(d.chainage_only_structures || [])];
          const match = all.find((s) => s.identifier?.toUpperCase() === loc.toUpperCase());
          setSelected(match || null);
        }
        setMeasurePoints([]);
      })
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setDataMode("real");
    reloadGis();
  }, [activeProjectId, searchParams]);

  const handleProcessDocuments = async () => {
    if (!activeProjectId) return;
    setProcessing(true);
    setLoadError("");
    try {
      await api.validateProject(activeProjectId);
      reloadGis();
    } catch (e) {
      setLoadError(e.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleCorrectLocation = async (identifier) => {
    const vals = editCoords[identifier];
    if (!vals?.lat || !vals?.lon) return;
    setCoordErr("");
    setCoordMsg("");
    try {
      await api.correctStructureLocation(activeProjectId, identifier, vals.lat, vals.lon);
      setCoordMsg(`Updated verified coordinates for ${identifier}.`);
      reloadGis();
    } catch (e) {
      setCoordErr(e.message);
    }
  };

  const allStructures = useMemo(() => {
    if (!gisData) return [];
    return [...(gisData.georeferenced_structures || []), ...(gisData.chainage_only_structures || [])];
  }, [gisData]);

  const filteredStructures = useMemo(() => {
    return allStructures
      .filter((s) => {
        if (!layers[s.node_type]) return false;
        const sevKey = s.max_severity || "None";
        if (layers[sevKey] === false) return false;
        if (typeFilter && s.node_type !== typeFilter) return false;
        if (sevFilter && sevKey !== sevFilter) return false;
        if (locFilter && s.location_status !== locFilter) return false;
        if (
          search &&
          !s.identifier?.toLowerCase().includes(search.toLowerCase()) &&
          !s.chainage?.toLowerCase().includes(search.toLowerCase())
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "severity") {
          return (SEV_RANK[b.max_severity] || 0) - (SEV_RANK[a.max_severity] || 0);
        }
        return (a.chainage_km || 0) - (b.chainage_km || 0);
      });
  }, [allStructures, layers, typeFilter, sevFilter, search, sortBy]);

  // Turf.js Route & Measurement Calculations
  const routeLengthKm = useMemo(() => {
    const geo = (gisData?.georeferenced_structures || []).filter((s) => s.lat != null && s.lon != null);
    if (geo.length < 2) return null;
    const line = turf.lineString(geo.map((s) => [s.lon, s.lat]));
    return turf.length(line, { units: "kilometers" });
  }, [gisData]);

  const measuredDistanceKm = useMemo(() => {
    if (measurePoints.length < 2) return 0;
    const line = turf.lineString(measurePoints);
    return turf.length(line, { units: "kilometers" });
  }, [measurePoints]);

  const nearbyStructures = useMemo(() => {
    if (!selected || selected.lat == null || selected.lon == null) return [];
    const fromPt = turf.point([selected.lon, selected.lat]);
    return (gisData?.georeferenced_structures || [])
      .filter((s) => s.identifier !== selected.identifier && s.lat != null && s.lon != null)
      .map((s) => ({
        ...s,
        distKm: turf.distance(fromPt, turf.point([s.lon, s.lat]), { units: "kilometers" }),
      }))
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 4);
  }, [selected, gisData]);

  const handleAddMeasurePoint = useCallback((pt) => {
    setMeasurePoints((prev) => [...prev, pt]);
  }, []);

  const handleChainageJump = (e) => {
    e.preventDefault();
    const targetKm = parseFloat(chainageJump.replace("+", "."));
    if (Number.isNaN(targetKm) || allStructures.length === 0) return;
    let best = allStructures[0];
    let bestDiff = Infinity;
    for (const s of allStructures) {
      const diff = Math.abs((s.chainage_km ?? 0) - targetKm);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = s;
      }
    }
    if (best) setSelected(best);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && viewportRef.current) {
      viewportRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  if (!activeProjectId) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
        Select an active project to launch the Geospatial Highway Intelligence Command Center.
      </div>
    );
  }

  if (loading && dataMode === "real") {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
        Loading geospatial alignment & corridor structures for Project #{activeProjectId}...
      </div>
    );
  }

  const linkedDiscrepancies = selected
    ? (gisData?.discrepancies || []).filter(
        (d) =>
          d.affected_component?.toUpperCase() === selected.identifier?.toUpperCase() ||
          (selected.discrepancy_codes || []).includes(d.finding_code)
      )
    : [];

  const stats = {
    totalLen: gisData?.project?.total_length_km || 0,
    totalStructures: allStructures.length,
    bridges: allStructures.filter((s) => s.node_type === "bridge").length,
    culverts: allStructures.filter((s) => s.node_type === "culvert").length,
    underpasses: allStructures.filter((s) => s.node_type === "underpass").length,
    critical: allStructures.filter((s) => s.max_severity === "Critical").length,
    high: allStructures.filter((s) => s.max_severity === "High").length,
    validated: allStructures.filter((s) => !s.has_discrepancy).length,
  };

  return (
    <div ref={viewportRef} className="space-y-3 bg-slate-50">
      {/* Compact Command Center Header */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-navy-800">
            Geospatial Highway Intelligence Command Center — {gisData?.project?.highway_code || ""}
          </h2>
          <p className="text-[11px] text-slate-500">
            {gisData?.has_coordinates
              ? `Verified Coordinates: ${gisData.georeferenced_structures.length} structures • Chainage-only: ${gisData.chainage_only_structures.length}`
              : "No verified GPS coordinates in uploaded documents — displaying Chainage-Based Schematic Corridor"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex rounded border border-slate-300 overflow-hidden">
            <button
              onClick={() => {
                setDataMode("real");
                setSelected(null);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 font-semibold ${
                dataMode === "real" ? "bg-navy-800 text-white" : "bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Database className="w-3 h-3" /> Real Project Data
            </button>
            <button
              onClick={() => {
                setDataMode("demo");
                setSelected(null);
              }}
              className={`px-2.5 py-1 font-semibold ${
                dataMode === "demo" ? "bg-amber-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Illustrative Demo Mode
            </button>
          </div>
          <form onSubmit={handleChainageJump} className="flex items-center gap-1">
            <input
              type="text"
              placeholder="Jump Km (e.g. 14.2)"
              value={chainageJump}
              onChange={(e) => setChainageJump(e.target.value)}
              className="border border-slate-300 rounded px-2 py-1 w-32 text-xs"
            />
            <button
              type="submit"
              className="px-2.5 py-1 rounded bg-navy-800 text-white font-semibold hover:bg-navy-700"
            >
              Go
            </button>
          </form>
          <button
            onClick={() => setShowInspector(!showInspector)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-navy-800 font-medium hover:bg-slate-50"
          >
            {showInspector ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
            Inspector
          </button>
        </div>
      </div>

      {/* Main Map + Floating Toolbars + Right Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className={`${showInspector ? "lg:col-span-8" : "lg:col-span-12"} relative bg-white border border-slate-200 rounded-lg p-2 min-h-[540px]`}>
          {/* Floating Top-Left Map Mode & Layer Toolbar (Mode A only) */}
          {gisData?.has_coordinates && (
          <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-md border border-slate-200 bg-white/95 shadow-sm overflow-hidden text-xs">
              {[
                { id: "street", label: "Street" },
                { id: "satellite", label: "Satellite" },
                { id: "hybrid", label: "Hybrid" },
                { id: "terrain", label: "3D Pitched" },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMapMode(m.id)}
                  className={`px-2.5 py-1.5 font-medium ${
                    mapMode === m.id ? "bg-navy-800 text-white" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <button
                onClick={() => setShowLayerMenu(!showLayerMenu)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white/95 shadow-sm text-xs font-semibold text-navy-800 hover:bg-slate-50"
              >
                <Layers className="w-3.5 h-3.5" /> Layers
              </button>
              {showLayerMenu && (
                <div className="absolute left-0 mt-1 w-48 bg-white border border-slate-200 rounded-lg shadow-lg p-2.5 space-y-1.5 text-xs z-30">
                  {[
                    ["alignment", "Highway Alignment"],
                    ["indiaBoundary", "India Boundary"],
                    ["bridge", "Bridges"],
                    ["culvert", "Culverts"],
                    ["underpass", "Underpasses"],
                    ["overpass", "Flyovers / ROBs"],
                    ["Critical", "Critical Issues"],
                    ["High", "High-Risk Issues"],
                    ["Medium", "Medium-Risk Issues"],
                    ["None", "Validated Structures"],
                  ].map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!layers[key]}
                        onChange={() => setLayers({ ...layers, [key]: !layers[key] })}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={() => setResetTrigger((n) => n + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white/95 shadow-sm text-xs font-medium text-navy-800 hover:bg-slate-50"
              title="Reset Camera"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white/95 shadow-sm text-xs font-medium text-navy-800 hover:bg-slate-50"
              title="Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
          )}

          {/* Floating Top-Right Turf.js Spatial Analysis Toolbar */}
          {gisData?.has_coordinates && (
            <div className="absolute top-4 right-4 z-20 flex flex-col items-end gap-1.5">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setMeasureMode(!measureMode)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border shadow-sm text-xs font-semibold ${
                    measureMode
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-white/95 text-navy-800 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <Ruler className="w-3.5 h-3.5" /> {measureMode ? "Measuring (Click Map)" : "Measure Distance"}
                </button>
                {measurePoints.length > 0 && (
                  <button
                    onClick={() => setMeasurePoints([])}
                    className="px-2 py-1.5 rounded-md border border-slate-200 bg-white/95 shadow-sm text-xs font-medium text-red-700"
                  >
                    Clear
                  </button>
                )}
              </div>

              {(measurePoints.length >= 2 || routeLengthKm !== null) && (
                <div className="p-2.5 rounded-md bg-white/95 border border-slate-200 shadow-sm text-[11px] text-navy-800 space-y-0.5 max-w-[230px]">
                  {routeLengthKm !== null && (
                    <div>
                      <b>Turf Route Span:</b> {routeLengthKm.toFixed(2)} km
                    </div>
                  )}
                  {measurePoints.length >= 2 && (
                    <div className="text-emerald-700 font-semibold">
                      Measured Distance: {measuredDistanceKm.toFixed(3)} km ({(measuredDistanceKm * 1000).toFixed(0)} m)
                    </div>
                  )}
                  <div className="text-[10px] text-slate-400">Geometric Turf.js calculation only</div>
                </div>
              )}
            </div>
          )}

          {/* Map Viewport or Data Availability + Chainage Schematic Fallback (Mode B) */}
          {gisData && !gisData.has_coordinates ? (
            <div className="p-3 space-y-4">
              {loadError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800">{loadError}</div>
              )}
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-950 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">
                      {allStructures.length === 0
                        ? "Highway structure data is not yet available for this project."
                        : `Mode B: Chainage-Based Schematic Corridor (${allStructures.length} Extracted Structures)`}
                    </div>
                    <p className="text-amber-900 mt-0.5">
                      Uploaded documents for <b>{gisData.project?.highway_code}</b> (Project ID: {gisData.project?.id}) do not contain explicit latitude/longitude coordinates. Per data integrity rules, GPS coordinates are never fabricated.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleProcessDocuments}
                      disabled={processing || (gisData.document_count || 0) === 0}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-navy-800 text-white font-semibold hover:bg-navy-700 disabled:opacity-50"
                    >
                      <Play className="w-3 h-3" /> {processing ? "Processing..." : "Process Project Documents"}
                    </button>
                    <button
                      onClick={() => setDataMode("demo")}
                      className="px-3 py-1.5 rounded bg-amber-600 text-white font-semibold hover:bg-amber-700"
                    >
                      View Illustrative Demo Map
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-2 pt-1">
                  <div className="p-2 bg-white rounded border border-amber-200">
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">Docs Uploaded</div>
                    <div className="font-bold text-navy-800 tabular-nums">{gisData.document_count ?? 0}</div>
                  </div>
                  <div className="p-2 bg-white rounded border border-amber-200">
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">Structures Extracted</div>
                    <div className="font-bold text-navy-800 tabular-nums">{allStructures.length}</div>
                  </div>
                  <div className="p-2 bg-white rounded border border-amber-200">
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">GPS-Verified</div>
                    <div className="font-bold text-emerald-700 tabular-nums">{gisData.integrity_summary?.gps_verified ?? 0}</div>
                  </div>
                  <div className="p-2 bg-white rounded border border-amber-200">
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">Chainage-Derived</div>
                    <div className="font-bold text-sky-700 tabular-nums">{gisData.integrity_summary?.chainage_derived ?? 0}</div>
                  </div>
                  <div className="p-2 bg-white rounded border border-amber-200">
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">Pending Verification</div>
                    <div className="font-bold text-amber-800 tabular-nums">{gisData.integrity_summary?.unverified ?? 0}</div>
                  </div>
                </div>
              </div>

              <ChainageSchematicView
                structures={filteredStructures}
                totalLengthKm={stats.totalLen}
                selected={selected}
                onSelect={setSelected}
              />
            </div>
          ) : (
            <MapLibreCorridorView
              allGeoStructures={gisData?.georeferenced_structures || []}
              visibleStructures={filteredStructures}
              routeGeojson={gisData?.route_geojson}
              indiaBoundaryGeojson={gisData?.india_boundary_geojson}
              selected={selected}
              onSelect={setSelected}
              mapMode={mapMode}
              showAlignment={layers.alignment}
              showIndiaBoundary={layers.indiaBoundary}
              resetTrigger={resetTrigger}
              measureMode={measureMode}
              measurePoints={measurePoints}
              onAddMeasurePoint={handleAddMeasurePoint}
            />
          )}
        </div>

        {/* Collapsible Right-Side Engineering Inspector */}
        <AnimatePresence>
          {showInspector && (
            <motion.div
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-4 max-h-[558px] overflow-y-auto text-xs space-y-3"
            >
              {selected ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-base font-bold text-navy-800">{selected.identifier}</div>
                      <div className="text-[11px] uppercase text-slate-500">{selected.node_type}</div>
                    </div>
                    <SeverityBadge severity={selected.max_severity === "None" ? "Informational" : selected.max_severity} />
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-1">
                    <div><b>Chainage:</b> Km {selected.chainage || "Unspecified"}</div>
                    <div><b>Span / Dimensions:</b> {selected.span || "Not specified"} {selected.width_m ? `• ${selected.width_m}m width` : ""}</div>
                    {selected.lat != null && (
                      <div>
                        <b>Coordinates (WGS84):</b> {selected.lat.toFixed(5)}, {selected.lon.toFixed(5)}
                      </div>
                    )}
                    <div>
                      <b>Location Status:</b>{" "}
                      <span className={selected.location_status === "chainage_derived" ? "text-amber-700 font-semibold" : "text-emerald-700 font-semibold"}>
                        {selected.location_status === "chainage_derived"
                          ? "Chainage-Derived (Interpolated)"
                          : selected.location_status === "gps_verified"
                          ? "GPS-Verified (Inside India & Corridor)"
                          : "Unverified Location"}
                      </span>
                    </div>
                    <div><b>Source Document(s):</b> {(selected.sources || []).join(", ") || "N/A"}</div>
                    <div><b>Validation Status:</b> {selected.has_discrepancy ? `Issue (${selected.max_severity})` : "Validated"}</div>
                  </div>

                  {nearbyStructures.length > 0 && (
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-1">
                      <div className="font-semibold text-navy-800">Turf.js Proximity Analysis</div>
                      {nearbyStructures.map((n) => (
                        <div key={n.id} className="flex justify-between text-[11px]">
                          <span>{n.identifier} ({n.node_type})</span>
                          <span className="tabular-nums text-slate-600">{n.distKm.toFixed(2)} km away</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {linkedDiscrepancies.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold text-red-700">Associated Discrepancies ({linkedDiscrepancies.length})</div>
                      {linkedDiscrepancies.map((d) => (
                        <div key={d.id} className="p-2.5 bg-red-50 border border-red-200 rounded space-y-1">
                          <div className="font-bold text-red-900">{d.finding_code}: {d.title}</div>
                          <div className="text-[11px] text-slate-700">{d.original_value} vs {d.compared_value}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5 pt-1">
                    <button
                      onClick={() => navigate(`/app/digital-twin?highlight=${encodeURIComponent(selected.identifier)}`)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-navy-800 text-white font-semibold hover:bg-navy-700"
                    >
                      <Box className="w-3.5 h-3.5" /> Open in 3D Digital Twin
                    </button>
                    <button
                      onClick={() => navigate(`/app/discrepancies?component=${encodeURIComponent(selected.identifier)}`)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-slate-300 text-navy-800 font-semibold hover:bg-slate-50"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" /> Investigate in Discrepancies & Audit
                    </button>
                  </div>

                  <button
                    onClick={() => setSelected(null)}
                    className="text-navy-800 font-semibold hover:underline"
                  >
                    ← Back to Corridor Structure List
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-navy-800">
                      Corridor Structures ({filteredStructures.length})
                    </h3>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      className="border border-slate-300 rounded px-2 py-1 bg-white text-[11px]"
                    >
                      <option value="chainage">Sort: Chainage</option>
                      <option value="severity">Sort: Severity</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="border border-slate-300 rounded px-2 py-1 bg-white"
                    >
                      <option value="">All Types</option>
                      <option value="bridge">Bridges</option>
                      <option value="culvert">Culverts</option>
                      <option value="underpass">Underpasses</option>
                      <option value="overpass">Flyovers</option>
                    </select>
                    <select
                      value={sevFilter}
                      onChange={(e) => setSevFilter(e.target.value)}
                      className="border border-slate-300 rounded px-2 py-1 bg-white"
                    >
                      <option value="">All Risk</option>
                      <option value="Critical">Critical</option>
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="None">Validated</option>
                    </select>
                    <select
                      value={locFilter}
                      onChange={(e) => setLocFilter(e.target.value)}
                      className="border border-slate-300 rounded px-2 py-1 bg-white"
                    >
                      <option value="">All Status</option>
                      <option value="gps_verified">GPS-Verified</option>
                      <option value="chainage_derived">Chainage-Derived</option>
                      <option value="unverified">Unverified</option>
                    </select>
                  </div>

                  <input
                    type="text"
                    placeholder="Search ID or chainage..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                  />

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded max-h-[360px] overflow-y-auto">
                    {filteredStructures.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => setSelected(s)}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-semibold text-navy-800">{s.identifier}</div>
                          <div className="text-[11px] text-slate-500 capitalize">
                            {s.node_type} • Km {s.chainage || "-"}
                          </div>
                        </div>
                        <SeverityBadge severity={s.max_severity === "None" ? "Informational" : s.max_severity} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Collapsible Bottom Corridor Intelligence & Geospatial Integrity Monitor */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <button
              onClick={() => {
                setBottomTab("timeline");
                setShowBottom(true);
              }}
              className={`px-3 py-1 rounded ${
                bottomTab === "timeline" ? "bg-navy-800 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Corridor Intelligence & Chainage Timeline
            </button>
            <button
              onClick={() => {
                setBottomTab("integrity");
                setShowBottom(true);
              }}
              className={`px-3 py-1 rounded inline-flex items-center gap-1.5 ${
                bottomTab === "integrity" ? "bg-navy-800 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>Geospatial Integrity Monitor</span>
              {(gisData?.flagged_structures?.length || 0) > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px]">
                  {gisData.flagged_structures.length}
                </span>
              )}
            </button>
          </div>
          <button
            onClick={() => setShowBottom(!showBottom)}
            className="text-slate-500 hover:text-navy-800"
          >
            {showBottom ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>

        {showBottom && bottomTab === "timeline" && (
          <div className="p-4 pt-3 space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2 text-xs">
              {[
                { label: "Length", val: `${stats.totalLen} km` },
                { label: "Structures", val: stats.totalStructures },
                { label: "Bridges", val: stats.bridges },
                { label: "Culverts", val: stats.culverts },
                { label: "Underpasses", val: stats.underpasses },
                { label: "Critical", val: stats.critical, cls: "text-red-700" },
                { label: "High Risk", val: stats.high, cls: "text-orange-700" },
                { label: "Validated", val: stats.validated, cls: "text-emerald-700" },
              ].map((k) => (
                <div key={k.label} className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">{k.label}</div>
                  <div className={`text-sm font-bold tabular-nums ${k.cls || "text-navy-800"}`}>{k.val}</div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <span className="shrink-0 px-2.5 py-1 rounded bg-navy-800 text-white text-[10px] font-bold">
                START (Km 0)
              </span>
              {[...allStructures]
                .sort((a, b) => (a.chainage_km || 0) - (b.chainage_km || 0))
                .map((s) => (
                  <React.Fragment key={s.id}>
                    <span className="text-slate-400 text-xs shrink-0">→</span>
                    <button
                      onClick={() => setSelected(s)}
                      className={`shrink-0 px-2.5 py-1.5 rounded border text-[11px] flex items-center gap-1.5 ${
                        selected?.identifier === s.identifier
                          ? "border-navy-800 bg-navy-800 text-white"
                          : "border-slate-200 bg-slate-50 text-navy-800 hover:bg-slate-100"
                      }`}
                    >
                      <Navigation className="w-3 h-3" />
                      <span className="font-semibold">{s.identifier}</span>
                      <span className="opacity-75 tabular-nums">Km {s.chainage || "-"}</span>
                    </button>
                  </React.Fragment>
                ))}
              <span className="text-slate-400 text-xs shrink-0">→</span>
              <span className="shrink-0 px-2.5 py-1 rounded bg-emerald-700 text-white text-[10px] font-bold">
                END ({stats.totalLen ? `Km ${stats.totalLen}` : "Terminus"})
              </span>
            </div>
          </div>
        )}

        {showBottom && bottomTab === "integrity" && (
          <div className="p-4 pt-3 space-y-3 text-xs">
            {coordErr && <div className="p-2 bg-red-50 border border-red-200 text-red-800 rounded">{coordErr}</div>}
            {coordMsg && <div className="p-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded">{coordMsg}</div>}

            <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
              {[
                { label: "Total Structures", val: gisData?.integrity_summary?.total_structures ?? 0 },
                { label: "GPS-Verified", val: gisData?.integrity_summary?.gps_verified ?? 0, cls: "text-emerald-700" },
                { label: "Chainage-Derived", val: gisData?.integrity_summary?.chainage_derived ?? 0, cls: "text-sky-700" },
                { label: "Outside India", val: gisData?.integrity_summary?.invalid_outside_india ?? 0, cls: "text-red-700" },
                { label: "Outside Corridor", val: gisData?.integrity_summary?.outside_corridor ?? 0, cls: "text-orange-700" },
                { label: "Unverified", val: gisData?.integrity_summary?.unverified ?? 0, cls: "text-slate-600" },
              ].map((k) => (
                <div key={k.label} className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">{k.label}</div>
                  <div className={`text-sm font-bold tabular-nums ${k.cls || "text-navy-800"}`}>{k.val}</div>
                </div>
              ))}
            </div>

            {(gisData?.flagged_structures?.length || 0) === 0 ? (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-emerald-800">
                All georeferenced structures passed India mainland boundary and project corridor containment checks.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="font-semibold text-red-800">
                  Geographic Data Quality Queue (Excluded from Verified Map)
                </div>
                {gisData.flagged_structures.map((f) => (
                  <div key={f.id} className="p-3 bg-red-50 border border-red-200 rounded flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-red-900">
                        {f.identifier} ({f.node_type}) • {f.location_status}
                      </div>
                      <div className="text-red-800">{f.geo_issue_reason}</div>
                      <div className="text-[11px] text-slate-600">Sources: {(f.sources || []).join(", ")}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.0001"
                        placeholder="Lat"
                        value={editCoords[f.identifier]?.lat ?? ""}
                        onChange={(e) =>
                          setEditCoords({
                            ...editCoords,
                            [f.identifier]: { ...editCoords[f.identifier], lat: e.target.value },
                          })
                        }
                        className="w-24 border border-slate-300 rounded px-2 py-1 bg-white"
                      />
                      <input
                        type="number"
                        step="0.0001"
                        placeholder="Lon"
                        value={editCoords[f.identifier]?.lon ?? ""}
                        onChange={(e) =>
                          setEditCoords({
                            ...editCoords,
                            [f.identifier]: { ...editCoords[f.identifier], lon: e.target.value },
                          })
                        }
                        className="w-24 border border-slate-300 rounded px-2 py-1 bg-white"
                      />
                      <button
                        onClick={() => handleCorrectLocation(f.identifier)}
                        className="px-3 py-1 rounded bg-navy-800 text-white font-semibold hover:bg-navy-700"
                      >
                        Verify & Save
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
