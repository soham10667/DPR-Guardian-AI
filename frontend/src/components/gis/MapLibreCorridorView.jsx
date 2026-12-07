import React, { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import * as turf from "@turf/turf";

const SEV_COLOR = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#d97706",
  Low: "#0284c7",
  None: "#059669", // Deep Emerald for Validated
};

function getWhiteEngineeringSvg(nodeType) {
  if (nodeType === "bridge") {
    return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10h20"/><path d="M4 10v6"/><path d="M20 10v6"/><path d="M4 16c2.5-3.5 5.5-3.5 8 0 2.5-3.5 5.5-3.5 8 0"/><path d="M2 7h20"/></svg>`;
  }
  if (nodeType === "culvert") {
    return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="9" cy="12" r="2.2"/><circle cx="15" cy="12" r="2.2"/></svg>`;
  }
  if (nodeType === "underpass") {
    return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h18"/><path d="M5 8v10"/><path d="M19 8v10"/><path d="M9 18v-5a3 3 0 0 1 6 0v5"/></svg>`;
  }
  // Flyover / Overpass
  return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 15c5-6 15-6 20 0"/><path d="M12 9v9"/><path d="M6 12v6"/><path d="M18 12v6"/></svg>`;
}

function getRasterStyle(mode) {
  if (mode === "satellite") {
    return {
      version: 8,
      sources: {
        esri: {
          type: "raster",
          tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
          tileSize: 256,
          attribution: "Esri World Imagery",
        },
      },
      layers: [{ id: "esri-sat", type: "raster", source: "esri" }],
    };
  }
  if (mode === "hybrid") {
    return {
      version: 8,
      sources: {
        esri: {
          type: "raster",
          tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
          tileSize: 256,
        },
        labels: {
          type: "raster",
          tiles: ["https://a.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}.png"],
          tileSize: 256,
        },
      },
      layers: [
        { id: "esri-sat", type: "raster", source: "esri" },
        { id: "carto-labels", type: "raster", source: "labels" },
      ],
    };
  }
  if (mode === "terrain") {
    return {
      version: 8,
      sources: {
        topo: {
          type: "raster",
          tiles: ["https://a.tile.opentopomap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
          attribution: "OpenTopoMap",
        },
      },
      layers: [{ id: "topo-layer", type: "raster", source: "topo" }],
    };
  }
  return {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        attribution: "&copy; OpenStreetMap contributors",
      },
    },
    layers: [{ id: "osm-layer", type: "raster", source: "osm" }],
  };
}

export default function MapLibreCorridorView({
  allGeoStructures,
  visibleStructures,
  routeGeojson,
  indiaBoundaryGeojson,
  selected,
  onSelect,
  mapMode,
  showAlignment,
  showIndiaBoundary,
  resetTrigger,
  measureMode,
  measurePoints,
  onAddMeasurePoint,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const endpointMarkersRef = useRef([]);
  const measureMarkersRef = useRef([]);
  const [zoomLevel, setZoomLevel] = useState(10.5);

  useEffect(() => {
    if (!containerRef.current) return;
    const center =
      allGeoStructures.length > 0
        ? [allGeoStructures[0].lon, allGeoStructures[0].lat]
        : [78.95, 21.05];

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getRasterStyle(mapMode),
      center,
      zoom: 10.5,
      pitch: mapMode === "terrain" ? 55 : 20,
      bearing: mapMode === "terrain" ? -16 : 0,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-left");
    map.on("zoomend", () => setZoomLevel(map.getZoom()));

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      endpointMarkersRef.current.forEach((m) => m.remove());
      measureMarkersRef.current.forEach((m) => m.remove());
      map.remove();
      mapRef.current = null;
    };
  }, [mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handleClick = (e) => {
      if (!measureMode) return;
      onAddMeasurePoint([e.lngLat.lng, e.lngLat.lat]);
    };
    map.on("click", handleClick);
    map.getCanvas().style.cursor = measureMode ? "crosshair" : "";
    return () => {
      map.off("click", handleClick);
    };
  }, [measureMode, onAddMeasurePoint]);

  // Draw India Boundary + Prominent Highway Route + Measurement Line
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const drawSources = () => {
      if (indiaBoundaryGeojson) {
        if (!map.getSource("india-boundary")) {
          map.addSource("india-boundary", { type: "geojson", data: indiaBoundaryGeojson });
          map.addLayer({
            id: "india-boundary-line",
            type: "line",
            source: "india-boundary",
            paint: { "line-color": "#0f2744", "line-width": 1.5, "line-dasharray": [4, 3], "line-opacity": 0.45 },
          });
        } else {
          map.getSource("india-boundary").setData(indiaBoundaryGeojson);
        }
        if (map.getLayer("india-boundary-line")) {
          map.setLayoutProperty("india-boundary-line", "visibility", showIndiaBoundary ? "visible" : "none");
        }
      }

      const sortedGeo = [...allGeoStructures]
        .filter((s) => s.lat != null && s.lon != null)
        .sort((a, b) => (a.chainage_km || 0) - (b.chainage_km || 0));

      const lineData =
        routeGeojson && routeGeojson.geometry?.coordinates?.length >= 2
          ? routeGeojson
          : sortedGeo.length >= 2
          ? turf.lineString(sortedGeo.map((s) => [s.lon, s.lat]))
          : null;

      if (lineData) {
        if (!map.getSource("corridor-route")) {
          map.addSource("corridor-route", { type: "geojson", data: lineData });
          map.addLayer({
            id: "corridor-glow",
            type: "line",
            source: "corridor-route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#10b981", "line-width": 13, "line-opacity": 0.32 },
          });
          map.addLayer({
            id: "corridor-line",
            type: "line",
            source: "corridor-route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#0f2744", "line-width": 6 },
          });
          map.addLayer({
            id: "corridor-centerline",
            type: "line",
            source: "corridor-route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#34d399", "line-width": 2, "line-dasharray": [3, 2] },
          });
        } else {
          map.getSource("corridor-route").setData(lineData);
        }
        const vis = showAlignment ? "visible" : "none";
        ["corridor-glow", "corridor-line", "corridor-centerline"].forEach((lid) => {
          if (map.getLayer(lid)) map.setLayoutProperty(lid, "visibility", vis);
        });
      }

      const mData =
        measurePoints.length >= 2
          ? turf.lineString(measurePoints)
          : { type: "FeatureCollection", features: [] };
      if (!map.getSource("measure-route")) {
        map.addSource("measure-route", { type: "geojson", data: mData });
        map.addLayer({
          id: "measure-line",
          type: "line",
          source: "measure-route",
          paint: { "line-color": "#059669", "line-width": 3, "line-dasharray": [2, 2] },
        });
      } else {
        map.getSource("measure-route").setData(mData);
      }

      endpointMarkersRef.current.forEach((m) => m.remove());
      endpointMarkersRef.current = [];
      if (sortedGeo.length >= 2 && showAlignment) {
        const start = sortedGeo[0];
        const end = sortedGeo[sortedGeo.length - 1];
        [
          { pt: start, tag: `START • Km ${start.chainage || "0+000"}`, bg: "#0f2744" },
          { pt: end, tag: `END • Km ${end.chainage || ""}`, bg: "#059669" },
        ].forEach(({ pt, tag, bg }) => {
          const el = document.createElement("div");
          el.style.background = bg;
          el.className =
            "px-2 py-0.5 rounded-full text-[9px] font-bold text-white shadow border border-white whitespace-nowrap pointer-events-none";
          el.textContent = tag;
          const m = new maplibregl.Marker({ element: el, offset: [0, 22] })
            .setLngLat([pt.lon, pt.lat])
            .addTo(map);
          endpointMarkersRef.current.push(m);
        });
      }
    };

    const safeDraw = () => {
      try {
        if (map.getStyle()) drawSources();
      } catch {
        // Wait for style.load
      }
    };

    safeDraw();
    map.on("style.load", safeDraw);
    map.on("load", safeDraw);
    return () => {
      map.off("style.load", safeDraw);
      map.off("load", safeDraw);
    };
  }, [allGeoStructures, routeGeojson, indiaBoundaryGeojson, showAlignment, showIndiaBoundary, measurePoints, mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || allGeoStructures.length < 2) return;
    const bounds = new maplibregl.LngLatBounds();
    allGeoStructures.forEach((s) => bounds.extend([s.lon, s.lat]));
    map.fitBounds(bounds, { padding: 65, duration: 800 });
  }, [allGeoStructures, resetTrigger, mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selected || selected.lat == null || selected.lon == null) return;
    map.flyTo({
      center: [selected.lon, selected.lat],
      zoom: 13.5,
      pitch: mapMode === "terrain" ? 58 : 32,
      duration: 850,
    });
  }, [selected, mapMode]);

  // Render premium emerald/status SVG markers with decluttered labels
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    visibleStructures.forEach((s) => {
      if (s.lat == null || s.lon == null) return;
      const color = SEV_COLOR[s.max_severity] || SEV_COLOR.None;
      const isSelected = selected?.identifier === s.identifier;
      const isCritical = s.max_severity === "Critical";
      const isDerived = s.location_status === "chainage_derived";
      const showLabel = isSelected || isCritical || zoomLevel >= 12.5;

      const el = document.createElement("div");
      el.className = "relative flex flex-col items-center cursor-pointer group";
      el.innerHTML = `
        <div class="relative flex items-center justify-center">
          ${
            isCritical
              ? `<span style="background:${color}" class="absolute w-10 h-10 rounded-full opacity-40 animate-ping"></span>`
              : `<span style="background:${color}" class="absolute w-9 h-9 rounded-full opacity-20"></span>`
          }
          <div style="background:${color}; border: ${
        isSelected ? "2.5px solid #0f2744" : isDerived ? "2px dashed #ffffff" : "2px solid #ffffff"
      }; transform: ${isSelected ? "scale(1.2)" : "scale(1)"}"
               class="relative w-7 h-7 rounded-full shadow-md flex items-center justify-center transition-transform group-hover:scale-110">
            ${getWhiteEngineeringSvg(s.node_type)}
          </div>
        </div>
        ${
          showLabel
            ? `<div style="border-color:${isSelected ? "#0f2744" : "#cbd5e1"}"
                    class="mt-0.5 px-1.5 py-0.5 rounded bg-white/95 border text-[9px] font-bold text-navy-800 shadow-sm whitespace-nowrap">
                 ${s.identifier}${s.chainage ? ` • ${s.chainage}` : ""}
               </div>`
            : ""
        }
      `;
      el.title = `${s.identifier} (${s.node_type}) • Km ${s.chainage || "-"} • ${
        isDerived ? "Chainage-Derived" : "GPS-Verified"
      }`;
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (measureMode) {
          onAddMeasurePoint([s.lon, s.lat]);
        } else {
          onSelect(s);
        }
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([s.lon, s.lat]).addTo(map);
      markersRef.current.push(marker);
    });
  }, [visibleStructures, selected, measureMode, mapMode, zoomLevel]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    measureMarkersRef.current.forEach((m) => m.remove());
    measureMarkersRef.current = [];

    measurePoints.forEach((pt, i) => {
      const el = document.createElement("div");
      el.className = "w-5 h-5 rounded-full bg-emerald-600 border-2 border-white text-white text-[9px] font-bold flex items-center justify-center shadow";
      el.textContent = String(i + 1);
      const m = new maplibregl.Marker({ element: el }).setLngLat(pt).addTo(map);
      measureMarkersRef.current.push(m);
    });
  }, [measurePoints, mapMode]);

  return (
    <div className="relative w-full h-full min-h-[520px] rounded-lg overflow-hidden">
      <div ref={containerRef} className="w-full h-full min-h-[520px]" />
      <div className="absolute bottom-10 left-3 z-10 bg-white/95 border border-slate-200 rounded-md px-2.5 py-1.5 shadow-sm flex flex-wrap items-center gap-3 text-[10px] font-semibold text-navy-800">
        <span className="flex items-center gap-1">
          <span className="w-4 h-1.5 rounded bg-[#0f2744] inline-block border border-emerald-400"></span>
          Highway Route
        </span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#059669]"></span>Validated</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-600"></span>Critical</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-600"></span>High</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full border border-dashed border-slate-500 bg-[#059669]"></span>Chainage-Derived</span>
      </div>
    </div>
  );
}
