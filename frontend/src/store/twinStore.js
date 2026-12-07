import { create } from "zustand";

export const useTwinStore = create((set) => ({
  selectedStructure: null,
  hoveredId: null,
  typeFilter: "",
  severityFilter: "",
  searchQuery: "",

  // Camera & View
  cameraMode: "perspective", // perspective | top | side | focus | reset | flyover
  cameraTrigger: 0,

  // Visualisation Toggles
  envMode: "daylight", // daylight | golden | overcast | night
  showLabels: true,
  showIssueHighlights: true,
  lowQualityMode: false,
  explodedView: false,
  customModelUrl: "",

  // Traffic Simulation
  trafficEnabled: false,
  trafficPaused: false,
  trafficSpeed: 1.0,
  trafficDensity: 12,

  setSelectedStructure: (structure) =>
    set({ selectedStructure: structure, explodedView: false }),
  focusStructure: (structure) =>
    set((s) => ({
      selectedStructure: structure,
      cameraMode: "focus",
      cameraTrigger: s.cameraTrigger + 1,
    })),
  setHoveredId: (id) => set({ hoveredId: id }),
  setTypeFilter: (typeFilter) => set({ typeFilter }),
  setSeverityFilter: (severityFilter) => set({ severityFilter }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),

  setCameraMode: (cameraMode) =>
    set((s) => ({ cameraMode, cameraTrigger: s.cameraTrigger + 1 })),
  setEnvMode: (envMode) => set({ envMode }),
  toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),
  toggleIssueHighlights: () =>
    set((s) => ({ showIssueHighlights: !s.showIssueHighlights })),
  toggleLowQualityMode: () =>
    set((s) => ({ lowQualityMode: !s.lowQualityMode })),
  toggleExplodedView: () => set((s) => ({ explodedView: !s.explodedView })),
  setCustomModelUrl: (customModelUrl) => set({ customModelUrl }),

  toggleTraffic: () => set((s) => ({ trafficEnabled: !s.trafficEnabled })),
  toggleTrafficPaused: () => set((s) => ({ trafficPaused: !s.trafficPaused })),
  setTrafficSpeed: (trafficSpeed) => set({ trafficSpeed }),
  setTrafficDensity: (trafficDensity) => set({ trafficDensity }),

  resetFilters: () =>
    set({
      typeFilter: "",
      severityFilter: "",
      searchQuery: "",
      selectedStructure: null,
      explodedView: false,
    }),
}));
