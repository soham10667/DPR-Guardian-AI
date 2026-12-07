import React from "react";

const SEV_STYLES = {
  Critical: "bg-red-50 text-red-800 border-red-200",
  High: "bg-orange-50 text-orange-800 border-orange-200",
  Medium: "bg-amber-50 text-amber-800 border-amber-200",
  Low: "bg-sky-50 text-sky-800 border-sky-200",
  Informational: "bg-slate-100 text-slate-700 border-slate-200",
};

const STATUS_STYLES = {
  pending: "bg-slate-100 text-slate-700 border-slate-200",
  investigated: "bg-blue-50 text-blue-800 border-blue-200",
  accepted: "bg-emerald-50 text-emerald-800 border-emerald-200",
  resolved: "bg-green-50 text-green-800 border-green-200",
  rejected: "bg-slate-100 text-slate-500 border-slate-200 line-through",
  escalated: "bg-red-50 text-red-800 border-red-200",
  processed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  validated: "bg-emerald-50 text-emerald-800 border-emerald-200",
  uploaded: "bg-slate-100 text-slate-700 border-slate-200",
  failed: "bg-red-50 text-red-800 border-red-200",
};

export function SeverityBadge({ severity }) {
  const cls = SEV_STYLES[severity] || SEV_STYLES.Informational;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded border ${cls}`}>
      {severity}
    </span>
  );
}

export function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || STATUS_STYLES.pending;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border uppercase tracking-wide ${cls}`}>
      {status}
    </span>
  );
}
