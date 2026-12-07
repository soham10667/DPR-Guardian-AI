import json
from pathlib import Path
from typing import List
from fastapi import APIRouter, Body, HTTPException
from fastapi.responses import FileResponse, Response

from app.config import settings
from app.database import db_session, parse_json_field, utc_now
from app.models import DiscrepancyOut, ReviewActionRequest, WhatIfRequest
from app.services.investigator import investigate_discrepancy
from app.services.simulator import run_what_if_simulation
from app.services.report_generator import generate_audit_pdf
from app.services.cost_ml_model import get_cost_model_status, train_cost_intelligence_model

router = APIRouter(prefix="/api", tags=["findings"])


def _row_to_discrepancy(r) -> dict:
    d = dict(r)
    d["source_documents"] = parse_json_field(d.pop("source_documents_json", "[]"), [])
    d["evidence_refs"] = parse_json_field(d.pop("evidence_refs_json", "[]"), [])
    d["investigation_trace"] = parse_json_field(d.pop("investigation_trace_json", "[]"), [])
    return d


@router.get("/projects/{project_id}/discrepancies", response_model=List[DiscrepancyOut])
def list_discrepancies(project_id: int):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM discrepancies WHERE project_id = ? ORDER BY risk_score DESC, id ASC",
            (project_id,),
        ).fetchall()
        return [_row_to_discrepancy(r) for r in rows]


@router.post("/discrepancies/{discrepancy_id}/investigate")
def trigger_investigation(discrepancy_id: int):
    try:
        return investigate_discrepancy(discrepancy_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/discrepancies/{discrepancy_id}/review")
def submit_review_action(discrepancy_id: int, payload: ReviewActionRequest):
    if payload.action == "investigate":
        return investigate_discrepancy(discrepancy_id)

    status_map = {
        "accept": "accepted",
        "reject": "rejected",
        "resolve": "resolved",
        "escalate": "escalated",
    }

    with db_session() as conn:
        row = conn.execute("SELECT * FROM discrepancies WHERE id = ?", (discrepancy_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Discrepancy not found")
        disc = dict(row)
        prev_status = disc["investigation_status"]
        new_status = status_map.get(payload.action, prev_status)
        now = utc_now()

        # Apply optional edited fields (e.g., corrected original_value, compared_value, severity, explanation)
        updates = {"investigation_status": new_status, "updated_at": now}
        allowed_edits = {"original_value", "compared_value", "severity", "explanation", "suggested_action"}
        for k, v in (payload.edited_fields or {}).items():
            if k in allowed_edits and v is not None:
                updates[k] = str(v)

        set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
        conn.execute(
            f"UPDATE discrepancies SET {set_clause} WHERE id = ?",
            [*updates.values(), discrepancy_id],
        )

        conn.execute(
            """
            INSERT INTO review_actions (
                discrepancy_id, project_id, action, reviewer_name, comment,
                previous_status, new_status, edited_fields_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                discrepancy_id,
                disc["project_id"],
                payload.action,
                payload.reviewer_name,
                payload.comment,
                prev_status,
                new_status,
                json.dumps(payload.edited_fields or {}),
                now,
            ),
        )
        updated = dict(conn.execute("SELECT * FROM discrepancies WHERE id = ?", (discrepancy_id,)).fetchone())

    return _row_to_discrepancy(updated)


@router.get("/projects/{project_id}/reviews")
def list_review_history(project_id: int):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT r.*, d.finding_code, d.title as discrepancy_title
            FROM review_actions r
            JOIN discrepancies d ON d.id = r.discrepancy_id
            WHERE r.project_id = ?
            ORDER BY r.id DESC
            """,
            (project_id,),
        ).fetchall()
        return [
            {**dict(r), "edited_fields": parse_json_field(r["edited_fields_json"], {})}
            for r in rows
        ]


@router.post("/projects/{project_id}/simulate")
def simulate_what_if(project_id: int, payload: WhatIfRequest):
    return run_what_if_simulation(
        project_id=project_id,
        adjustments=payload.adjustments,
        contingency_pct=payload.contingency_pct,
        escalation_pct=payload.escalation_pct,
    )


@router.get("/projects/{project_id}/report/pdf")
def download_audit_report(project_id: int):
    try:
        pdf_bytes = generate_audit_pdf(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="DPR_Guardian_Audit_Project_{project_id}.pdf"'},
    )


@router.get("/projects/{project_id}/scenarios")
def list_scenarios(project_id: int):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM saved_scenarios WHERE project_id = ? ORDER BY id DESC", (project_id,)
        ).fetchall()
        return [
            {
                **dict(r),
                "adjustments": parse_json_field(r["adjustments_json"], []),
                "result": parse_json_field(r["result_json"], {}),
            }
            for r in rows
        ]


@router.post("/projects/{project_id}/scenarios")
def save_scenario(
    project_id: int,
    name: str = Body(...),
    payload: WhatIfRequest = Body(...),
):
    sim_res = run_what_if_simulation(
        project_id=project_id,
        adjustments=payload.adjustments,
        contingency_pct=payload.contingency_pct,
        escalation_pct=payload.escalation_pct,
    )
    now = utc_now()
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO saved_scenarios (project_id, name, contingency_pct, escalation_pct, adjustments_json, result_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                project_id,
                name,
                payload.contingency_pct,
                payload.escalation_pct,
                json.dumps([a.model_dump() for a in payload.adjustments]),
                json.dumps(sim_res),
                now,
            ),
        )
        sid = cur.lastrowid
    return {"id": sid, "name": name, "result": sim_res, "created_at": now}


@router.get("/projects/{project_id}/reports")
def list_audit_reports(project_id: int):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM audit_reports WHERE project_id = ? ORDER BY version DESC", (project_id,)
        ).fetchall()
        return [{**dict(r), "summary": parse_json_field(r["summary_json"], {})} for r in rows]


@router.post("/projects/{project_id}/reports/generate")
def generate_versioned_report(project_id: int):
    with db_session() as conn:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        max_ver = conn.execute(
            "SELECT COALESCE(MAX(version), 0) FROM audit_reports WHERE project_id = ?", (project_id,)
        ).fetchone()[0]
        next_ver = max_ver + 1
        discs = [dict(r) for r in conn.execute("SELECT severity, investigation_status FROM discrepancies WHERE project_id = ?", (project_id,)).fetchall()]

    pdf_bytes = generate_audit_pdf(project_id, version=next_ver)
    rep_dir = Path(settings.upload_dir) / f"project_{project_id}" / "reports"
    rep_dir.mkdir(parents=True, exist_ok=True)
    pdf_path = rep_dir / f"Audit_Report_v{next_ver}.pdf"
    pdf_path.write_bytes(pdf_bytes)

    sev_counts = {}
    resolved_cnt = 0
    for d in discs:
        sev_counts[d["severity"]] = sev_counts.get(d["severity"], 0) + 1
        if d["investigation_status"] in ("resolved", "accepted"):
            resolved_cnt += 1

    summary = {
        "total_discrepancies": len(discs),
        "resolved_or_accepted": resolved_cnt,
        "severity_breakdown": sev_counts,
        "file_size": len(pdf_bytes),
    }
    now = utc_now()
    title = f"{proj['highway_code']} Engineering Audit Report v{next_ver}.0"
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO audit_reports (project_id, version, title, pdf_path, summary_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (project_id, next_ver, title, str(pdf_path), json.dumps(summary), now),
        )
        rid = cur.lastrowid
    return {"id": rid, "project_id": project_id, "version": next_ver, "title": title, "summary": summary, "created_at": now}


@router.get("/reports/{report_id}/pdf")
def get_versioned_report_pdf(report_id: int, download: bool = False):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM audit_reports WHERE id = ?", (report_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Report not found")
    fpath = Path(row["pdf_path"])
    if not fpath.exists():
        raise HTTPException(status_code=404, detail="Report PDF missing on disk")
    disp = "attachment" if download else "inline"
    return FileResponse(
        path=str(fpath),
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disp}; filename="{fpath.name}"'},
    )


@router.get("/reports/compare")
def compare_report_versions(v1: int, v2: int):
    with db_session() as conn:
        r1 = conn.execute("SELECT * FROM audit_reports WHERE id = ?", (v1,)).fetchone()
        r2 = conn.execute("SELECT * FROM audit_reports WHERE id = ?", (v2,)).fetchone()
    if not r1 or not r2:
        raise HTTPException(status_code=404, detail="One or both report versions not found")
    s1 = parse_json_field(r1["summary_json"], {})
    s2 = parse_json_field(r2["summary_json"], {})
    return {
        "v1": {"id": r1["id"], "version": r1["version"], "created_at": r1["created_at"], "summary": s1},
        "v2": {"id": r2["id"], "version": r2["version"], "created_at": r2["created_at"], "summary": s2},
        "delta_discrepancies": (s2.get("total_discrepancies", 0) - s1.get("total_discrepancies", 0)),
        "delta_resolved": (s2.get("resolved_or_accepted", 0) - s1.get("resolved_or_accepted", 0)),
    }


@router.get("/ml/cost-model-status")
def cost_model_status():
    return get_cost_model_status()


@router.post("/ml/train-cost-model")
def retrain_cost_model():
    try:
        return train_cost_intelligence_model()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
