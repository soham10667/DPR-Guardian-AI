import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from "recharts";
import { Play, FolderPlus, Activity, CheckCircle2, AlertOctagon, FileSpreadsheet } from "lucide-react";
import { api } from "../api/client";
import { StatusBadge } from "../components/StatusBadge";

const SEV_COLORS = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#d97706",
  Low: "#0284c7",
  Informational: "#64748b",
};

export default function Dashboard({ onSelectProject, onProjectsChanged }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleLoadDemo = async (loaderFn) => {
    setDemoLoading(true);
    setError("");
    try {
      const res = await loaderFn();
      await onProjectsChanged();
      onSelectProject(res.project_id);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setDemoLoading(false);
    }
  };

  if (loading) {
    return <div className="text-sm text-slate-500 py-10">Loading engineering telemetry...</div>;
  }

  const sevData = Object.entries(data?.severity_distribution || {}).map(([name, value]) => ({
    name,
    value,
  }));

  const catData = Object.entries(data?.category_distribution || {}).map(([name, value]) => ({
    name: name.replace(/_/g, " "),
    value,
  }));

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded text-sm">{error}</div>
      )}

      {/* Action Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-navy-800">
            Autonomous Cross-Document DPR Validation Overview
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Real-time metrics from SQLite engineering store, NetworkX Knowledge Graph, and LangGraph Multi-Agent Pipeline.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate("/app/projects")}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded border border-slate-300 bg-white text-navy-800 hover:bg-slate-50"
          >
            <FolderPlus className="w-4 h-4" />
            New Project
          </button>
          <button
            onClick={() => handleLoadDemo(api.loadNh753bDataset)}
            disabled={demoLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded bg-navy-800 text-white hover:bg-navy-700 disabled:opacity-60"
          >
            <Play className="w-4 h-4" />
            {demoLoading ? "Processing..." : "Load & Validate NH-753B Dataset"}
          </button>
          <button
            onClick={() => handleLoadDemo(api.loadNh44Demo)}
            disabled={demoLoading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <Play className="w-4 h-4" />
            {demoLoading ? "Running Pipeline..." : "Load & Validate NH-44 Demo"}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: "Active Projects", value: data.active_projects, icon: FolderPlus },
          { label: "Docs Uploaded", value: data.documents_uploaded, icon: FileSpreadsheet },
          { label: "Docs Processed", value: data.documents_processed, icon: CheckCircle2 },
          { label: "Entities Extracted", value: data.entities_extracted, icon: Activity },
          { label: "Total Discrepancies", value: data.detected_discrepancies, icon: AlertOctagon },
          { label: "Critical & High", value: data.critical_high_findings, accent: "text-red-700" },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{kpi.label}</div>
            <div className={`text-2xl font-bold mt-1 tabular-nums ${kpi.accent || "text-navy-800"}`}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Review Progress */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-semibold text-navy-800">Human-in-the-Loop Engineering Review Progress</span>
          <span className="tabular-nums font-semibold text-emerald-700">
            {data.reviewed_findings} / {data.detected_discrepancies} findings reviewed ({data.review_progress_pct}%)
          </span>
        </div>
        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-700 transition-all"
            style={{ width: `${data.review_progress_pct}%` }}
          />
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-navy-800 mb-4">Discrepancies by Severity</h3>
          {sevData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400">
              No findings recorded yet. Load the NH-44 Demo or validate a project.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sevData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#334155" }} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {sevData.map((entry) => (
                      <Cell key={entry.name} fill={SEV_COLORS[entry.name] || "#0f2744"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-navy-800 mb-4">Discrepancies by Engineering Category</h3>
          {catData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400">
              No category data available yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={catData} layout="vertical" margin={{ left: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#334155" }} />
                  <YAxis type="category" dataKey="name" width={135} tick={{ fontSize: 10, fill: "#334155" }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#0f2744" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Projects Table & Recent Agent Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-navy-800 mb-3">Highway Project Validation Status</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Highway</th>
                  <th className="py-2 px-3">Docs</th>
                  <th className="py-2 px-3">Findings</th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.projects.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      No projects created yet.
                    </td>
                  </tr>
                ) : (
                  data.projects.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => {
                        onSelectProject(p.id);
                        navigate("/app/discrepancies");
                      }}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-medium text-navy-800">
                        {p.highway_code} — {p.name}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">
                        {p.processed_count}/{p.document_count}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">
                        {p.discrepancy_count} ({p.critical_high_count} Crit/High)
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={p.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-navy-800 mb-3">Recent Multi-Agent Execution Log</h3>
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {data.recent_agent_activities.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                No agent runs executed yet.
              </div>
            ) : (
              data.recent_agent_activities.map((log) => (
                <div key={log.id} className="p-2.5 rounded border border-slate-200 bg-slate-50 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-navy-800">{log.agent_name}</span>
                    <span className="text-[11px] text-emerald-700 font-medium">{log.highway_code}</span>
                  </div>
                  <p className="text-slate-600 mt-1">{log.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
