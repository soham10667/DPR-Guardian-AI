import React, { useEffect, useState } from "react";
import { Calculator, AlertCircle, Save, RotateCcw } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from "recharts";
import { api } from "../api/client";
import { SeverityBadge } from "../components/StatusBadge";

const SEV_COLORS = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#d97706",
  Low: "#0284c7",
  Informational: "#64748b",
};

export default function RiskSimulator({ activeProjectId }) {
  const [discrepancies, setDiscrepancies] = useState([]);
  const [boqItems, setBoqItems] = useState([]);
  const [scenarios, setScenarios] = useState([]);
  const [edits, setEdits] = useState({});
  const [scenarioName, setScenarioName] = useState("Scenario A");
  const [contingencyPct, setContingencyPct] = useState(5.0);
  const [escalationPct, setEscalationPct] = useState(0.0);
  const [simResult, setSimResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    if (!activeProjectId) return;
    const [d, b, s] = await Promise.all([
      api.listDiscrepancies(activeProjectId),
      api.listEntities(activeProjectId, "boq_item"),
      api.listScenarios(activeProjectId),
    ]);
    setDiscrepancies(d);
    setBoqItems(b);
    setScenarios(s);
  };

  useEffect(() => {
    setEdits({});
    setSimResult(null);
    loadAll();
  }, [activeProjectId]);

  if (!activeProjectId) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
        Select an active project to run Risk Assessment & What-If Cost Impact Simulation.
      </div>
    );
  }

  const buildPayload = () => ({
    adjustments: Object.entries(edits).map(([id, vals]) => ({
      boq_item_id: Number(id),
      new_quantity: vals.qty !== undefined && vals.qty !== "" ? Number(vals.qty) : null,
      new_rate: vals.rate !== undefined && vals.rate !== "" ? Number(vals.rate) : null,
    })),
    contingency_pct: Number(contingencyPct),
    escalation_pct: Number(escalationPct),
  });

  const runSim = async () => {
    setBusy(true);
    try {
      const res = await api.simulateWhatIf(activeProjectId, buildPayload());
      setSimResult(res);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveScenario = async () => {
    if (!scenarioName.trim()) return;
    setBusy(true);
    try {
      const saved = await api.saveScenario(activeProjectId, scenarioName.trim(), buildPayload());
      setSimResult(saved.result);
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleReset = () => {
    setEdits({});
    setContingencyPct(5.0);
    setEscalationPct(0.0);
    setSimResult(null);
  };

  const overallRisk =
    discrepancies.length > 0
      ? Math.round((discrepancies.reduce((acc, d) => acc + d.risk_score, 0) / discrepancies.length) * 10) / 10
      : 0;

  const sevCounts = {};
  const catCounts = {};
  const structRiskCounts = {};
  discrepancies.forEach((d) => {
    sevCounts[d.severity] = (sevCounts[d.severity] || 0) + 1;
    const cat = d.category.replace(/_/g, " ");
    catCounts[cat] = (catCounts[cat] || 0) + 1;

    const comp = `${d.affected_component} ${d.title}`.toLowerCase();
    let st = "BOQ / Cost";
    if (comp.includes("bridge") || comp.includes("br-") || comp.includes("mjb") || comp.includes("mnb")) st = "Bridges";
    else if (comp.includes("culvert") || comp.includes("cul-")) st = "Culverts";
    else if (comp.includes("underpass") || comp.includes("vup")) st = "Underpasses";
    else if (comp.includes("overpass") || comp.includes("rob")) st = "Overpasses";
    else if (comp.includes("length") || comp.includes("section")) st = "Alignment / Sections";
    structRiskCounts[st] = (structRiskCounts[st] || 0) + 1;
  });
  const sevData = Object.entries(sevCounts).map(([name, value]) => ({ name, value }));
  const catData = Object.entries(catCounts).map(([name, value]) => ({ name, value }));
  const structData = Object.entries(structRiskCounts).map(([name, value]) => ({ name, value }));

  return (
    <div className="space-y-6">
      {/* Risk Summary & Charts */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Overall Project Risk Score</div>
          <div className="text-2xl font-bold text-navy-800 mt-1 tabular-nums">{overallRisk} / 100</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Critical Findings</div>
          <div className="text-2xl font-bold text-red-700 mt-1 tabular-nums">{sevCounts.Critical || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">High Priority Findings</div>
          <div className="text-2xl font-bold text-orange-700 mt-1 tabular-nums">{sevCounts.High || 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Saved Scenarios</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{scenarios.length}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-navy-800 mb-3">Risk by Severity</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sevData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {sevData.map((entry) => (
                    <Cell key={entry.name} fill={SEV_COLORS[entry.name] || "#0f2744"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-navy-800 mb-3">Risk by Structure / Domain</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={structData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#15803d" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-navy-800 mb-3">Risk by Discrepancy Category</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={catData} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0f2744" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Risk Prioritisation Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-navy-800 mb-1">
          Explainable Risk Prioritisation Matrix ({discrepancies.length} Findings)
        </h2>
        <p className="text-xs text-slate-500 mb-3">
          Distinguishes potential engineering impact (Risk Score & Severity) from extraction/detection confidence.
        </p>
        <div className="overflow-x-auto max-h-56 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="py-2 px-3">ID</th>
                <th className="py-2 px-3">Finding</th>
                <th className="py-2 px-3">Impact Severity</th>
                <th className="py-2 px-3">Risk Score</th>
                <th className="py-2 px-3">Detection Confidence</th>
                <th className="py-2 px-3">Sources</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {discrepancies.slice(0, 100).map((d) => (
                <tr key={d.id}>
                  <td className="py-2 px-3 font-bold">{d.finding_code}</td>
                  <td className="py-2 px-3">{d.title}</td>
                  <td className="py-2 px-3"><SeverityBadge severity={d.severity} /></td>
                  <td className="py-2 px-3 font-bold tabular-nums">{d.risk_score} / 100</td>
                  <td className="py-2 px-3 tabular-nums">{Math.round(d.confidence * 100)}%</td>
                  <td className="py-2 px-3 tabular-nums">{d.source_documents.length} doc(s)</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* What-If Simulator */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-navy-800">What-If Engineering Impact Simulator</h2>
            <p className="text-xs text-slate-500">
              Modify BOQ quantities, unit rates, contingency, or escalation. Original DPR/BOQ records are never altered.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario name..."
              className="border border-slate-300 rounded px-2.5 py-1.5 w-36"
            />
            <label className="flex items-center gap-1">
              <span>Cont %:</span>
              <input
                type="number"
                step="0.5"
                value={contingencyPct}
                onChange={(e) => setContingencyPct(e.target.value)}
                className="w-16 border border-slate-300 rounded px-2 py-1 tabular-nums"
              />
            </label>
            <label className="flex items-center gap-1">
              <span>Esc %:</span>
              <input
                type="number"
                step="0.5"
                value={escalationPct}
                onChange={(e) => setEscalationPct(e.target.value)}
                className="w-16 border border-slate-300 rounded px-2 py-1 tabular-nums"
              />
            </label>
            <button
              onClick={runSim}
              disabled={busy || boqItems.length === 0}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50"
            >
              <Calculator className="w-3.5 h-3.5" /> Simulate
            </button>
            <button
              onClick={handleSaveScenario}
              disabled={busy || boqItems.length === 0}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded bg-navy-800 text-white font-semibold hover:bg-navy-700 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" /> Save Scenario
            </button>
            <button
              onClick={handleReset}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        {simResult && (
          <div className="space-y-3">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{simResult.scenario_disclaimer}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <div className="text-slate-500 font-semibold uppercase text-[10px]">Verified Baseline BOQ</div>
                <div className="text-lg font-bold text-navy-800 tabular-nums mt-0.5">
                  ₹ {simResult.baseline_boq_subtotal.toLocaleString("en-IN")}
                </div>
              </div>
              <div className="p-3 bg-blue-50 border border-blue-200 rounded">
                <div className="text-blue-700 font-semibold uppercase text-[10px]">Preliminary Scenario BOQ</div>
                <div className="text-lg font-bold text-navy-800 tabular-nums mt-0.5">
                  ₹ {simResult.simulated_boq_subtotal.toLocaleString("en-IN")}
                </div>
              </div>
              <div className="p-3 bg-blue-50 border border-blue-200 rounded">
                <div className="text-blue-700 font-semibold uppercase text-[10px]">Preliminary Total (incl. Factors)</div>
                <div className="text-lg font-bold text-navy-800 tabular-nums mt-0.5">
                  ₹ {simResult.simulated_grand_total.toLocaleString("en-IN")}
                </div>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <div className="text-slate-500 font-semibold uppercase text-[10px]">Estimated Cost Difference</div>
                <div
                  className={`text-lg font-bold tabular-nums mt-0.5 ${
                    simResult.net_cost_impact >= 0 ? "text-red-700" : "text-emerald-700"
                  }`}
                >
                  {simResult.net_cost_impact >= 0 ? "+" : ""}₹ {simResult.net_cost_impact.toLocaleString("en-IN")} (
                  {simResult.net_cost_impact_pct}%)
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded p-3 bg-white">
              <div className="text-xs font-semibold text-navy-800 mb-2">
                Original vs Preliminary Scenario Cost Comparison (Top Modified / High-Value Items)
              </div>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={(simResult.items || [])
                      .filter((x) => x.changed || x.baseline_amount > 0)
                      .slice(0, 8)
                      .map((x) => ({
                        code: x.identifier,
                        Original: x.baseline_amount,
                        Scenario: x.simulated_amount,
                      }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="code" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="Original" fill="#0f2744" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Scenario" fill="#15803d" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="py-2 px-3">Code</th>
                <th className="py-2 px-3">Description</th>
                <th className="py-2 px-3">Source</th>
                <th className="py-2 px-3">Verified Qty</th>
                <th className="py-2 px-3">Modified Qty</th>
                <th className="py-2 px-3">Verified Rate</th>
                <th className="py-2 px-3">Modified Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {boqItems.slice(0, 100).map((b) => (
                <tr key={b.id}>
                  <td className="py-2 px-3 font-semibold">{b.identifier}</td>
                  <td className="py-2 px-3 max-w-xs truncate">{b.name}</td>
                  <td className="py-2 px-3 text-slate-500">{b.source_doc}</td>
                  <td className="py-2 px-3 tabular-nums">{b.attributes?.quantity ?? "-"} {b.attributes?.unit}</td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      placeholder={String(b.attributes?.quantity ?? "")}
                      value={edits[b.id]?.qty ?? ""}
                      onChange={(e) =>
                        setEdits({ ...edits, [b.id]: { ...edits[b.id], qty: e.target.value } })
                      }
                      className="w-24 border border-slate-300 rounded px-2 py-1 tabular-nums"
                    />
                  </td>
                  <td className="py-2 px-3 tabular-nums">{b.attributes?.rate ?? "-"}</td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      placeholder={String(b.attributes?.rate ?? "")}
                      value={edits[b.id]?.rate ?? ""}
                      onChange={(e) =>
                        setEdits({ ...edits, [b.id]: { ...edits[b.id], rate: e.target.value } })
                      }
                      className="w-24 border border-slate-300 rounded px-2 py-1 tabular-nums"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Saved Scenarios Comparison */}
        {scenarios.length > 0 && (
          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Saved Scenarios Comparison ({scenarios.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Scenario Name</th>
                    <th className="py-2 px-3">Cont / Esc</th>
                    <th className="py-2 px-3">Baseline BOQ</th>
                    <th className="py-2 px-3">Scenario Total</th>
                    <th className="py-2 px-3">Net Impact</th>
                    <th className="py-2 px-3">Saved At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scenarios.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 px-3 font-semibold text-navy-800">{s.name}</td>
                      <td className="py-2 px-3 tabular-nums">{s.contingency_pct}% / {s.escalation_pct}%</td>
                      <td className="py-2 px-3 tabular-nums">₹ {(s.result?.baseline_boq_subtotal || 0).toLocaleString("en-IN")}</td>
                      <td className="py-2 px-3 tabular-nums font-semibold">₹ {(s.result?.simulated_grand_total || 0).toLocaleString("en-IN")}</td>
                      <td className="py-2 px-3 tabular-nums text-red-700">
                        {s.result?.net_cost_impact >= 0 ? "+" : ""}₹ {(s.result?.net_cost_impact || 0).toLocaleString("en-IN")} ({s.result?.net_cost_impact_pct || 0}%)
                      </td>
                      <td className="py-2 px-3 text-slate-500 tabular-nums">{s.created_at.slice(0, 16).replace("T", " ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
