import json
from typing import Any, Dict, List
from app.database import db_session, parse_json_field, utc_now


def investigate_discrepancy(discrepancy_id: int) -> Dict[str, Any]:
    with db_session() as conn:
        row = conn.execute("SELECT * FROM discrepancies WHERE id = ?", (discrepancy_id,)).fetchone()
        if not row:
            raise ValueError(f"Discrepancy {discrepancy_id} not found")
        disc = dict(row)
        pid = disc["project_id"]

        entities = [
            dict(r)
            for r in conn.execute("SELECT * FROM extracted_entities WHERE project_id = ?", (pid,)).fetchall()
        ]
        documents = [
            dict(r)
            for r in conn.execute("SELECT * FROM documents WHERE project_id = ?", (pid,)).fetchall()
        ]

    comp = disc["affected_component"]
    comp_upper = comp.upper()
    cat = disc["category"]

    # Step 1: Identify affected component
    step1 = {
        "step": 1,
        "title": "Identify Affected Engineering Component",
        "finding": f"Target component identified as '{comp}' under category '{cat}' (Severity: {disc['severity']}, Risk Score: {disc['risk_score']}).",
        "evidence": [f"Finding {disc['finding_code']}: {disc['title']}"],
    }

    # Step 2: Search all uploaded documents for related references
    # Handle ALL_BRIDGES / ALL_CULVERTS etc.
    search_tokens = [comp_upper]
    if comp_upper.startswith("ALL_"):
        stype_token = comp_upper.replace("ALL_", "").rstrip("S").lower()
        matching_entities = [e for e in entities if e["entity_type"] == stype_token]
    else:
        matching_entities = [
            e
            for e in entities
            if comp_upper in (e["identifier"] or "").upper()
            or comp_upper in (e["name"] or "").upper()
            or comp_upper in (e["raw_text"] or "").upper()
        ]

    docs_hit = sorted({e["source_doc"] for e in matching_entities})
    step2 = {
        "step": 2,
        "title": "Search All Uploaded Documents",
        "finding": f"Searched {len(documents)} project document(s); found {len(matching_entities)} matching reference(s) across {len(docs_hit)} document(s).",
        "evidence": docs_hit or ["No direct string matches outside primary finding"],
    }

    # Step 3: Match chainage, structure identifiers and descriptions
    chainages_seen = set()
    idents_seen = set()
    for e in matching_entities:
        attrs = parse_json_field(e["attributes_json"], {})
        if attrs.get("chainage"):
            chainages_seen.add(attrs["chainage"])
        if e["identifier"]:
            idents_seen.add(e["identifier"])

    step3 = {
        "step": 3,
        "title": "Match Chainage, Identifiers & Descriptions",
        "finding": (
            f"Matched identifiers: {', '.join(sorted(idents_seen)) or comp}. "
            f"Associated chainage(s): {', '.join(sorted(chainages_seen)) or 'None explicitly linked'}."
        ),
        "evidence": [
            f"{e['source_doc']} (p.{e['page_number'] or '-'} / {e['cell_ref'] or '-'}): {e['name']}"
            for e in matching_entities[:6]
        ],
    }

    # Step 4: Identify related BOQ and technical schedule entries
    related_boq = [
        e
        for e in entities
        if e["entity_type"] == "boq_item"
        and (
            comp_upper in (e["raw_text"] or "").upper()
            or comp_upper in (e["identifier"] or "").upper()
            or any(ch in (e["raw_text"] or "") for ch in chainages_seen)
        )
    ]
    related_sched = [
        e
        for e in matching_entities
        if any(k in e["source_doc"].lower() for k in ["sched", "bridge", "culvert"])
    ]
    step4 = {
        "step": 4,
        "title": "Identify Related BOQ & Technical Schedule Entries",
        "finding": f"Located {len(related_boq)} related BOQ item(s) and {len(related_sched)} technical schedule entry(ies).",
        "evidence": [
            f"BOQ {b['identifier']} ({b['source_doc']} {b['sheet_name']} {b['cell_ref']}): {b['name']}"
            for b in related_boq[:4]
        ]
        + [
            f"Schedule {s['identifier']} ({s['source_doc']} {s['cell_ref']}): {s['raw_text'][:90]}"
            for s in related_sched[:4]
        ],
    }

    # Step 5: Root cause classification
    if cat in ("structure_count_mismatch", "missing_schedule_entry"):
        cause = "Missing Information: Structure is present in DPR/Drawings but omitted from one or more schedule/inventory tables."
    elif cat in ("chainage_mismatch", "dimension_mismatch", "boq_quantity_discrepancy", "boq_arithmetic_error"):
        cause = "Conflicting Values: Multiple documents reference the same component with numerically divergent values."
    elif cat == "duplicate_boq_item":
        cause = "Duplicate Entry: Identical BOQ item code appears multiple times, risking double-counting."
    elif cat == "uncertainty_verification":
        cause = "Extraction Uncertainty: Scanned/drawing text had low confidence and requires human inspection."
    else:
        cause = "Cost/Statistical Anomaly: Value deviates significantly from expected engineering distribution."

    step5 = {
        "step": 5,
        "title": "Root Cause Examination",
        "finding": cause,
        "evidence": [f"Original: {disc['original_value']}", f"Compared: {disc['compared_value']}"],
    }

    # Step 6: Gather supporting evidence
    refs = parse_json_field(disc["evidence_refs_json"], [])
    step6 = {
        "step": 6,
        "title": "Compile Traceable Source Evidence",
        "finding": f"Compiled {len(refs)} verifiable source citation(s) with document, page, sheet, and cell coordinates.",
        "evidence": [
            f"{r.get('document')} | p.{r.get('page', '-')} | {r.get('sheet', '')} {r.get('cell_ref', '')} -> {r.get('snippet', '')[:100]}"
            for r in refs
        ],
    }

    # Step 7: Investigation Summary
    summary_text = (
        f"Investigation of {disc['finding_code']} ({disc['title']}) confirms {cause.split(':')[0].lower()} "
        f"across {len(docs_hit)} document(s). Primary evidence: {disc['original_value']} vs {disc['compared_value']}."
    )
    step7 = {
        "step": 7,
        "title": "Investigation Summary",
        "finding": summary_text,
        "evidence": [disc["explanation"]],
    }

    # Step 8: Recommended Corrective / Verification Actions
    step8 = {
        "step": 8,
        "title": "Recommended Verification & Corrective Actions",
        "finding": disc["suggested_action"],
        "evidence": [
            "Do not auto-overwrite engineering documents; confirm authoritative revision with Project Director / Design Consultant."
        ],
    }

    trace = [step1, step2, step3, step4, step5, step6, step7, step8]
    now = utc_now()
    new_status = "investigated" if disc["investigation_status"] == "pending" else disc["investigation_status"]

    with db_session() as conn:
        conn.execute(
            """
            UPDATE discrepancies
            SET investigation_trace_json = ?, investigation_status = ?, updated_at = ?
            WHERE id = ?
            """,
            (json.dumps(trace), new_status, now, discrepancy_id),
        )
        conn.execute(
            """
            INSERT INTO review_actions (
                discrepancy_id, project_id, action, reviewer_name, comment,
                previous_status, new_status, edited_fields_json, created_at
            ) VALUES (?, ?, 'investigate', 'Investigation Agent', ?, ?, ?, '{}', ?)
            """,
            (
                discrepancy_id,
                pid,
                "Executed 8-step cross-document discrepancy investigation.",
                disc["investigation_status"],
                new_status,
                now,
            ),
        )

    return {
        "discrepancy_id": discrepancy_id,
        "finding_code": disc["finding_code"],
        "investigation_status": new_status,
        "trace": trace,
    }
