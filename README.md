# DPR-Guardian AI — NHAI Innovation Hackathon 8.0

**An Agentic AI-Powered Cross-Document Intelligence and Digital Twin Framework for Automated Validation of National Highway Detailed Project Reports.**

## Architecture

- **Backend**: FastAPI, Pydantic, SQLite (`dpr_guardian.db`), LangGraph (7 specialized agents), NetworkX (Knowledge Graph), PyMuPDF, OpenCV, PaddleOCR (optional), OpenPyXL, Pandas, ezdxf, Scikit-learn, ReportLab.
- **Frontend**: React 18, Vite, Tailwind CSS, Three.js (3D Highway Digital Twin), React Flow (Knowledge Graph Explorer), Leaflet + OpenStreetMap (GIS Intelligence), Recharts.

## Running Locally

### 1. Backend
```powershell
cd backend
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```
Optional: copy `backend/.env.example` to `backend/.env` and set `MISTRAL_API_KEY` for LLM narrative enrichment.

### 2. Frontend
```powershell
cd frontend
npm run dev
```
Open `http://localhost:5173` and click **"Load & Validate NH-44 Demo"** on the Executive Dashboard to run the full end-to-end multi-document validation workflow.
# DPR-Guardian-AI
