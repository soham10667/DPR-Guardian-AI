const API_BASE = "/api";

async function request(path, options = {}) {
  const token = localStorage.getItem("dpr_token");
  const headers = { ...(options.headers || {}) };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let errText = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      errText = data.detail || JSON.stringify(data);
    } catch {
      errText = await res.text();
    }
    throw new Error(errText || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  auth: {
    login: (body) =>
      request("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    register: (body) =>
      request("/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    forgotPassword: (email) =>
      request("/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      }),
    me: () => request("/auth/me"),
    logout: () => request("/auth/logout", { method: "POST" }),
  },
  health: () => request("/health"),
  getDashboard: () => request("/dashboard"),
  listProjects: () => request("/projects"),
  createProject: (body) =>
    request("/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  getProject: (id) => request(`/projects/${id}`),
  deleteProject: (id) => request(`/projects/${id}`, { method: "DELETE" }),
  loadNh44Demo: () => request("/projects/demo/load-nh44", { method: "POST" }),
  loadNh753bDataset: () => request("/projects/demo/load-nh753b", { method: "POST" }),
  listDocuments: (projectId) => request(`/projects/${projectId}/documents`),
  uploadDocument: (projectId, file, docType) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("doc_type", docType);
    return request(`/projects/${projectId}/documents`, {
      method: "POST",
      body: fd,
    });
  },
  getDocumentFileUrl: (docId) => `${API_BASE}/documents/${docId}/file`,
  deleteDocument: (docId) => request(`/documents/${docId}`, { method: "DELETE" }),
  reprocessDocument: (docId) => request(`/documents/${docId}/reprocess`, { method: "POST" }),
  validateProject: (projectId) => request(`/projects/${projectId}/validate`, { method: "POST" }),
  getAgentLogs: (projectId) => request(`/projects/${projectId}/agent-logs`),
  listEntities: (projectId, entityType = "") =>
    request(`/projects/${projectId}/entities${entityType ? `?entity_type=${encodeURIComponent(entityType)}` : ""}`),
  getKnowledgeGraph: (projectId) => request(`/projects/${projectId}/knowledge-graph`),
  getDigitalTwin: (projectId) => request(`/projects/${projectId}/digital-twin`),
  getGisData: (projectId) => request(`/projects/${projectId}/gis`),
  correctStructureLocation: (projectId, identifier, lat, lon) =>
    request(`/projects/${projectId}/structures/${encodeURIComponent(identifier)}/correct-location`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lat: Number(lat), lon: Number(lon) }),
    }),
  listDiscrepancies: (projectId) => request(`/projects/${projectId}/discrepancies`),
  investigateDiscrepancy: (discId) => request(`/discrepancies/${discId}/investigate`, { method: "POST" }),
  reviewDiscrepancy: (discId, body) =>
    request(`/discrepancies/${discId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listReviews: (projectId) => request(`/projects/${projectId}/reviews`),
  simulateWhatIf: (projectId, body) =>
    request(`/projects/{projectId}/simulate`.replace("{projectId}", projectId), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  listScenarios: (projectId) => request(`/projects/${projectId}/scenarios`),
  saveScenario: (projectId, name, payload) =>
    request(`/projects/${projectId}/scenarios`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, payload }),
    }),
  listReports: (projectId) => request(`/projects/${projectId}/reports`),
  generateReport: (projectId) => request(`/projects/${projectId}/reports/generate`, { method: "POST" }),
  getVersionedReportPdfUrl: (reportId, download = false) =>
    `${API_BASE}/reports/${reportId}/pdf${download ? "?download=true" : ""}`,
  compareReports: (v1, v2) => request(`/reports/compare?v1=${v1}&v2=${v2}`),
  getReportPdfUrl: (projectId) => `${API_BASE}/projects/${projectId}/report/pdf`,
};
