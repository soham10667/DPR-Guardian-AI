import React from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  FolderKanban,
  FileText,
  Box,
  AlertTriangle,
  MapPin,
  Sliders,
  FileCheck2,
  ShieldCheck,
  LogOut,
} from "lucide-react";
import { useAuthStore } from "../store/authStore";

const NAV_ITEMS = [
  { to: "/app", label: "Executive Dashboard", icon: LayoutDashboard, end: true },
  { to: "/app/projects", label: "Projects & Upload", icon: FolderKanban },
  { to: "/app/documents", label: "Document Review", icon: FileText },
  { to: "/app/digital-twin", label: "Digital Twin & KG", icon: Box },
  { to: "/app/discrepancies", label: "Discrepancies & Audit", icon: AlertTriangle },
  { to: "/app/gis", label: "GIS Intelligence", icon: MapPin },
  { to: "/app/risk-simulator", label: "Risk & What-If", icon: Sliders },
  { to: "/app/reports", label: "Audit Reports", icon: FileCheck2 },
];

export default function Layout({ projects, activeProjectId, onSelectProject, children }) {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const activeProject = projects.find((p) => p.id === activeProjectId);

  const handleSignOut = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-navy-800">
      {/* Persistent Left Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col shrink-0">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200">
          <div className="w-8 h-8 rounded bg-navy-800 flex items-center justify-center text-white">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="font-bold text-sm tracking-tight text-navy-800">DPR-Guardian AI</div>
            <div className="text-[11px] text-slate-500">NHAI Validation Platform</div>
          </div>
        </div>

        <div className="p-4 border-b border-slate-200">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
            Active Highway Workspace
          </label>
          <select
            value={activeProjectId || ""}
            onChange={(e) => onSelectProject(e.target.value ? Number(e.target.value) : null)}
            className="w-full text-xs font-medium bg-slate-50 border border-slate-300 rounded px-2.5 py-2 text-navy-800 focus:outline-none focus:ring-1 focus:ring-emerald-700"
          >
            <option value="">-- Select Project --</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.highway_code}: {p.name}
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-navy-800 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-navy-800"
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs space-y-2">
          {user && (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-navy-800 truncate">{user.full_name}</div>
                <div className="text-[11px] text-slate-500 truncate">{user.role}</div>
              </div>
              <button
                onClick={handleSignOut}
                title="Sign Out"
                className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-red-700"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div className="text-[11px] text-slate-400">NHAI Innovation Hackathon 8.0</div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
          <div>
            <h1 className="text-base font-semibold text-navy-800">
              {activeProject ? `${activeProject.highway_code} — ${activeProject.name}` : "Engineering Intelligence Workspace"}
            </h1>
            <p className="text-xs text-slate-500">
              {activeProject
                ? `${activeProject.corridor || "National Highway"} • ${activeProject.state || "India"} • ${activeProject.total_length_km} km`
                : "Select or create a highway DPR project to begin cross-document validation"}
            </p>
          </div>
        </header>

        <main className="flex-1 p-6 overflow-y-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
