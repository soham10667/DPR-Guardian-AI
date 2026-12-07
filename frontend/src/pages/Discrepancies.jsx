import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Check, X, Edit3, AlertTriangle, MessageSquare, CheckCircle } from "lucide-react";
import { api } from "../api/client";
import { SeverityBadge, StatusBadge } from "../components/StatusBadge";

export default function Discrepancies({ activeProjectId }) {
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [sevFilter, setSevFilter] = useState("");
  const [search, setSearch] = useState("");
  const [comment, setComment] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [editFields, setEditFields] = useState({ original_value: "", compared_value: "", suggested_action: "" });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!activeProjectId) return;
    const data = await api.listDiscrepancies(activeProjectId);
    setItems(data);
    const compParam = searchParams.get("component");
    if (selected) {
      const updated = data.find((d) => d.id === selected.id);
      if (updated) setSelected(updated);
    } else if (compParam) {
      const match = data.find((d) => d.affected_component?.toUpperCase() === compParam.toUpperCase());
      setSelected(match || data[0] || null);
    } else if (data.length > 0) {
      setSelected(data[0]);
    }
  };

  useEffect(() => {
    setSelected(null);
    load();
  }, [activeProjectId, searchParams]);

  if (!activeProjectId) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
        Select an active project to inspect detected cross-document discrepancies.
      </div>
    );
  }

  const counts = {
    total: items.length,
    critical: items.filter((d) => d.severity === "Critical").length,
    high: items.filter((d) => d.severity === "High").length,
    medium: items.filter((d) => d.severity === "Medium").length,
    low: items.filter((d) => d.severity === "Low").length,
    resolved: items.filter((d) => d.investigation_status === "resolved" || d.investigation_status === "accepted").length,
  };

  const filtered = items.filter(
    (d) =>
      (!sevFilter || d.severity === sevFilter) &&
      (!search ||
        d.finding_code.toLowerCase().includes(search.toLowerCase()) ||
        d.title.toLowerCase().includes(search.toLowerCase()) ||
        d.affected_component.toLowerCase().includes(search.toLowerCase()))
  );

  const handleInvestigate = async (discId) => {
    setBusy(true);
    try {
      await api.investigateDiscrepancy(discId);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (action) => {
    if (!selected) return;
    setBusy(true);
    try {
      await api.reviewDiscrepancy(selected.id, {
        action,
        reviewer_name: "Chief Highway Engineer",
        comment,
        edited_fields: action === "edit" ? editFields : {},
      });
      setComment("");
      setEditMode(false);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 6 Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Total Findings", value: counts.total, color: "text-navy-800" },
          { label: "Critical", value: counts.critical, color: "text-red-700" },
          { label: "High Priority", value: counts.high, color: "text-orange-700" },
          { label: "Medium Priority", value: counts.medium, color: "text-amber-700" },
          { label: "Low Priority", value: counts.low, color: "text-sky-700" },
          { label: "Resolved / Accepted", value: counts.resolved, color: "text-emerald-700" },
        ].map((c) => (
          <div key={c.label} className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">{c.label}</div>
            <div className={`text-2xl font-bold mt-1 tabular-nums ${c.color}`}>{c.value}</div>
          </div>
        ))}
      </div>

      {/* Detailed Findings Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-sm font-semibold text-navy-800">Cross-Document Discrepancy Register ({filtered.length})</h2>
          <div className="flex items-center gap-2 text-xs">
            <select
              value={sevFilter}
              onChange={(e) => setSevFilter(e.target.value)}
              className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
            >
              <option value="">All Severities</option>
              {["Critical", "High", "Medium", "Low", "Informational"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Search ID, structure, issue..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="border border-slate-300 rounded px-2.5 py-1.5 w-48"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-64 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="py-2 px-2.5">Finding ID</th>
                <th className="py-2 px-2.5">Issue Type</th>
                <th className="py-2 px-2.5">Affected</th>
                <th className="py-2 px-2.5">Source Doc(s)</th>
                <th className="py-2 px-2.5">Original Value</th>
                <th className="py-2 px-2.5">Conflicting Value</th>
                <th className="py-2 px-2.5">Severity</th>
                <th className="py-2 px-2.5">Conf.</th>
                <th className="py-2 px-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 150).map((d) => (
                <tr
                  key={d.id}
                  onClick={() => {
                    setSelected(d);
                    setEditMode(false);
                    setEditFields({
                      original_value: d.original_value,
                      compared_value: d.compared_value,
                      suggested_action: d.suggested_action,
                    });
                  }}
                  className={`cursor-pointer ${
                    selected?.id === d.id ? "bg-emerald-50/60" : "hover:bg-slate-50"
                  }`}
                >
                  <td className="py-2 px-2.5 font-bold text-navy-800 whitespace-nowrap">{d.finding_code}</td>
                  <td className="py-2 px-2.5 max-w-[180px] truncate">{d.title}</td>
                  <td className="py-2 px-2.5 font-medium">{d.affected_component}</td>
                  <td className="py-2 px-2.5 max-w-[140px] truncate text-slate-600">
                    {d.source_documents.join(", ")}
                  </td>
                  <td className="py-2 px-2.5 max-w-[120px] truncate">{d.original_value}</td>
                  <td className="py-2 px-2.5 max-w-[120px] truncate text-red-700">{d.compared_value}</td>
                  <td className="py-2 px-2.5"><SeverityBadge severity={d.severity} /></td>
                  <td className="py-2 px-2.5 tabular-nums">{Math.round(d.confidence * 100)}%</td>
                  <td className="py-2 px-2.5"><StatusBadge status={d.investigation_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Finding Investigation & HITL Panel */}
      {selected && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-bold px-2 py-0.5 bg-navy-800 text-white rounded">
                  {selected.finding_code}
                </span>
                <SeverityBadge severity={selected.severity} />
                <StatusBadge status={selected.investigation_status} />
              </div>
              <h2 className="text-base font-bold text-navy-800">{selected.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Agent: {selected.detected_by_agent} • Risk Score: <b>{selected.risk_score}</b> • Confidence:{" "}
                <b>{Math.round(selected.confidence * 100)}%</b>
              </p>
            </div>
            <button
              onClick={() => handleInvestigate(selected.id)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-navy-800 text-white hover:bg-navy-700 disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" />
              {busy ? "Investigating..." : "Investigate Discrepancy"}
            </button>
          </div>

          <div className="text-xs space-y-2">
            <p className="text-slate-700">{selected.description}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <div className="text-[11px] font-semibold uppercase text-slate-500">Original Extracted Value</div>
                <div className="font-semibold text-navy-800 mt-0.5">{selected.original_value}</div>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <div className="text-[11px] font-semibold uppercase text-slate-500">Conflicting / Compared Value</div>
                <div className="font-semibold text-red-700 mt-0.5">{selected.compared_value}</div>
              </div>
            </div>
            <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded">
              <div className="font-semibold text-emerald-900">AI Engineering Explanation & Recommended Action</div>
              <p className="text-slate-700 mt-1">{selected.explanation}</p>
              <p className="text-emerald-800 font-medium mt-1">Action: {selected.suggested_action}</p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Side-by-Side Source Evidence ({selected.evidence_refs.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {selected.evidence_refs.map((ref, i) => (
                <div key={i} className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs">
                  <div className="font-semibold text-navy-800">
                    {ref.document}{" "}
                    <span className="font-normal text-slate-500">
                      {ref.page ? `| Page ${ref.page}` : ""} {ref.sheet ? `| Sheet: ${ref.sheet}` : ""}{" "}
                      {ref.cell_ref ? `| Cell: ${ref.cell_ref}` : ""}
                    </span>
                  </div>
                  {ref.snippet && <div className="text-slate-600 mt-1 font-mono text-[11px]">{ref.snippet}</div>}
                </div>
              ))}
            </div>
          </div>

          {selected.investigation_trace && selected.investigation_trace.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-navy-800 mb-2">
                8-Step Discrepancy Investigation Trace
              </h3>
              <div className="space-y-2 border-l-2 border-emerald-700 pl-3">
                {selected.investigation_trace.map((st) => (
                  <div key={st.step} className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs">
                    <div className="font-semibold text-navy-800">
                      Step {st.step}: {st.title}
                    </div>
                    <p className="text-slate-700 mt-0.5">{st.finding}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Human-in-the-Loop Controls */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Human-in-the-Loop Engineering Review
            </h3>
            {editMode && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-2 text-xs">
                <input
                  value={editFields.original_value}
                  onChange={(e) => setEditFields({ ...editFields, original_value: e.target.value })}
                  placeholder="Corrected Original Value"
                  className="w-full border border-slate-300 rounded px-2 py-1"
                />
                <input
                  value={editFields.compared_value}
                  onChange={(e) => setEditFields({ ...editFields, compared_value: e.target.value })}
                  placeholder="Corrected Compared Value"
                  className="w-full border border-slate-300 rounded px-2 py-1"
                />
                <button
                  onClick={() => handleReview("edit")}
                  disabled={busy}
                  className="px-3 py-1.5 bg-navy-800 text-white rounded font-semibold"
                >
                  Save Edited Values
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Add engineering review comment or directive..."
                className="flex-1 text-xs border border-slate-300 rounded px-3 py-1.5"
              />
              <button
                onClick={() => handleReview("comment")}
                disabled={busy || !comment.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded border border-slate-300 hover:bg-slate-50 disabled:opacity-50"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Comment
              </button>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <button
                onClick={() => handleReview("accept")}
                disabled={busy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800"
              >
                <Check className="w-3.5 h-3.5" /> Accept Finding
              </button>
              <button
                onClick={() => handleReview("resolve")}
                disabled={busy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-green-700 text-white font-semibold hover:bg-green-800"
              >
                <CheckCircle className="w-3.5 h-3.5" /> Mark as Resolved
              </button>
              <button
                onClick={() => handleReview("reject")}
                disabled={busy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50"
              >
                <X className="w-3.5 h-3.5" /> Reject Finding
              </button>
              <button
                onClick={() => handleInvestigate(selected.id)}
                disabled={busy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-300 bg-white text-navy-800 font-semibold hover:bg-slate-50"
              >
                <Search className="w-3.5 h-3.5" /> Request Investigation
              </button>
              <button
                onClick={() => setEditMode(!editMode)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-300 bg-white text-navy-800 font-semibold hover:bg-slate-50"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit Extracted Info
              </button>
              <button
                onClick={() => handleReview("escalate")}
                disabled={busy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-red-600 text-white font-semibold hover:bg-red-700"
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Escalate Finding
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
