import React, { useEffect, useState } from "react";
import { Download, FileCheck2, Eye, RefreshCw, GitCompare } from "lucide-react";
import { api } from "../api/client";

export default function AuditReports({ activeProjectId }) {
  const [reports, setReports] = useState([]);
  const [previewId, setPreviewId] = useState(null);
  const [v1, setV1] = useState("");
  const [v2, setV2] = useState("");
  const [cmpResult, setCmpResult] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [agentLogs, setAgentLogs] = useState([]);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    if (!activeProjectId) return;
    const [reps, revs, logs] = await Promise.all([
      api.listReports(activeProjectId),
      api.listReviews(activeProjectId),
      api.getAgentLogs(activeProjectId),
    ]);
    setReports(reps);
    setReviews(revs);
    setAgentLogs(logs);
    if (reps.length > 0 && !previewId) {
      setPreviewId(reps[0].id);
    }
    if (reps.length >= 2 && !v1 && !v2) {
      setV1(String(reps[1].id));
      setV2(String(reps[0].id));
    }
  };

  useEffect(() => {
    setPreviewId(null);
    setCmpResult(null);
    loadAll();
  }, [activeProjectId]);

  if (!activeProjectId) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
        Select an active project to generate, preview, and compare versioned PDF Audit Reports.
      </div>
    );
  }

  const handleGenerate = async () => {
    setBusy(true);
    try {
      const created = await api.generateReport(activeProjectId);
      await loadAll();
      setPreviewId(created.id);
    } finally {
      setBusy(false);
    }
  };

  const handleCompare = async () => {
    if (!v1 || !v2) return;
    const res = await api.compareReports(v1, v2);
    setCmpResult(res);
  };

  return (
    <div className="space-y-6">
      {/* Header & Generate Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
            <FileCheck2 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-navy-800">
              Engineering Audit Report Management (ReportLab PDF)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Generates versioned PDF reports with Title Page, Table of Contents, Document Inventory, Discrepancies, Evidence, Risk & HITL Review Trail.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleGenerate}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {busy ? "Generating..." : reports.length > 0 ? "Regenerate New Version" : "Generate Report v1.0"}
          </button>
          <a
            href={api.getReportPdfUrl(activeProjectId)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-slate-300 bg-white text-navy-800 text-xs font-semibold hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Quick Download Latest
          </a>
        </div>
      </div>

      {/* Report Versions & Inline Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-4">
          <h3 className="text-sm font-semibold text-navy-800">Report Versions ({reports.length})</h3>
          {reports.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              Click "Generate Report v1.0" to create your first versioned audit PDF.
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {reports.map((r) => (
                <div
                  key={r.id}
                  className={`p-3 rounded border text-xs ${
                    previewId === r.id ? "border-navy-800 bg-slate-50" : "border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-navy-800">v{r.version}.0 — {r.title}</span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {r.created_at.slice(0, 16).replace("T", " ")}
                    </span>
                  </div>
                  <div className="text-slate-600 mt-1 tabular-nums">
                    Findings: {r.summary?.total_discrepancies ?? 0} • Resolved/Accepted: {r.summary?.resolved_or_accepted ?? 0}
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    <button
                      onClick={() => setPreviewId(r.id)}
                      className="inline-flex items-center gap-1 text-navy-800 font-semibold hover:underline"
                    >
                      <Eye className="w-3.5 h-3.5" /> Preview
                    </button>
                    <a
                      href={api.getVersionedReportPdfUrl(r.id, true)}
                      className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" /> Download PDF
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Compare Report Versions */}
          {reports.length >= 2 && (
            <div className="border-t border-slate-200 pt-3 space-y-2 text-xs">
              <div className="font-semibold text-navy-800 flex items-center gap-1.5">
                <GitCompare className="w-4 h-4" /> Compare Report Versions
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={v1}
                  onChange={(e) => setV1(e.target.value)}
                  className="flex-1 border border-slate-300 rounded px-2 py-1 bg-white"
                >
                  {reports.map((r) => (
                    <option key={r.id} value={r.id}>v{r.version}.0</option>
                  ))}
                </select>
                <span>vs</span>
                <select
                  value={v2}
                  onChange={(e) => setV2(e.target.value)}
                  className="flex-1 border border-slate-300 rounded px-2 py-1 bg-white"
                >
                  {reports.map((r) => (
                    <option key={r.id} value={r.id}>v{r.version}.0</option>
                  ))}
                </select>
                <button
                  onClick={handleCompare}
                  className="px-3 py-1 rounded bg-navy-800 text-white font-semibold"
                >
                  Compare
                </button>
              </div>
              {cmpResult && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-1">
                  <div>
                    <b>v{cmpResult.v1.version}.0 → v{cmpResult.v2.version}.0</b>
                  </div>
                  <div>Discrepancies Delta: <b>{cmpResult.delta_discrepancies >= 0 ? "+" : ""}{cmpResult.delta_discrepancies}</b></div>
                  <div>Resolved/Accepted Delta: <b className="text-emerald-700">{cmpResult.delta_resolved >= 0 ? "+" : ""}{cmpResult.delta_resolved}</b></div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-navy-800 mb-2">PDF Report Preview</h3>
          {previewId ? (
            <iframe
              title="Audit Report Preview"
              src={api.getVersionedReportPdfUrl(previewId, false)}
              className="w-full h-[460px] border border-slate-200 rounded"
            />
          ) : (
            <div className="h-[460px] border border-slate-200 rounded bg-slate-50 flex items-center justify-center text-xs text-slate-400">
              Generate or select a report version on the left to preview it inline.
            </div>
          )}
        </div>
      </div>

      {/* Human-in-the-Loop Audit Trail */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-navy-800 mb-3">
          Human-in-the-Loop Reviewer Action History ({reviews.length})
        </h3>
        <div className="overflow-x-auto max-h-64 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="py-2 px-3">Timestamp</th>
                <th className="py-2 px-3">Finding</th>
                <th className="py-2 px-3">Action</th>
                <th className="py-2 px-3">Reviewer</th>
                <th className="py-2 px-3">Status Change</th>
                <th className="py-2 px-3">Comment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reviews.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No engineer review actions recorded for this project yet.
                  </td>
                </tr>
              ) : (
                reviews.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-3 tabular-nums text-slate-500">{r.created_at.slice(0, 19).replace("T", " ")}</td>
                    <td className="py-2 px-3 font-semibold text-navy-800">{r.finding_code}</td>
                    <td className="py-2 px-3 uppercase font-semibold text-emerald-700">{r.action}</td>
                    <td className="py-2 px-3">{r.reviewer_name}</td>
                    <td className="py-2 px-3">{r.previous_status} → {r.new_status}</td>
                    <td className="py-2 px-3 text-slate-600">{r.comment || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Agent Orchestration Trace */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-navy-800 mb-3">
          LangGraph Multi-Agent Execution Trace ({agentLogs.length} Steps)
        </h3>
        <div className="space-y-2 text-xs">
          {agentLogs.map((l) => (
            <div key={l.id} className="p-3 bg-slate-50 border border-slate-200 rounded flex items-start justify-between gap-4">
              <div>
                <span className="font-semibold text-navy-800">{l.agent_name}</span>
                <p className="text-slate-600 mt-0.5">{l.message}</p>
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                {l.created_at.slice(11, 19)} UTC
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
