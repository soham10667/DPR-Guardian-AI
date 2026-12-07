import json
from typing import Any, Dict, List, TypedDict
import httpx
from langgraph.graph import StateGraph, END

from app.config import settings
from app.database import db_session, utc_now
from app.services.document_processor import process_document_file
from app.services.extractor import extract_from_processed_document
from app.services.validation_engine import run_cross_document_validation
from app.services.knowledge_graph import build_project_knowledge_graph


class EngineeringAgentState(TypedDict):
    project_id: int
    project: Dict[str, Any]
    documents: List[Dict[str, Any]]
    entities: List[Dict[str, Any]]
    discrepancies: List[Dict[str, Any]]
    kg_data: Dict[str, Any]
    agent_logs: List[Dict[str, Any]]
    audit_summary: Dict[str, Any]


def _log_agent_step(project_id: int, agent_name: str, status: str, message: str, meta: Dict[str, Any] = None):
    now = utc_now()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO agent_logs (project_id, agent_name, step_status, message, metadata_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (project_id, agent_name, status, message, json.dumps(meta or {}), now),
        )
    return {
        "agent_name": agent_name,
        "step_status": status,
        "message": message,
        "metadata": meta or {},
        "created_at": now,
    }


def _optional_mistral_summary(prompt: str) -> str:
    if not settings.mistral_api_key:
        return ""
    try:
        resp = httpx.post(
            "https://api.mistral.ai/v1/chat/completions",
            headers={"Authorization": f"Bearer {settings.mistral_api_key}"},
            json={
                "model": settings.mistral_model,
                "messages": [
                    {
                        "role": "system",
                        "content": "You are a senior NHAI Highway Engineering Auditor. Be concise, factual, and cite only provided evidence.",
                    },
                    {"role": "user", "content": prompt},
                ],
                "temperature": 0.1,
                "max_tokens": 350,
            },
            timeout=15.0,
        )
        if resp.status_code == 200:
            data = resp.json()
            return data["choices"][0]["message"]["content"].strip()
    except Exception:
        pass
    return ""


def node_document_intelligence(state: EngineeringAgentState) -> EngineeringAgentState:
    pid = state["project_id"]
    docs = state["documents"]
    all_entities: List[Dict[str, Any]] = []

    # Clear previous extracted entities for clean re-run
    with db_session() as conn:
        conn.execute("DELETE FROM extracted_entities WHERE project_id = ?", (pid,))

    processed_count = 0
    for doc in docs:
        if doc["doc_type"] in ("drawing_pdf", "drawing_cad"):
            # Drawing Analysis Agent will process drawings, or we parse basic metadata here
            continue
        try:
            parsed = process_document_file(doc["file_path"])
            ents = extract_from_processed_document(doc, parsed)
            all_entities.extend(ents)
            processed_count += 1
            with db_session() as conn:
                conn.execute(
                    """
                    UPDATE documents SET status = 'processed', page_count = ?, ocr_used = ?,
                    summary_json = ?, processed_at = ? WHERE id = ?
                    """,
                    (
                        parsed.get("page_count", 0),
                        1 if parsed.get("ocr_used") else 0,
                        json.dumps({"entity_count": len(ents), "format": parsed.get("format")}),
                        utc_now(),
                        doc["id"],
                    ),
                )
        except Exception as exc:
            with db_session() as conn:
                conn.execute(
                    "UPDATE documents SET status = 'failed', error_message = ? WHERE id = ?",
                    (str(exc), doc["id"]),
                )

    log = _log_agent_step(
        pid,
        "Document Intelligence Agent",
        "completed",
        f"Processed {processed_count} DPR/Schedule/BOQ documents and extracted {len(all_entities)} structured entities.",
        {"processed_docs": processed_count, "entities_extracted": len(all_entities)},
    )
    return {
        **state,
        "entities": all_entities,
        "agent_logs": [*state["agent_logs"], log],
    }


def node_drawing_analysis(state: EngineeringAgentState) -> EngineeringAgentState:
    pid = state["project_id"]
    docs = state["documents"]
    drawing_entities: List[Dict[str, Any]] = []
    dwg_count = 0

    for doc in docs:
        if doc["doc_type"] not in ("drawing_pdf", "drawing_cad"):
            continue
        try:
            parsed = process_document_file(doc["file_path"])
            ents = extract_from_processed_document(doc, parsed)
            drawing_entities.extend(ents)
            dwg_count += 1
            with db_session() as conn:
                conn.execute(
                    """
                    UPDATE documents SET status = 'processed', page_count = ?, ocr_used = ?,
                    summary_json = ?, processed_at = ? WHERE id = ?
                    """,
                    (
                        parsed.get("page_count", 0),
                        1 if parsed.get("ocr_used") else 0,
                        json.dumps({"entity_count": len(ents), "format": parsed.get("format")}),
                        utc_now(),
                        doc["id"],
                    ),
                )
        except Exception as exc:
            with db_session() as conn:
                conn.execute(
                    "UPDATE documents SET status = 'failed', error_message = ? WHERE id = ?",
                    (str(exc), doc["id"]),
                )

    combined = [*state["entities"], *drawing_entities]

    # Persist all extracted entities to SQLite
    now = utc_now()
    with db_session() as conn:
        for ent in combined:
            cur = conn.execute(
                """
                INSERT INTO extracted_entities (
                    project_id, document_id, entity_type, name, identifier, attributes_json,
                    source_doc, page_number, table_name, sheet_name, cell_ref, raw_text,
                    confidence, uncertainty_flag, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    pid,
                    ent["document_id"],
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
            ent["id"] = cur.lastrowid

    log = _log_agent_step(
        pid,
        "Drawing Analysis Agent",
        "completed",
        f"Analyzed {dwg_count} engineering drawing(s) (PDF/CAD) and extracted {len(drawing_entities)} structural & annotation entities.",
        {"drawings_processed": dwg_count, "drawing_entities": len(drawing_entities)},
    )
    return {
        **state,
        "entities": combined,
        "agent_logs": [*state["agent_logs"], log],
    }


def node_geometry_validation(state: EngineeringAgentState) -> EngineeringAgentState:
    pid = state["project_id"]
    all_findings = run_cross_document_validation(state["project"], state["documents"], state["entities"])
    geom_findings = [
        f for f in all_findings if f["detected_by_agent"] in ("Geometry Validation Agent", "Drawing Analysis Agent")
    ]
    log = _log_agent_step(
        pid,
        "Geometry Validation Agent",
        "completed",
        f"Validated chainages, structure inventories, and road dimensions; flagged {len(geom_findings)} geometric/structural finding(s).",
        {"findings_count": len(geom_findings)},
    )
    return {
        **state,
        "discrepancies": all_findings,
        "agent_logs": [*state["agent_logs"], log],
    }


def node_quantity_validation(state: EngineeringAgentState) -> EngineeringAgentState:
    pid = state["project_id"]
    qty_findings = [f for f in state["discrepancies"] if f["detected_by_agent"] == "Quantity Validation Agent"]
    boq_count = sum(1 for e in state["entities"] if e["entity_type"] == "boq_item")
    log = _log_agent_step(
        pid,
        "Quantity Validation Agent",
        "completed",
        f"Cross-checked {boq_count} BOQ line items for arithmetic, duplicates, and cross-document quantity variances; flagged {len(qty_findings)} issue(s).",
        {"boq_items_checked": boq_count, "findings_count": len(qty_findings)},
    )
    return {**state, "agent_logs": [*state["agent_logs"], log]}


def node_cost_intelligence(state: EngineeringAgentState) -> EngineeringAgentState:
    pid = state["project_id"]
    cost_findings = [f for f in state["discrepancies"] if f["detected_by_agent"] == "Cost Intelligence Agent"]
    boq_total = sum(
        (e.get("attributes") or {}).get("amount") or 0.0
        for e in state["entities"]
        if e["entity_type"] == "boq_item"
    )
    log = _log_agent_step(
        pid,
        "Cost Intelligence Agent",
        "completed",
        f"Audited aggregate BOQ value ({boq_total:,.2f}) and statistical outliers; detected {len(cost_findings)} cost anomaly(ies).",
        {"boq_total": round(boq_total, 2), "findings_count": len(cost_findings)},
    )
    return {**state, "agent_logs": [*state["agent_logs"], log]}


def node_risk_assessment(state: EngineeringAgentState) -> EngineeringAgentState:
    pid = state["project_id"]
    discrepancies = state["discrepancies"]

    # Persist discrepancies & build Knowledge Graph
    now = utc_now()
    with db_session() as conn:
        conn.execute("DELETE FROM discrepancies WHERE project_id = ?", (pid,))
        for d in discrepancies:
            cur = conn.execute(
                """
                INSERT INTO discrepancies (
                    finding_code, project_id, title, description, category, severity,
                    risk_score, confidence, affected_component, original_value, compared_value,
                    source_documents_json, evidence_refs_json, explanation, suggested_action,
                    investigation_status, investigation_trace_json, detected_by_agent, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '[]', ?, ?, ?)
                """,
                (
                    d["finding_code"],
                    pid,
                    d["title"],
                    d["description"],
                    d["category"],
                    d["severity"],
                    d["risk_score"],
                    d["confidence"],
                    d["affected_component"],
                    d["original_value"],
                    d["compared_value"],
                    json.dumps(d["source_documents"]),
                    json.dumps(d["evidence_refs"]),
                    d["explanation"],
                    d["suggested_action"],
                    d["detected_by_agent"],
                    now,
                    now,
                ),
            )
            d["id"] = cur.lastrowid

    kg_data = build_project_knowledge_graph(state["project"], state["entities"], discrepancies)
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO knowledge_graphs (project_id, graph_json, stats_json, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(project_id) DO UPDATE SET
                graph_json = excluded.graph_json,
                stats_json = excluded.stats_json,
                updated_at = excluded.updated_at
            """,
            (pid, json.dumps({"nodes": kg_data["nodes"], "edges": kg_data["edges"]}), json.dumps(kg_data["stats"]), now),
        )

    crit_high = sum(1 for d in discrepancies if d["severity"] in ("Critical", "High"))
    log = _log_agent_step(
        pid,
        "Risk Assessment Agent",
        "completed",
        f"Scored {len(discrepancies)} findings ({crit_high} Critical/High) and constructed Knowledge Graph ({kg_data['stats']['total_nodes']} nodes, {kg_data['stats']['total_edges']} edges).",
        {"total_findings": len(discrepancies), "critical_high": crit_high, "kg_stats": kg_data["stats"]},
    )
    return {
        **state,
        "kg_data": kg_data,
        "agent_logs": [*state["agent_logs"], log],
    }


def node_audit_report(state: EngineeringAgentState) -> EngineeringAgentState:
    pid = state["project_id"]
    discrepancies = state["discrepancies"]
    sev_counts: Dict[str, int] = {}
    for d in discrepancies:
        sev_counts[d["severity"]] = sev_counts.get(d["severity"], 0) + 1

    llm_note = _optional_mistral_summary(
        f"Summarize validation of project '{state['project']['name']}' ({state['project']['highway_code']}): "
        f"{len(state['documents'])} docs, {len(state['entities'])} entities, {len(discrepancies)} discrepancies "
        f"({sev_counts})."
    )

    summary = {
        "total_documents": len(state["documents"]),
        "total_entities": len(state["entities"]),
        "total_discrepancies": len(discrepancies),
        "severity_breakdown": sev_counts,
        "kg_stats": state["kg_data"].get("stats", {}),
        "executive_note": llm_note
        or (
            f"Automated cross-document audit completed across {len(state['documents'])} documents. "
            f"Identified {len(discrepancies)} traceable findings requiring engineering review."
        ),
    }

    with db_session() as conn:
        conn.execute(
            "UPDATE projects SET status = 'validated', updated_at = ? WHERE id = ?",
            (utc_now(), pid),
        )

    log = _log_agent_step(
        pid,
        "Audit Report Agent",
        "completed",
        "Compiled evidence-linked audit summary and prepared ReportLab PDF export.",
        summary,
    )
    return {
        **state,
        "audit_summary": summary,
        "agent_logs": [*state["agent_logs"], log],
    }


def build_validation_graph():
    workflow = StateGraph(EngineeringAgentState)
    workflow.add_node("document_intelligence", node_document_intelligence)
    workflow.add_node("drawing_analysis", node_drawing_analysis)
    workflow.add_node("geometry_validation", node_geometry_validation)
    workflow.add_node("quantity_validation", node_quantity_validation)
    workflow.add_node("cost_intelligence", node_cost_intelligence)
    workflow.add_node("risk_assessment", node_risk_assessment)
    workflow.add_node("audit_report", node_audit_report)

    workflow.set_entry_point("document_intelligence")
    workflow.add_edge("document_intelligence", "drawing_analysis")
    workflow.add_edge("drawing_analysis", "geometry_validation")
    workflow.add_edge("geometry_validation", "quantity_validation")
    workflow.add_edge("quantity_validation", "cost_intelligence")
    workflow.add_edge("cost_intelligence", "risk_assessment")
    workflow.add_edge("risk_assessment", "audit_report")
    workflow.add_edge("audit_report", END)
    return workflow.compile()


_compiled_graph = build_validation_graph()


def run_multi_agent_pipeline(project_id: int) -> Dict[str, Any]:
    with db_session() as conn:
        proj_row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj_row:
            raise ValueError(f"Project {project_id} not found")
        project = dict(proj_row)
        doc_rows = conn.execute("SELECT * FROM documents WHERE project_id = ?", (project_id,)).fetchall()
        documents = [dict(r) for r in doc_rows]
        conn.execute("DELETE FROM agent_logs WHERE project_id = ?", (project_id,))
        conn.execute("UPDATE projects SET status = 'validating', updated_at = ? WHERE id = ?", (utc_now(), project_id))

    initial_state: EngineeringAgentState = {
        "project_id": project_id,
        "project": project,
        "documents": documents,
        "entities": [],
        "discrepancies": [],
        "kg_data": {},
        "agent_logs": [],
        "audit_summary": {},
    }
    final_state = _compiled_graph.invoke(initial_state)
    return {
        "project_id": project_id,
        "audit_summary": final_state["audit_summary"],
        "agent_logs": final_state["agent_logs"],
    }
