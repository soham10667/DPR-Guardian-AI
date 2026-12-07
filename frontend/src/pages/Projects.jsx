import React, { useEffect, useState } from "react";
import { Upload, Play, Trash2, Plus, Sparkles } from "lucide-react";
import { api } from "../api/client";
import { StatusBadge } from "../components/StatusBadge";

const DOC_TYPES = [
  { value: "dpr_pdf", label: "DPR Main Report (PDF)" },
  { value: "tech_schedule", label: "Technical / Bridge Schedule (Excel/PDF)" },
  { value: "boq_excel", label: "BOQ Spreadsheet (Excel)" },
  { value: "cost_estimate", label: "Cost Estimate (Excel/PDF)" },
  { value: "drawing_pdf", label: "Engineering Drawing (PDF)" },
  { value: "drawing_cad", label: "CAD Drawing (.dxf)" },
  { value: "scanned_doc", label: "Scanned Document (PDF/Image)" },
];

export default function Projects({ projects, activeProjectId, onSelectProject, onProjectsChanged }) {
  const [form, setForm] = useState({
    name: "",
    highway_code: "",
    corridor: "",
    state: "",
    total_length_km: "",
    description: "",
  });
  const [docs, setDocs] = useState([]);
  const [docType, setDocType] = useState("dpr_pdf");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const loadDocs = async (pid) => {
    if (!pid) {
      setDocs([]);
      return;
    }
    try {
      const d = await api.listDocuments(pid);
      setDocs(d);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    onProjectsChanged();
  }, []);

  useEffect(() => {
    loadDocs(activeProjectId);
  }, [activeProjectId]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const created = await api.createProject({
        ...form,
        total_length_km: parseFloat(form.total_length_km) || 0,
      });
      await onProjectsChanged();
      onSelectProject(created.id);
      setForm({ name: "", highway_code: "", corridor: "", state: "", total_length_km: "", description: "" });
      setMsg(`Created project ${created.highway_code}: ${created.name}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!activeProjectId || !file) return;
    setBusy(true);
    setError("");
    setMsg("");
    try {
      await api.uploadDocument(activeProjectId, file, docType);
      setFile(null);
      await loadDocs(activeProjectId);
      await onProjectsChanged();
      setMsg("Document uploaded successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleValidate = async () => {
    if (!activeProjectId) return;
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const res = await api.validateProject(activeProjectId);
      await loadDocs(activeProjectId);
      await onProjectsChanged();
      setMsg(
        `Validation complete: ${res.audit_summary.total_entities} entities extracted, ${res.audit_summary.total_discrepancies} discrepancies detected.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadDataset = async (loaderFn, label) => {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const res = await loaderFn();
      await onProjectsChanged();
      onSelectProject(res.project_id);
      await loadDocs(res.project_id);
      setMsg(`Loaded ${label} (${res.files_loaded.length} real files) and executed 7-agent validation.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (pid) => {
    setBusy(true);
    try {
      await api.deleteProject(pid);
      if (activeProjectId === pid) onSelectProject(null);
      await onProjectsChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded text-sm">{error}</div>}
      {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded text-sm">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create Project */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-navy-800">Create Highway Project Workspace</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleLoadDataset(api.loadNh753bDataset, "NH-753B Official Dataset")}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-navy-800 text-white hover:bg-navy-700 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Load NH-753B
              </button>
              <button
                type="button"
                onClick={() => handleLoadDataset(api.loadNh44Demo, "NH-44 Demo")}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Load NH-44 Demo
              </button>
            </div>
          </div>
          <form onSubmit={handleCreate} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Highway Code *</label>
                <input
                  required
                  placeholder="e.g., NH-48"
                  value={form.highway_code}
                  onChange={(e) => setForm({ ...form, highway_code: e.target.value })}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Total Length (km)</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="42.5"
                  value={form.total_length_km}
                  onChange={(e) => setForm({ ...form, total_length_km: e.target.value })}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Project Name *</label>
              <input
                required
                placeholder="e.g., Six-Laning of Pune - Satara Section"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Corridor</label>
                <input
                  placeholder="Golden Quadrilateral"
                  value={form.corridor}
                  onChange={(e) => setForm({ ...form, corridor: e.target.value })}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">State</label>
                <input
                  placeholder="Maharashtra"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-navy-800 text-white font-semibold hover:bg-navy-700 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Create Workspace
            </button>
          </form>
        </div>

        {/* Upload Documents & Run Pipeline */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-navy-800 mb-1">Upload Project Documents</h2>
            <p className="text-xs text-slate-500 mb-4">
              Supported: PDF (PyMuPDF + OCR), Excel .xlsx (OpenPyXL), CAD .dxf (ezdxf), Scanned Images.
            </p>
            {!activeProjectId ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600 space-y-2">
                <p>Select an existing project below or create a new workspace on the left to enable file uploads:</p>
                {projects.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => e.target.value && onSelectProject(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-navy-800 font-medium"
                  >
                    <option value="">-- Choose a Highway Project to Upload To --</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.highway_code} — {p.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              <form onSubmit={handleUpload} className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Document Category</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  >
                    {DOC_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Select File</label>
                  <input
                    type="file"
                    accept=".pdf,.xlsx,.xls,.xlsm,.pptx,.dxf,.png,.jpg,.jpeg,.tif,.tiff"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="w-full text-xs"
                  />
                </div>
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={busy || !file}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-slate-300 bg-white text-navy-800 font-semibold hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" />
                    Upload Document
                  </button>
                  <button
                    type="button"
                    onClick={handleValidate}
                    disabled={busy || docs.length === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <Play className="w-4 h-4" />
                    {busy ? "Running Agents..." : "Run Multi-Agent Validation"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Uploaded Documents for Active Project */}
      {activeProjectId && (
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-navy-800 mb-3">
            Uploaded Documents ({docs.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Filename</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3">Pages/Sheets</th>
                  <th className="py-2 px-3">OCR Used</th>
                  <th className="py-2 px-3">Extracted Entities</th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      No documents uploaded to this project yet.
                    </td>
                  </tr>
                ) : (
                  docs.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2 px-3 font-medium text-navy-800">{d.filename}</td>
                      <td className="py-2 px-3">{d.doc_type}</td>
                      <td className="py-2 px-3 tabular-nums">{d.page_count}</td>
                      <td className="py-2 px-3">{d.ocr_used ? "Yes" : "No"}</td>
                      <td className="py-2 px-3 tabular-nums">{d.summary?.entity_count ?? 0}</td>
                      <td className="py-2 px-3">
                        <StatusBadge status={d.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* All Projects List */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-navy-800 mb-3">All Highway Workspaces</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">Code</th>
                <th className="py-2 px-3">Project Name</th>
                <th className="py-2 px-3">Length</th>
                <th className="py-2 px-3">Docs</th>
                <th className="py-2 px-3">Findings</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projects.map((p) => (
                <tr key={p.id} className={p.id === activeProjectId ? "bg-emerald-50/40" : ""}>
                  <td className="py-2 px-3 font-semibold">{p.highway_code}</td>
                  <td className="py-2 px-3">{p.name}</td>
                  <td className="py-2 px-3 tabular-nums">{p.total_length_km} km</td>
                  <td className="py-2 px-3 tabular-nums">{p.document_count}</td>
                  <td className="py-2 px-3 tabular-nums">{p.discrepancy_count}</td>
                  <td className="py-2 px-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="py-2 px-3 text-right space-x-2">
                    <button
                      onClick={() => onSelectProject(p.id)}
                      className="text-emerald-700 font-semibold hover:underline"
                    >
                      Select
                    </button>
                    <button
                      onClick={() => handleDelete(p.id)}
                      className="text-red-600 hover:text-red-800 inline-flex items-center"
                      title="Delete project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
