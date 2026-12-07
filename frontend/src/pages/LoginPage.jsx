import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ShieldCheck, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { useAuthStore } from "../store/authStore";
import HeroHighwayScene from "../components/HeroHighwayScene";

export default function LoginPage() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email, password, rememberMe);
      navigate("/app");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = () => {
    setEmail("engineer@dprguardian.in");
    setPassword("DprGuardian@2026");
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white">
      {/* Left 3D Visual */}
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
            Evidence-Based Highway DPR Validation & Digital Twin Workspace
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Access cross-document discrepancy detection, NetworkX Knowledge Graphs, interactive 3D infrastructure inspection, and ReportLab audit exports.
          </p>
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex items-center justify-center p-8 bg-slate-50">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 shadow-sm space-y-6"
        >
          <div>
            <Link to="/" className="text-xs font-semibold text-emerald-700 hover:underline">
              ← Back to Landing Page
            </Link>
            <h1 className="text-2xl font-bold text-navy-800 mt-2">Engineer Sign In</h1>
            <p className="text-xs text-slate-500 mt-1">
              Sign in to access your highway validation workspaces.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-navy-800 mb-1">Work Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="engineer@dprguardian.in"
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-emerald-700"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-navy-800">Password</label>
                <Link to="/forgot-password" className="text-emerald-700 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full border border-slate-300 rounded px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-1 focus:ring-emerald-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-navy-800"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me for 14 days</span>
              </label>
              <button
                type="button"
                onClick={fillDemo}
                className="text-navy-800 font-semibold hover:underline"
              >
                Use Demo Credentials
              </button>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded bg-navy-800 text-white text-sm font-semibold hover:bg-navy-700 disabled:opacity-60"
            >
              {busy ? "Authenticating..." : "Sign In to Workspace"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="text-xs text-center text-slate-600 border-t border-slate-100 pt-4">
            New to DPR-Guardian AI?{" "}
            <Link to="/register" className="font-semibold text-emerald-700 hover:underline">
              Create Engineer Account
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
