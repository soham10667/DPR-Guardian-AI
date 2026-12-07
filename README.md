# DPR-Guardian AI — NHAI Innovation Hackathon 8.0

**An Agentic AI-Powered Cross-Document Intelligence and Digital Twin Framework for Automated Validation of National Highway Detailed Project Reports (DPRs).**

---

## Overview

DPR-Guardian AI transforms manual highway DPR auditing into an autonomous, evidence-linked engineering validation workflow. Engineers can upload multi-format project packages (DPR PDFs, Technical Schedules, BOQ & Cost Estimate Excel workbooks, CAD `.dxf` alignments, `.pptx` presentations, and scanned documents), reconstruct a **NetworkX Knowledge Graph** and **3D Highway Digital Twin**, detect cross-document discrepancies, investigate root causes, simulate cost impacts, verify geospatial integrity, and export versioned **ReportLab PDF** audit reports.

---

## Key Capabilities

1. **Public Showcase & Authentication**
   - Cinematic dark-navy landing page ([LandingPage.jsx](file:///e:/nhaci%20hackathon/frontend/src/pages/LandingPage.jsx)) with **React Three Fiber** 3D highway hero, **Lenis** smooth scrolling, **GSAP + ScrollTrigger** storytelling, and **Framer Motion** interactions.
   - Real backend authentication ([auth.py](file:///e:/nhaci%20hackathon/backend/app/routers/auth.py)) using PBKDF2-HMAC-SHA256 password hashing and SQLite bearer-token sessions (`/login`, `/register`, `/forgot-password`).
   - Role-guarded registration (`Engineer`, `Project Reviewer`, `Structural Auditor`).

2. **Document Review & Multimodal Extraction** ([Documents.jsx](file:///e:/nhaci%20hackathon/frontend/src/pages/Documents.jsx))
   - Drag-and-drop upload for `PDF`, `XLSX`, `XLS`, `CSV`, `PNG`, `JPG`, `DXF`, and `PPTX`.
   - Powered by **PyMuPDF**, **OpenPyXL** (header-aware mapping for NHAI `Abs-*`, `Mes-*`, `RA`, and `RECAP` sheets), **Pandas**, **ezdxf**, **OpenCV**, and optional **PaddleOCR** with explicit uncertainty flagging.
   - Side-by-side live PDF/image preview and extracted entity provenance (document, page, sheet, cell reference, confidence).

3. **Photorealistic 3D Highway Digital Twin & Knowledge Graph** ([DigitalTwin.jsx](file:///e:/nhaci%20hackathon/frontend/src/pages/DigitalTwin.jsx))
   - Built with **Three.js**, **React Three Fiber**, **@react-three/drei**, and **Zustand** ([HighwayTwinCanvas.jsx](file:///e:/nhaci%20hackathon/frontend/src/components/HighwayTwinCanvas.jsx)).
   - Curved highway corridor with procedural PBR asphalt/concrete/terrain textures, sloped embankments, instanced multi-cluster vegetation, streetlights, road studs, and multi-part vehicles.
   - Detailed bridges (with **Exploded Engineering View** separating deck, girders, bearings, piers, abutments, and parapets), flyovers, underpasses, and box/pipe culverts.
   - Lighting presets (**Daylight**, **Golden Hour**, **Overcast**, **Night**) and **Cinematic Flyover Tour**.
   - Interactive **NetworkX + React Flow** Knowledge Graph with bi-directional 3D selection and disconnected-entity highlighting.

4. **Cross-Document Discrepancies & 8-Step Investigation** ([Discrepancies.jsx](file:///e:/nhaci%20hackathon/frontend/src/pages/Discrepancies.jsx))
   - Detects bridge/culvert/underpass/overpass count mismatches, chainage offsets, span/width conflicts, BOQ arithmetic errors, duplicate BOQ codes, cross-document quantity variances, and statistical/ML cost anomalies.
   - **8-Step Discrepancy Investigation Mode** ([investigator.py](file:///e:/nhaci%20hackathon/backend/app/services/investigator.py)) + **Human-in-the-Loop** review (`Accept`, `Mark Resolved`, `Reject`, `Request Investigation`, `Edit`, `Escalate`, `Comment`) with full audit trail.

5. **Geographically Validated GIS Intelligence Command Center** ([GisIntelligence.jsx](file:///e:/nhaci%20hackathon/frontend/src/pages/GisIntelligence.jsx))
   - **Mode A (Verified Geographic Map)** via **MapLibre GL JS** (`Street`, `Satellite`, `Hybrid`, `3D Pitched` views) + **Turf.js** distance measurement and proximity analysis.
   - **Mode B (Chainage-Based Schematic Corridor)** via [ChainageSchematicView.jsx](file:///e:/nhaci%20hackathon/frontend/src/components/gis/ChainageSchematicView.jsx) when GPS coordinates are unavailable, clearly labelled `"Schematic – Not Geographically Georeferenced"`.
   - **Geospatial Integrity Monitor** ([geo_validator.py](file:///e:/nhaci%20hackathon/backend/app/services/geo_validator.py)) enforcing WGS84 India mainland boundary containment, Lat/Lon swap detection, corridor buffer validation, and engineer coordinate correction.

6. **Explainable Risk, ML Cost Intelligence & What-If Simulator** ([RiskSimulator.jsx](file:///e:/nhaci%20hackathon/frontend/src/pages/RiskSimulator.jsx))
   - Scikit-learn `IsolationForest` + Rate Analysis (`RA`) benchmark model ([cost_ml_model.py](file:///e:/nhaci%20hackathon/backend/app/services/cost_ml_model.py)) trained on NHAI Cost Estimate abstracts.
   - Interactive What-If cost sensitivity simulator with scenario saving, comparison, and reset (clearly marked as preliminary simulations).

7. **Versioned PDF Audit Reports** ([AuditReports.jsx](file:///e:/nhaci%20hackathon/frontend/src/pages/AuditReports.jsx))
   - Generates versioned **ReportLab** PDFs ([report_generator.py](file:///e:/nhaci%20hackathon/backend/app/services/report_generator.py)) with cover page, table of contents, document inventory, findings, evidence citations, investigation summaries, HITL review trail, and version comparison.

---

## Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Zustand, Three.js, React Three Fiber, `@react-three/drei`, MapLibre GL JS, Turf.js, React Flow, Recharts, GSAP, Framer Motion, Lenis, Lucide React
- **Backend**: Python 3.12, FastAPI, Pydantic, SQLite, LangGraph, LangChain Core, NetworkX, Scikit-learn, PyMuPDF, OpenPyXL, Pandas, ezdxf, OpenCV, PaddleOCR (optional), ReportLab

---

## Project Structure

```text
e:\nhaci hackathon\
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI app & lifespan initialization
│   │   ├── config.py                # Environment settings
│   │   ├── database.py              # SQLite schema & session helper
│   │   ├── models.py                # Pydantic request/response schemas
│   │   ├── routers/
│   │   │   ├── auth.py              # Auth & session endpoints
│   │   │   ├── projects.py          # Workspaces, upload, demo loaders, pipeline trigger
│   │   │   ├── entities.py          # Entities, KG, Digital Twin, GIS & location correction
│   │   │   └── findings.py          # Discrepancies, investigation, HITL, simulator, ML, PDF
│   │   └── services/
│   │       ├── document_processor.py
│   │       ├── extractor.py
│   │       ├── knowledge_graph.py
│   │       ├── validation_engine.py
│   │       ├── cost_ml_model.py
│   │       ├── geo_validator.py
│   │       ├── agents.py            # LangGraph 7-agent orchestrator
│   │       ├── investigator.py
│   │       ├── simulator.py
│   │       └── report_generator.py
│   ├── requirements.txt
│   ├── test_e2e.py
│   └── test_geo.py
├── frontend/
│   ├── src/
│   │   ├── api/client.js
│   │   ├── store/                   # Zustand auth & 3D twin stores
│   │   ├── components/              # Layout, 3D HighwayTwinCanvas, MapLibreCorridorView, ChainageSchematicView
│   │   └── pages/                   # LandingPage, Login/Register, Dashboard, Projects, Documents, DigitalTwin, Discrepancies, GisIntelligence, RiskSimulator, AuditReports
│   └── package.json
├── sample_data/
│   └── generate_samples.py          # Synthetic NH-44 demonstration package generator
├── data from their website/         # NH-753B (Netrang - Sagbara) DPR documents
└── start.ps1                        # One-command Windows launcher
```

---

## Setup & Running Locally (Windows PowerShell)

### 1. Backend Setup
```powershell
cd "e:\nhaci hackathon\backend"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```
Optional: copy `backend\.env.example` to `backend\.env` and set `MISTRAL_API_KEY` for optional LLM narrative enrichment.

### 2. Frontend Setup
```powershell
cd "e:\nhaci hackathon\frontend"
npm install
```

### 3. Start Application
Run the one-command launcher from the root folder:
```powershell
cd "e:\nhaci hackathon"
.\start.ps1
```
Or start each server in its own terminal:
```powershell
# Terminal 1 (Backend on port 8000)
cd "e:\nhaci hackathon\backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# Terminal 2 (Frontend on port 5173)
cd "e:\nhaci hackathon\frontend"
npm run dev
```

Open **`http://localhost:5173`** in your browser.
- **Demo Engineer Login**: `engineer@dprguardian.in` / `DprGuardian@2026` (or register a new account).
- **API Docs (Swagger)**: `http://127.0.0.1:8000/docs`

---

## Verification & Tests

```powershell
# End-to-end backend API & pipeline test
cd "e:\nhaci hackathon\backend"
.\.venv\Scripts\python.exe test_e2e.py

# Geospatial boundary, swap detection & chainage interpolation test
.\.venv\Scripts\python.exe test_geo.py

# Frontend production build verification
cd "e:\nhaci hackathon\frontend"
npm run build
```
