import React, { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { api } from "./api/client";
import { useAuthStore } from "./store/authStore";
import Layout from "./components/Layout";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import Dashboard from "./pages/Dashboard";
import Projects from "./pages/Projects";
import Documents from "./pages/Documents";
import DigitalTwin from "./pages/DigitalTwin";
import Discrepancies from "./pages/Discrepancies";
import GisIntelligence from "./pages/GisIntelligence";
import RiskSimulator from "./pages/RiskSimulator";
import AuditReports from "./pages/AuditReports";

function ProtectedWorkspace({ projects, activeProjectId, setActiveProjectId, refreshProjects }) {
  const { user, checking } = useAuthStore();

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Verifying engineering session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Layout
      projects={projects}
      activeProjectId={activeProjectId}
      onSelectProject={setActiveProjectId}
    >
      <Routes>
        <Route
          index
          element={
            <Dashboard
              onSelectProject={setActiveProjectId}
              onProjectsChanged={refreshProjects}
            />
          }
        />
        <Route
          path="projects"
          element={
            <Projects
              projects={projects}
              activeProjectId={activeProjectId}
              onSelectProject={setActiveProjectId}
              onProjectsChanged={refreshProjects}
            />
          }
        />
        <Route path="documents" element={<Documents activeProjectId={activeProjectId} />} />
        <Route path="digital-twin" element={<DigitalTwin activeProjectId={activeProjectId} />} />
        <Route path="discrepancies" element={<Discrepancies activeProjectId={activeProjectId} />} />
        <Route path="gis" element={<GisIntelligence activeProjectId={activeProjectId} />} />
        <Route path="risk-simulator" element={<RiskSimulator activeProjectId={activeProjectId} />} />
        <Route path="reports" element={<AuditReports activeProjectId={activeProjectId} />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const checkSession = useAuthStore((s) => s.checkSession);

  const refreshProjects = async () => {
    try {
      const list = await api.listProjects();
      setProjects(list);
      if (list.length > 0 && !activeProjectId) {
        setActiveProjectId(list[0].id);
      }
    } catch {
      // Backend might still be starting
    }
  };

  useEffect(() => {
    checkSession();
    refreshProjects();
    const timer = setInterval(() => {
      setProjects((prev) => {
        if (prev.length === 0) {
          refreshProjects();
        }
        return prev;
      });
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route
          path="/app/*"
          element={
            <ProtectedWorkspace
              projects={projects}
              activeProjectId={activeProjectId}
              setActiveProjectId={setActiveProjectId}
              refreshProjects={refreshProjects}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
