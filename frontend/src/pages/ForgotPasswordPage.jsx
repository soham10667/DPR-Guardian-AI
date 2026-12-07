import React, { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await api.auth.forgotPassword(email);
      setMessage(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 shadow-sm space-y-5">
        <div>
          <Link to="/login" className="text-xs font-semibold text-emerald-700 hover:underline">
            ← Back to Sign In
          </Link>
          <h1 className="text-xl font-bold text-navy-800 mt-2">Reset Password</h1>
          <p className="text-xs text-slate-500 mt-1">
            Enter your work email address to initiate a password reset.
          </p>
        </div>

        {error && <div className="p-3 rounded bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>}
        {message && <div className="p-3 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{message}</div>}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-navy-800 mb-1">Work Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="engineer@dprguardian.in"
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded bg-navy-800 text-white text-sm font-semibold hover:bg-navy-700 disabled:opacity-60"
          >
            {busy ? "Submitting..." : "Request Password Reset"}
          </button>
        </form>
      </div>
    </div>
  );
}
