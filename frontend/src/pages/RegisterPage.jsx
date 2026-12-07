import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { useAuthStore } from "../store/authStore";
import HeroHighwayScene from "../components/HeroHighwayScene";

function passwordStrength(pw) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { label: "Weak", color: "bg-red-500", pct: "25%" };
  if (score === 2) return { label: "Fair", color: "bg-amber-500", pct: "50%" };
  if (score === 3) return { label: "Good", color: "bg-sky-500", pct: "75%" };
  return { label: "Strong", color: "bg-emerald-600", pct: "100%" };
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const register = useAuthStore((s) => s.register);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    organisation: "",
    designation: "",
    role: "Engineer",
    password: "",
    confirm_password: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const strength = passwordStrength(form.password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm_password) {
      setError("Passwords do not match.");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      await register({
        full_name: form.full_name,
        email: form.email,
        organisation: form.organisation,
        designation: form.designation,
        role: form.role,
        password: form.password,
      });
      navigate("/app");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white">
      <div className="hidden lg:flex relative bg-[#060d1a] text-white flex-col justify-between p-10 overflow-hidden">
        <div className="absolute inset-0 opacity-75">
          <HeroHighwayScene interactive={false} />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#060d1a] via-[#060d1a]/50 to-[#060d1a]/80 pointer-events-none" />
        <div className="relative z-10 flex items-center gap-2.5">
          <ShieldCheck className="w-6 h-6 text-emerald-400" />
          <span className="font-bold text-base">DPR-Guardian AI</span>
        </div>
        <div className="relative z-10 max-w-md space-y-3">
          <h2 className="text-2xl font-bold leading-snug">
            Join the Intelligent Highway Validation Platform
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Create an engineering account to upload DPRs, explore 3D Digital Twins, and run automated cross-document audits.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center p-8 bg-slate-50">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 shadow-sm space-y-5"
        >
          <div>
            <Link to="/" className="text-xs font-semibold text-emerald-700 hover:underline">
              ← Back to Landing Page
            </Link>
            <h1 className="text-2xl font-bold text-navy-800 mt-2">Create Account</h1>
          </div>

          {error && (
            <div className="p-3 rounded bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-navy-800 mb-1">Full Name *</label>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="Soham Sharma"
                className="w-full border border-slate-300 rounded px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-navy-800 mb-1">Work Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="name@organisation.in"
                className="w-full border border-slate-300 rounded px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-navy-800 mb-1">Organisation</label>
                <input
                  value={form.organisation}
                  onChange={(e) => setForm({ ...form, organisation: e.target.value })}
                  placeholder="Highway Consultancy"
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-navy-800 mb-1">Designation</label>
                <input
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  placeholder="Senior Engineer"
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-navy-800 mb-1">Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
              >
                <option value="Engineer">Engineer</option>
                <option value="Project Reviewer">Project Reviewer</option>
                <option value="Structural Auditor">Structural Auditor</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-navy-800 mb-1">Password *</label>
              <input
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Minimum 8 characters"
                className="w-full border border-slate-300 rounded px-3 py-2"
              />
              {form.password && (
                <div className="mt-1.5">
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${strength.color} transition-all`} style={{ width: strength.pct }} />
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Strength: {strength.label}</div>
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold text-navy-800 mb-1">Confirm Password *</label>
              <input
                type="password"
                required
                value={form.confirm_password}
                onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                placeholder="Repeat password"
                className="w-full border border-slate-300 rounded px-3 py-2"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-60"
            >
              {busy ? "Creating Account..." : "Register & Open Workspace"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="text-xs text-center text-slate-600 border-t border-slate-100 pt-3">
            Already registered?{" "}
            <Link to="/login" className="font-semibold text-navy-800 hover:underline">
              Sign In
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
