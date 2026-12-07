import importlib.util
import json
import shutil
from pathlib import Path
from typing import List
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.config import settings
from app.database import db_session, parse_json_field, utc_now
from app.models import DocumentOut, ProjectCreate, ProjectOut
from app.services.agents import run_multi_agent_pipeline
from app.services.document_processor import process_document_file
from app.services.extractor import extract_from_processed_document

router = APIRouter(prefix="/api", tags=["projects"])


@router.get("/dashboard")
def get_dashboard_stats():
    with db_session() as conn:
        projects = [dict(r) for r in conn.execute("SELECT * FROM projects ORDER BY updated_at DESC").fetchall()]
        total_docs = conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
        processed_docs = conn.execute("SELECT COUNT(*) FROM documents WHERE status = 'processed'").fetchone()[0]
        total_entities = conn.execute("SELECT COUNT(*) FROM extracted_entities").fetchone()[0]
        total_discrepancies = conn.execute("SELECT COUNT(*) FROM discrepancies").fetchone()[0]
        crit_high = conn.execute(
            "SELECT COUNT(*) FROM discrepancies WHERE severity IN ('Critical', 'High')"
        ).fetchone()[0]
        reviewed_count = conn.execute(
            "SELECT COUNT(*) FROM discrepancies WHERE investigation_status IN ('accepted', 'rejected', 'resolved')"
        ).fetchone()[0]

        sev_rows = conn.execute(
            "SELECT severity, COUNT(*) as cnt FROM discrepancies GROUP BY severity"
        ).fetchall()
        severity_distribution = {r["severity"]: r["cnt"] for r in sev_rows}

        cat_rows = conn.execute(
            "SELECT category, COUNT(*) as cnt FROM discrepancies GROUP BY category"
        ).fetchall()
        category_distribution = {r["category"]: r["cnt"] for r in cat_rows}

        recent_logs = [
            {
                **dict(r),
                "metadata": parse_json_field(r["metadata_json"], {}),
            }
            for r in conn.execute(
                """
                SELECT a.*, p.name as project_name, p.highway_code
                FROM agent_logs a
                JOIN projects p ON p.id = a.project_id
                ORDER BY a.id DESC LIMIT 15
                """
            ).fetchall()
        ]

        project_summaries = []
        for p in projects:
            pid = p["id"]
            d_cnt = conn.execute("SELECT COUNT(*) FROM documents WHERE project_id = ?", (pid,)).fetchone()[0]
            p_cnt = conn.execute("SELECT COUNT(*) FROM documents WHERE project_id = ? AND status = 'processed'", (pid,)).fetchone()[0]
            f_cnt = conn.execute("SELECT COUNT(*) FROM discrepancies WHERE project_id = ?", (pid,)).fetchone()[0]
            ch_cnt = conn.execute(
                "SELECT COUNT(*) FROM discrepancies WHERE project_id = ? AND severity IN ('Critical', 'High')", (pid,)
            ).fetchone()[0]
            project_summaries.append(
                {
                    **p,
                    "document_count": d_cnt,
                    "processed_count": p_cnt,
                    "discrepancy_count": f_cnt,
                    "critical_high_count": ch_cnt,
                }
            )

    return {
        "active_projects": len(projects),
        "documents_uploaded": total_docs,
        "documents_processed": processed_docs,
        "entities_extracted": total_entities,
        "detected_discrepancies": total_discrepancies,
        "critical_high_findings": crit_high,
        "reviewed_findings": reviewed_count,
        "review_progress_pct": round((reviewed_count / total_discrepancies) * 100, 1) if total_discrepancies else 0.0,
        "severity_distribution": severity_distribution,
        "category_distribution": category_distribution,
        "recent_agent_activities": recent_logs,
        "projects": project_summaries,
    }


@router.get("/projects", response_model=List[ProjectOut])
def list_projects():
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM projects ORDER BY updated_at DESC").fetchall()
        out = []
        for r in rows:
            p = dict(r)
            pid = p["id"]
            p["document_count"] = conn.execute("SELECT COUNT(*) FROM documents WHERE project_id = ?", (pid,)).fetchone()[0]
            p["processed_count"] = conn.execute("SELECT COUNT(*) FROM documents WHERE project_id = ? AND status = 'processed'", (pid,)).fetchone()[0]
            p["discrepancy_count"] = conn.execute("SELECT COUNT(*) FROM discrepancies WHERE project_id = ?", (pid,)).fetchone()[0]
            p["critical_high_count"] = conn.execute(
                "SELECT COUNT(*) FROM discrepancies WHERE project_id = ? AND severity IN ('Critical', 'High')", (pid,)
            ).fetchone()[0]
            out.append(p)
        return out


@router.post("/projects", response_model=ProjectOut)
def create_project(payload: ProjectCreate):
    now = utc_now()
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO projects (name, highway_code, corridor, state, total_length_km, description, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'created', ?, ?)
            """,
            (
                payload.name,
                payload.highway_code,
                payload.corridor,
                payload.state,
                payload.total_length_km,
                payload.description,
                now,
                now,
            ),
        )
        pid = cur.lastrowid
        row = dict(conn.execute("SELECT * FROM projects WHERE id = ?", (pid,)).fetchone())
    return {**row, "document_count": 0, "processed_count": 0, "discrepancy_count": 0, "critical_high_count": 0}


@router.get("/projects/{project_id}", response_model=ProjectOut)
def get_project(project_id: int):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Project not found")
        p = dict(row)
        p["document_count"] = conn.execute("SELECT COUNT(*) FROM documents WHERE project_id = ?", (project_id,)).fetchone()[0]
        p["processed_count"] = conn.execute("SELECT COUNT(*) FROM documents WHERE project_id = ? AND status = 'processed'", (project_id,)).fetchone()[0]
        p["discrepancy_count"] = conn.execute("SELECT COUNT(*) FROM discrepancies WHERE project_id = ?", (project_id,)).fetchone()[0]
        p["critical_high_count"] = conn.execute(
            "SELECT COUNT(*) FROM discrepancies WHERE project_id = ? AND severity IN ('Critical', 'High')", (project_id,)
        ).fetchone()[0]
        return p


@router.delete("/projects/{project_id}")
def delete_project(project_id: int):
    with db_session() as conn:
        cur = conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Project not found")
    return {"deleted": True, "project_id": project_id}


@router.get("/projects/{project_id}/documents", response_model=List[DocumentOut])
def list_documents(project_id: int):
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM documents WHERE project_id = ? ORDER BY id ASC", (project_id,)).fetchall()
        return [
            {
                **dict(r),
                "ocr_used": bool(r["ocr_used"]),
                "summary": parse_json_field(r["summary_json"], {}),
            }
            for r in rows
        ]


@router.post("/projects/{project_id}/documents", response_model=DocumentOut)
async def upload_document(
    project_id: int,
    doc_type: str = Form("dpr_pdf"),
    file: UploadFile = File(...),
):
    with db_session() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")

    proj_dir = Path(settings.upload_dir) / f"project_{project_id}"
    proj_dir.mkdir(parents=True, exist_ok=True)
    safe_name = Path(file.filename or "document").name
    dest = proj_dir / safe_name

    with dest.open("wb") as f:
        shutil.copyfileobj(file.file, f)

    file_size = dest.stat().st_size
    now = utc_now()
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO documents (project_id, filename, doc_type, file_path, file_size, status, uploaded_at)
            VALUES (?, ?, ?, ?, ?, 'uploaded', ?)
            """,
            (project_id, safe_name, doc_type, str(dest), file_size, now),
        )
        doc_id = cur.lastrowid
        row = dict(conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone())

    return {
        **row,
        "ocr_used": bool(row["ocr_used"]),
        "summary": parse_json_field(row["summary_json"], {}),
    }


@router.get("/documents/{doc_id}/file")
def get_document_file(doc_id: int):
    with db_session() as conn:
        row = conn.execute("SELECT filename, file_path FROM documents WHERE id = ?", (doc_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")
    fpath = Path(row["file_path"])
    if not fpath.exists():
        raise HTTPException(status_code=404, detail="File not found on disk")
    ext = fpath.suffix.lower()
    media = "application/pdf" if ext == ".pdf" else (
        "image/png" if ext == ".png" else (
            "image/jpeg" if ext in (".jpg", ".jpeg") else "application/octet-stream"
        )
    )
    return FileResponse(path=str(fpath), media_type=media, headers={"Content-Disposition": f'inline; filename="{row["filename"]}"'})


@router.delete("/documents/{doc_id}")
def delete_document(doc_id: int):
    with db_session() as conn:
        row = conn.execute("SELECT file_path FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Document not found")
        conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
    try:
        Path(row["file_path"]).unlink(missing_ok=True)
    except Exception:
        pass
    return {"deleted": True, "document_id": doc_id}


@router.post("/documents/{doc_id}/reprocess")
def reprocess_document(doc_id: int):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Document not found")
        doc = dict(row)

    try:
        parsed = process_document_file(doc["file_path"])
        ents = extract_from_processed_document(doc, parsed)
        now = utc_now()
        with db_session() as conn:
            conn.execute("DELETE FROM extracted_entities WHERE document_id = ?", (doc_id,))
            for ent in ents:
                conn.execute(
                    """
                    INSERT INTO extracted_entities (
                        project_id, document_id, entity_type, name, identifier, attributes_json,
                        source_doc, page_number, table_name, sheet_name, cell_ref, raw_text,
                        confidence, uncertainty_flag, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        doc["project_id"],
                        doc_id,
                        ent["entity_type"],
                        ent["name"],
                        ent["identifier"],
                        json.dumps(ent.get("attributes", {})),
                        ent["source_doc"],
                        ent.get("page_number", 0),
                        ent.get("table_name", ""),
                        ent.get("sheet_name", ""),
                        ent.get("cell_ref", ""),
                        ent.get("raw_text", ""),
                        ent.get("confidence", 0.9),
                        1 if ent.get("uncertainty_flag") else 0,
                        now,
                    ),
                )
            conn.execute(
                """
                UPDATE documents SET status = 'processed', page_count = ?, ocr_used = ?,
                error_message = '', summary_json = ?, processed_at = ? WHERE id = ?
                """,
                (
                    parsed.get("page_count", 0),
                    1 if parsed.get("ocr_used") else 0,
                    json.dumps({"entity_count": len(ents), "format": parsed.get("format")}),
                    now,
                    doc_id,
                ),
            )
            updated = dict(conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone())
        return {
            **updated,
            "ocr_used": bool(updated["ocr_used"]),
            "summary": parse_json_field(updated["summary_json"], {}),
            "entities_extracted": len(ents),
        }
    except Exception as exc:
        with db_session() as conn:
            conn.execute("UPDATE documents SET status = 'failed', error_message = ? WHERE id = ?", (str(exc), doc_id))
        raise HTTPException(status_code=500, detail=f"Reprocessing failed: {exc}")


@router.post("/projects/{project_id}/validate")
def validate_project(project_id: int):
    with db_session() as conn:
        doc_cnt = conn.execute("SELECT COUNT(*) FROM documents WHERE project_id = ?", (project_id,)).fetchone()[0]
    if doc_cnt == 0:
        raise HTTPException(status_code=400, detail="Upload at least one document before running validation.")
    try:
        return run_multi_agent_pipeline(project_id)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Validation pipeline failed: {exc}")


@router.get("/projects/{project_id}/agent-logs")
def get_agent_logs(project_id: int):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM agent_logs WHERE project_id = ? ORDER BY id ASC", (project_id,)
        ).fetchall()
        return [{**dict(r), "metadata": parse_json_field(r["metadata_json"], {})} for r in rows]


@router.post("/projects/demo/load-nh44")
def load_nh44_demo_project(auto_validate: bool = True):
    """Generates real NH-44 PDF/Excel/DXF files on disk, creates a project, uploads them, and runs validation."""
    root_dir = Path(__file__).resolve().parent.parent.parent.parent
    sample_dir = root_dir / "sample_data"
    spec = importlib.util.spec_from_file_location("generate_samples", sample_dir / "generate_samples.py")
    if spec is None or spec.loader is None:
        raise HTTPException(status_code=500, detail="Unable to load sample_data/generate_samples.py")
    gen_mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gen_mod)

    files = gen_mod.generate_all(sample_dir)
    now = utc_now()

    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO projects (name, highway_code, corridor, state, total_length_km, description, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'created', ?, ?)
            """,
            (
                "NH-44 Four-Laning (Nagpur - Wardha)",
                "NH-44",
                "North-South Corridor",
                "Maharashtra",
                42.5,
                "Demonstrates cross-document DPR validation with deliberate bridge count, chainage, span, BOQ quantity, duplicate & arithmetic discrepancies.",
                now,
                now,
            ),
        )
        pid = cur.lastrowid

        proj_dir = Path(settings.upload_dir) / f"project_{pid}"
        proj_dir.mkdir(parents=True, exist_ok=True)

        for doc_type, src_path in files.items():
            dest = proj_dir / src_path.name
            shutil.copy2(src_path, dest)
            conn.execute(
                """
                INSERT INTO documents (project_id, filename, doc_type, file_path, file_size, status, uploaded_at)
                VALUES (?, ?, ?, ?, ?, 'uploaded', ?)
                """,
                (pid, src_path.name, doc_type, str(dest), dest.stat().st_size, now),
            )

    result = {"project_id": pid, "files_loaded": [p.name for p in files.values()]}
    if auto_validate:
        pipeline_res = run_multi_agent_pipeline(pid)
        result["validation"] = pipeline_res
    return result


@router.post("/projects/demo/load-nh753b")
def load_nh753b_website_dataset(auto_validate: bool = True):
    """Loads the real NH-753B (Netrang - Sagbara) DPR dataset from 'data from their website' and runs validation."""
    root_dir = Path(__file__).resolve().parent.parent.parent.parent
    data_dir = root_dir / "data from their website"
    if not data_dir.exists():
        raise HTTPException(status_code=404, detail=f"Folder not found: {data_dir}")

    now = utc_now()
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO projects (name, highway_code, corridor, state, total_length_km, description, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'created', ?, ?)
            """,
            (
                "NH-753B (Netrang - Sagbara) DPR Package",
                "NH-753B",
                "Netrang - Sagbara Section",
                "Gujarat",
                0.0,
                "Official NH-753B DPR dataset including Main Report, Pavement Design, Traffic Survey, Schedules A-D, TCS Drawings, PATSC PPT, and Road Works Cost Estimate.",
                now,
                now,
            ),
        )
        pid = cur.lastrowid
        proj_dir = Path(settings.upload_dir) / f"project_{pid}"
        proj_dir.mkdir(parents=True, exist_ok=True)

        loaded_files: List[str] = []
        for src_path in sorted(data_dir.rglob("*")):
            if not src_path.is_file():
                continue
            ext = src_path.suffix.lower()
            if ext not in (".pdf", ".xlsx", ".xls", ".xlsm", ".pptx", ".dxf"):
                continue

            low = src_path.name.lower()
            if ext in (".xlsx", ".xls", ".xlsm"):
                doc_type = "cost_estimate" if "cost" in low else "boq_excel"
            elif "schedule" in low:
                doc_type = "tech_schedule"
            elif "tcs" in low or "cross section" in str(src_path.parent).lower():
                doc_type = "drawing_pdf"
            else:
                doc_type = "dpr_pdf"

            dest = proj_dir / src_path.name
            shutil.copy2(src_path, dest)
            conn.execute(
                """
                INSERT INTO documents (project_id, filename, doc_type, file_path, file_size, status, uploaded_at)
                VALUES (?, ?, ?, ?, ?, 'uploaded', ?)
                """,
                (pid, src_path.name, doc_type, str(dest), dest.stat().st_size, now),
            )
            loaded_files.append(src_path.name)

    result = {"project_id": pid, "files_loaded": loaded_files}
    if auto_validate:
        result["validation"] = run_multi_agent_pipeline(pid)
    return result
