import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  ArrowRight,
  FileText,
  FileSpreadsheet,
  PenTool,
  Layers,
  GitBranch,
  AlertTriangle,
  MapPin,
  Sliders,
  FileCheck2,
  Cpu,
  Box,
  CheckCircle2,
} from "lucide-react";
import HeroHighwayScene from "../components/HeroHighwayScene";

gsap.registerPlugin(ScrollTrigger);

const AGENTS = [
  { name: "Document Intelligence Agent", desc: "Parses DPR PDFs, schedules, and Excel BOQs with page/cell provenance." },
  { name: "Drawing Analysis Agent", desc: "Extracts spans, dimensions, and annotations from PDFs & CAD (.dxf)." },
  { name: "Quantity Validation Agent", desc: "Cross-checks BOQ arithmetic, duplicates, and cross-doc quantities." },
  { name: "Geometry Validation Agent", desc: "Audits structure counts, chainages, and road-section alignment." },
  { name: "Cost Intelligence Agent", desc: "Detects IQR statistical cost outliers and summary anomalies." },
  { name: "Risk Assessment Agent", desc: "Scores findings by impact severity, confidence, and evidence." },
  { name: "Audit Report Agent", desc: "Compiles versioned ReportLab PDF engineering audit reports." },
];

const CAPABILITIES = [
  { title: "Multimodal Document Intelligence", icon: FileText, desc: "PyMuPDF, OpenPyXL, Pandas, ezdxf, OpenCV, and PaddleOCR working together." },
  { title: "Cross-Document Validation", icon: AlertTriangle, desc: "Detects missing bridges, chainage offsets, span conflicts, and BOQ variances." },
  { title: "Highway Digital Twin", icon: Box, desc: "Interactive Three.js & R3F 3D corridor with exploded bridge inspection." },
  { title: "Knowledge Graph", icon: GitBranch, desc: "NetworkX entity graph connecting highways, structures, drawings, and BOQs." },
  { title: "Engineering Risk Analysis", icon: ShieldCheck, desc: "Explainable risk scoring separating impact severity from detection confidence." },
  { title: "GIS Intelligence", icon: MapPin, desc: "Leaflet & OpenStreetMap mapping with honest chainage-schematic fallback." },
  { title: "What-If Simulation", icon: Sliders, desc: "Hypothetical BOQ quantity, rate, and contingency sensitivity modeling." },
  { title: "Evidence-Based Audit", icon: FileCheck2, desc: "8-step investigation trace, HITL review workflow, and versioned PDFs." },
];

export default function LandingPage() {
  const rootRef = useRef(null);
  const [demoSelected, setDemoSelected] = useState(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    let rafId = 0;
    const raf = (time) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    const ctx = gsap.context(() => {
      gsap.from(".hero-stagger", {
        y: 26,
        opacity: 0,
        duration: 0.85,
        stagger: 0.12,
        ease: "power3.out",
      });

      gsap.utils.toArray(".reveal-section").forEach((sec) => {
        gsap.from(sec, {
          y: 32,
          opacity: 0,
          duration: 0.75,
          ease: "power2.out",
          scrollTrigger: {
            trigger: sec,
            start: "top 84%",
            once: true,
          },
        });
      });
    }, rootRef);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      ctx.revert();
    };
  }, []);

  return (
    <div ref={rootRef} className="min-h-screen bg-[#060d1a] text-white selection:bg-cyan-500/30">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-[#060d1a]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight">DPR-Guardian AI</div>
              <div className="text-[10px] text-slate-400">Infrastructure Intelligence</div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300">
            <a href="#challenge" className="hover:text-cyan-400 transition-colors">Challenge</a>
            <a href="#engine" className="hover:text-cyan-400 transition-colors">Intelligence Engine</a>
            <a href="#twin" className="hover:text-cyan-400 transition-colors">Digital Twin</a>
            <a href="#agents" className="hover:text-cyan-400 transition-colors">Multi-Agent AI</a>
            <a href="#workflow" className="hover:text-cyan-400 transition-colors">How It Works</a>
          </nav>

          <div className="flex items-center gap-3 text-xs">
            <Link to="/login" className="px-3.5 py-2 rounded border border-slate-700 text-slate-200 hover:border-cyan-400/60 transition-colors">
              Sign In
            </Link>
            <Link to="/register" className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 font-semibold text-white transition-colors">
              Access Platform
            </Link>
          </div>
        </div>
      </header>

      {/* SECTION A — HERO */}
      <section className="relative min-h-[86vh] flex items-center overflow-hidden border-b border-slate-800/80">
        <div className="absolute inset-0 z-0 opacity-90">
          <HeroHighwayScene interactive={false} />
        </div>
        <div className="absolute inset-0 z-10 bg-gradient-to-r from-[#060d1a] via-[#060d1a]/80 to-transparent pointer-events-none" />

        <div className="relative z-20 max-w-7xl mx-auto px-6 py-20 w-full">
          <div className="max-w-2xl space-y-6">
            <div className="hero-stagger inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 text-[11px] font-semibold tracking-wider uppercase">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              AI-Powered Infrastructure Intelligence
            </div>
            <h1 className="hero-stagger text-4xl md:text-5xl font-bold tracking-tight leading-tight text-white">
              Engineering Intelligence for India&apos;s Next Generation Highways.
            </h1>
            <p className="hero-stagger text-base md:text-lg text-slate-300 leading-relaxed">
              Transforming highway DPR validation through Agentic AI, Multimodal Engineering Intelligence and Interactive Digital Twins.
            </p>
            <div className="hero-stagger flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-6 py-3 rounded bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white transition-colors"
              >
                Explore Platform <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#engine"
                className="inline-flex items-center gap-2 px-6 py-3 rounded border border-slate-600 hover:border-cyan-400 text-sm font-semibold text-slate-200 transition-colors"
              >
                Discover Our Technology
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B — THE ENGINEERING CHALLENGE */}
      <section id="challenge" className="reveal-section max-w-7xl mx-auto px-6 py-20 border-b border-slate-800/80">
        <div className="max-w-3xl mb-12">
          <div className="text-xs font-semibold uppercase tracking-widest text-cyan-400 mb-2">The Engineering Challenge</div>
          <h2 className="text-3xl font-bold">Complex Infrastructure. Disconnected Documents. Manual Validation.</h2>
          <p className="text-slate-400 mt-3 text-sm leading-relaxed">
            National Highway DPR packages span hundreds of pages across PDFs, technical schedules, BOQ spreadsheets, and CAD drawings. Manual cross-checking misses critical count, chainage, and quantity discrepancies.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {[
            { title: "DPR Reports", icon: FileText, sub: "Hundreds of narrative & design pages" },
            { title: "Engineering Drawings", icon: PenTool, sub: "GADs, TCS & CAD (.dxf) alignments" },
            { title: "BOQ Spreadsheets", icon: FileSpreadsheet, sub: "Multi-sheet rates, quantities & sums" },
            { title: "Technical Schedules", icon: Layers, sub: "Bridge, culvert & structure inventories" },
          ].map((item) => (
            <motion.div
              key={item.title}
              whileHover={{ y: -4 }}
              className="p-6 rounded-lg bg-[#0b1628] border border-slate-800 hover:border-cyan-500/40 transition-colors"
            >
              <item.icon className="w-7 h-7 text-cyan-400 mb-4" />
              <h3 className="font-semibold text-base text-white">{item.title}</h3>
              <p className="text-xs text-slate-400 mt-1.5">{item.sub}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* SECTION C — OUR INTELLIGENCE ENGINE */}
      <section id="engine" className="reveal-section max-w-7xl mx-auto px-6 py-20 border-b border-slate-800/80">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="text-xs font-semibold uppercase tracking-widest text-emerald-400 mb-2">Our Intelligence Engine</div>
          <h2 className="text-3xl font-bold">One Intelligence Layer. Every Engineering Connection.</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-center">
          {[
            "1. Documents",
            "2. AI Extraction",
            "3. Knowledge Graph",
            "4. Validation Engine",
            "5. Audit Insights",
          ].map((step, i) => (
            <div key={step} className="p-5 rounded-lg bg-[#0b1628] border border-slate-800 text-center relative">
              <div className="text-xs font-bold text-cyan-400 mb-1">STAGE 0{i + 1}</div>
              <div className="text-sm font-semibold text-white">{step.replace(/^\d+\.\s*/, "")}</div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION D — DIGITAL TWIN SHOWCASE */}
      <section id="twin" className="reveal-section max-w-7xl mx-auto px-6 py-20 border-b border-slate-800/80">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-cyan-400 mb-2">Interactive 3D Showcase</div>
            <h2 className="text-3xl font-bold">Highway Digital Twin Preview</h2>
            <p className="text-xs text-slate-400 mt-1">
              Illustrative Demonstration Data — Drag to rotate, scroll to zoom, and click any 3D structure to inspect.
            </p>
          </div>
          {demoSelected && (
            <div className="px-4 py-2.5 rounded bg-[#0b1628] border border-cyan-500/40 text-xs">
              <b>{demoSelected.id}</b> ({demoSelected.type}) • Km {demoSelected.km} • Span: {demoSelected.span} •{" "}
              <span className={demoSelected.status.includes("Discrepancy") ? "text-red-400 font-semibold" : "text-emerald-400 font-semibold"}>
                {demoSelected.status}
              </span>
            </div>
          )}
        </div>

        <div className="h-[460px] rounded-xl overflow-hidden border border-slate-800">
          <HeroHighwayScene interactive={true} onSelectDemo={setDemoSelected} />
        </div>
      </section>

      {/* SECTION E — MULTI-AGENT INTELLIGENCE */}
      <section id="agents" className="reveal-section max-w-7xl mx-auto px-6 py-20 border-b border-slate-800/80">
        <div className="max-w-2xl mb-10">
          <div className="text-xs font-semibold uppercase tracking-widest text-emerald-400 mb-2">LangGraph Orchestration</div>
          <h2 className="text-3xl font-bold">7 Specialized Engineering Agents</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {AGENTS.map((a, idx) => (
            <motion.div
              key={a.name}
              whileHover={{ y: -3 }}
              className="p-5 rounded-lg bg-[#0b1628] border border-slate-800 hover:border-emerald-500/40"
            >
              <div className="text-[11px] font-bold text-emerald-400 mb-1">AGENT 0{idx + 1}</div>
              <h3 className="text-sm font-semibold text-white">{a.name}</h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{a.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* SECTION F — KEY CAPABILITIES */}
      <section className="reveal-section max-w-7xl mx-auto px-6 py-20 border-b border-slate-800/80">
        <div className="max-w-2xl mb-10">
          <div className="text-xs font-semibold uppercase tracking-widest text-cyan-400 mb-2">Platform Capabilities</div>
          <h2 className="text-3xl font-bold">Built for Evidence-Based Engineering Decisions</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {CAPABILITIES.map((c) => (
            <motion.div
              key={c.title}
              whileHover={{ y: -3 }}
              className="p-5 rounded-lg bg-[#0b1628] border border-slate-800 hover:border-cyan-500/40"
            >
              <c.icon className="w-6 h-6 text-emerald-400 mb-3" />
              <h3 className="text-sm font-semibold text-white">{c.title}</h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{c.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* SECTION G & H — HOW IT WORKS & TECH STACK */}
      <section id="workflow" className="reveal-section max-w-7xl mx-auto px-6 py-20 border-b border-slate-800/80">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-emerald-400 mb-2">How It Works</div>
            <h2 className="text-2xl font-bold mb-6">Four-Step Validation Workflow</h2>
            <div className="space-y-4">
              {[
                "1. Upload Highway Project Documents (PDF, Excel, CAD, Scanned)",
                "2. Extract & Connect Engineering Information in NetworkX",
                "3. Detect & Investigate Cross-Document Inconsistencies",
                "4. Generate Versioned Evidence-Based PDF Audit Reports",
              ].map((step) => (
                <div key={step} className="flex items-center gap-3 p-3.5 rounded bg-[#0b1628] border border-slate-800 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-cyan-400 mb-2">Technology Architecture</div>
            <h2 className="text-2xl font-bold mb-6">Enterprise Engineering Stack</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                "React 18 + Tailwind CSS",
                "Three.js + React Three Fiber",
                "GSAP + Motion + Lenis",
                "React Flow + Leaflet + Recharts",
                "FastAPI + Pydantic + SQLite",
                "LangGraph Multi-Agent AI",
                "NetworkX Knowledge Graph",
                "PyMuPDF + OpenPyXL + ReportLab",
              ].map((tech) => (
                <div key={tech} className="p-3.5 rounded bg-[#0b1628] border border-slate-800 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="font-medium text-slate-200">{tech}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION I — FINAL CTA */}
      <section className="reveal-section max-w-5xl mx-auto px-6 py-20 text-center">
        <h2 className="text-3xl md:text-4xl font-bold">Build Smarter Highways. Validate With Intelligence.</h2>
        <p className="text-slate-400 text-sm mt-3 max-w-xl mx-auto">
          Move from manual spreadsheet comparison to traceable, human-supervised engineering intelligence.
        </p>
        <div className="flex items-center justify-center gap-4 mt-8">
          <Link to="/register" className="px-6 py-3 rounded bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white">
            Get Started
          </Link>
          <Link to="/login" className="px-6 py-3 rounded border border-slate-600 hover:border-cyan-400 text-sm font-semibold text-slate-200">
            Access Platform
          </Link>
        </div>
      </section>

      {/* SECTION J — FOOTER */}
      <footer className="border-t border-slate-800 bg-[#040913] py-10 px-6 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-bold text-white">DPR-Guardian AI</div>
            <div className="mt-0.5">NHAI Innovation Hackathon 8.0 Submission Prototype</div>
          </div>
          <div className="flex items-center gap-6">
            <span>Privacy Policy</span>
            <span>Terms & Conditions</span>
            <span>Contact: engineering@dprguardian.in</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
