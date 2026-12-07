import React, { useEffect, useState } from "react";
import { Upload, RefreshCw, Trash2, Eye, FileText, Play } from "lucide-react";
import { api } from "../api/client";
import { StatusBadge } from "../components/StatusBadge";

const DOC_CATEGORIES = [
  { value: "dpr_pdf", label: "DPR" },
  { value: "boq_excel", label: "BOQ" },
  { value: "tech_schedule", label: "Technical Schedule" },
  { value: "drawing_pdf", label: "Engineering Drawing" },
  { value: "cost_estimate", label: "Cost Estimate" },
];

const ENTITY_TYPES = [
  "",
  "bridge",
  "culvert",
  "underpass",
  "overpass",
  "road_section",
  "boq_item",
  "cost_component",
  "specification",
  "drawing",
  "highway",
];

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Documents({ activeProjectId }) {
  const [docs, setDocs] = useState([]);
  const [entities, setEntities] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [filterType, setFilterType] = useState("");
  const [docFilter, setDocFilter] = useState("");
  const [search, setSearch] = useState("");
  const [uploadCat, setUploadCat] = useState("dpr_pdf");
  const [dragActive, setDragActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");

  const loadAll = async () => {
    if (!activeProjectId) return;
    const [d, e] = await Promise.all([
      api.listDocuments(activeProjectId),
      api.listEntities(activeProjectId, filterType),
    ]);
    setDocs(d);
    setEntities(e);
    if (selectedDoc) {
      const updated = d.find((x) => x.id === selectedDoc.id);
      setSelectedDoc(updated || null);
    }
  };

  useEffect(() => {
    setSelectedDoc(null);
    loadAll();
  }, [activeProjectId, filterType]);

  if (!activeProjectId) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
        Select an active project from the left sidebar to upload, preview, and inspect engineering documents.
      </div>
    );
  }

  const handleFiles = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    setError("");
    setStatusMsg("");
    try {
      for (const f of Array.from(fileList)) {
        const up = await api.uploadDocument(activeProjectId, f, uploadCat);
        await api.reprocessDocument(up.id);
      }
      await loadAll();
      setStatusMsg(`Uploaded and extracted ${fileList.length} document(s).`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReprocess = async (docId) => {
    setBusy(true);
    setError("");
    try {
      const res = await api.reprocessDocument(docId);
      await loadAll();
      setStatusMsg(`Reprocessed document: ${res.entities_extracted} entities extracted.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (docId) => {
    setBusy(true);
    setError("");
    try {
      await api.deleteDocument(docId);
      if (selectedDoc?.id === docId) setSelectedDoc(null);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRunFullValidation = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await api.validateProject(activeProjectId);
      await loadAll();
      setStatusMsg(
        `Full 7-Agent Validation complete: ${res.audit_summary.total_entities} entities, ${res.audit_summary.total_discrepancies} findings.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const filteredDocs = docs.filter(
    (d) =>
      (!docFilter || d.doc_type === docFilter) &&
      (!search || d.filename.toLowerCase().includes(search.toLowerCase()))
  );

  const visibleEntities = entities.filter((e) => {
    if (selectedDoc && e.document_id !== selectedDoc.id) return false;
    if (!search) return true;
    return (
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.identifier.toLowerCase().includes(search.toLowerCase()) ||
      e.source_doc.toLowerCase().includes(search.toLowerCase())
    );
  });

  const isPreviewablePdf = selectedDoc?.filename?.toLowerCase().endsWith(".pdf");
  const isPreviewableImage = /\.(png|jpg|jpeg|tif|tiff|bmp)$/i.test(selectedDoc?.filename || "");

  return (
    <div className="space-y-6">
      {error && <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded text-xs">{error}</div>}
      {statusMsg && <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded text-xs">{statusMsg}</div>}

      {/* Drag & Drop Upload + Category Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-navy-800">Document Upload & Extraction Pipeline</h2>
            <p className="text-xs text-slate-500">
              Supports PDF (PyMuPDF + OCR), XLSX/XLS/CSV (Pandas & OpenPyXL), PNG/JPG (OpenCV + PaddleOCR), DXF (ezdxf), PPTX.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <select
              value={uploadCat}
              onChange={(e) => setUploadCat(e.target.value)}
              className="border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium"
            >
              {DOC_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  Category: {c.label}
                </option>
              ))}
            </select>
            <button
              onClick={handleRunFullValidation}
              disabled={busy || docs.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {busy ? "Processing..." : "Run Cross-Document Validation"}
            </button>
          </div>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center border-2 border-dashed rounded-lg py-6 px-4 cursor-pointer transition-colors ${
            dragActive ? "border-emerald-600 bg-emerald-50/50" : "border-slate-300 bg-slate-50 hover:bg-slate-100/70"
          }`}
        >
          <Upload className="w-6 h-6 text-navy-800 mb-1.5" />
          <span className="text-xs font-semibold text-navy-800">
            Drag & drop engineering documents here, or click to browse
          </span>
          <span className="text-[11px] text-slate-500 mt-0.5">
            Files are immediately parsed and indexed with page/sheet/cell provenance
          </span>
          <input
            type="file"
            multiple
            accept=".pdf,.xlsx,.xls,.xlsm,.csv,.png,.jpg,.jpeg,.tif,.tiff,.dxf,.pptx"
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
          />
        </label>
      </div>

      {/* Uploaded Documents Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-sm font-semibold text-navy-800">
            Uploaded Documents ({filteredDocs.length})
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <select
              value={docFilter}
              onChange={(e) => setDocFilter(e.target.value)}
              className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
            >
              <option value="">All Categories</option>
              {DOC_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Search filename or entity..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="border border-slate-300 rounded px-2.5 py-1.5 w-52"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">File Name</th>
                <th className="py-2 px-3">Category</th>
                <th className="py-2 px-3">Size</th>
                <th className="py-2 px-3">Upload Date</th>
                <th className="py-2 px-3">Processing</th>
                <th className="py-2 px-3">Extracted</th>
                <th className="py-2 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    No documents uploaded yet.
                  </td>
                </tr>
              ) : (
                filteredDocs.map((d) => (
                  <tr
                    key={d.id}
                    className={selectedDoc?.id === d.id ? "bg-emerald-50/50" : "hover:bg-slate-50"}
                  >
                    <td className="py-2 px-3 font-medium text-navy-800">{d.filename}</td>
                    <td className="py-2 px-3">{d.doc_type}</td>
                    <td className="py-2 px-3 tabular-nums">{formatBytes(d.file_size)}</td>
                    <td className="py-2 px-3 tabular-nums text-slate-500">
                      {d.uploaded_at.slice(0, 16).replace("T", " ")}
                    </td>
                    <td className="py-2 px-3">
                      <StatusBadge status={d.status} />
                      {d.error_message && (
                        <div className="text-[10px] text-red-600 mt-0.5">{d.error_message}</div>
                      )}
                    </td>
                    <td className="py-2 px-3 tabular-nums">
                      {d.summary?.entity_count ?? 0} entities ({d.page_count} pg/sh)
                    </td>
                    <td className="py-2 px-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => setSelectedDoc(selectedDoc?.id === d.id ? null : d)}
                        className="inline-flex items-center gap-1 text-navy-800 font-semibold hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {selectedDoc?.id === d.id ? "Close" : "Inspect"}
                      </button>
                      <button
                        onClick={() => handleReprocess(d.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
                        title="Reprocess document"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(d.id)}
                        disabled={busy}
                        className="inline-flex items-center text-red-600 hover:text-red-800"
                        title="Delete document"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Side-by-Side Document Preview & Extracted Entities */}
      <div className={`grid grid-cols-1 ${selectedDoc ? "lg:grid-cols-12" : ""} gap-6`}>
        {selectedDoc && (
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-navy-800 truncate">
                Document Preview: {selectedDoc.filename}
              </h3>
              <span className="text-[11px] text-slate-500">
                {selectedDoc.ocr_used ? "OCR Applied" : "Native Parse"}
              </span>
            </div>
            {isPreviewablePdf ? (
              <iframe
                title={selectedDoc.filename}
                src={api.getDocumentFileUrl(selectedDoc.id)}
                className="w-full h-[500px] border border-slate-200 rounded"
              />
            ) : isPreviewableImage ? (
              <img
                src={api.getDocumentFileUrl(selectedDoc.id)}
                alt={selectedDoc.filename}
                className="w-full max-h-[500px] object-contain border border-slate-200 rounded bg-slate-50"
              />
            ) : (
              <div className="h-[500px] border border-slate-200 rounded bg-slate-50 flex flex-col items-center justify-center p-6 text-center text-xs text-slate-600">
                <FileText className="w-10 h-10 text-navy-800 mb-2" />
                <div className="font-semibold text-navy-800">{selectedDoc.filename}</div>
                <p className="mt-1">
                  Format: <b>{selectedDoc.summary?.format || selectedDoc.doc_type}</b> • Pages/Sheets:{" "}
                  <b>{selectedDoc.page_count}</b>
                </p>
                <p className="mt-2 text-slate-500">
                  Tabular & CAD entities extracted from this file are shown in the structured table on the right.
                </p>
              </div>
            )}
          </div>
        )}

        <div className={`${selectedDoc ? "lg:col-span-7" : ""} bg-white border border-slate-200 rounded-lg p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 className="text-sm font-semibold text-navy-800">
              Extracted Engineering Entities ({visibleEntities.length})
              {selectedDoc ? ` — ${selectedDoc.filename}` : ""}
            </h2>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="text-xs border border-slate-300 rounded px-2.5 py-1.5 bg-white"
            >
              {ENTITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t ? t.replace("_", " ").toUpperCase() : "All Entity Types"}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3">Identifier</th>
                  <th className="py-2 px-3">Name / Details</th>
                  <th className="py-2 px-3">Source</th>
                  <th className="py-2 px-3">Page / Sheet / Cell</th>
                  <th className="py-2 px-3">Conf.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleEntities.slice(0, 300).map((e) => (
                  <tr key={e.id} className={e.uncertainty_flag ? "bg-amber-50/50" : "hover:bg-slate-50"}>
                    <td className="py-2 px-3 font-medium uppercase text-[11px] text-slate-600">
                      {e.entity_type}
                    </td>
                    <td className="py-2 px-3 font-semibold text-navy-800">{e.identifier}</td>
                    <td className="py-2 px-3 max-w-xs truncate" title={e.raw_text}>
                      {e.name}
                      {e.uncertainty_flag && (
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded">
                          Verify
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{e.source_doc}</td>
                    <td className="py-2 px-3 tabular-nums text-slate-600">
                      {e.page_number ? `p.${e.page_number}` : ""} {e.sheet_name} {e.cell_ref}
                    </td>
                    <td className="py-2 px-3 tabular-nums">{Math.round(e.confidence * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
