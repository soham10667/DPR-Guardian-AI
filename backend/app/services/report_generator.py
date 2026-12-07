import io
from datetime import datetime, timezone
from typing import Any, Dict, List
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, PageBreak

from app.database import db_session, parse_json_field


NAVY = colors.HexColor("#0F2744")
SLATE = colors.HexColor("#334155")
ACCENT_GREEN = colors.HexColor("#15803D")
LIGHT_BG = colors.HexColor("#F8FAFC")
BORDER_GRAY = colors.HexColor("#CBD5E1")


def generate_audit_pdf(project_id: int, version: int = 1) -> bytes:
    with db_session() as conn:
        proj_row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj_row:
            raise ValueError(f"Project {project_id} not found")
        project = dict(proj_row)

        documents = [
            dict(r) for r in conn.execute("SELECT * FROM documents WHERE project_id = ? ORDER BY id", (project_id,)).fetchall()
        ]
        entities = [
            dict(r) for r in conn.execute("SELECT * FROM extracted_entities WHERE project_id = ?", (project_id,)).fetchall()
        ]
        discrepancies = [
            dict(r) for r in conn.execute("SELECT * FROM discrepancies WHERE project_id = ? ORDER BY risk_score DESC", (project_id,)).fetchall()
        ]
        reviews = [
            dict(r) for r in conn.execute("SELECT * FROM review_actions WHERE project_id = ? ORDER BY created_at DESC LIMIT 20", (project_id,)).fetchall()
        ]

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=16 * mm,
        leftMargin=16 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"DPR-Guardian AI Audit Report - {project['highway_code']}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("TitleNavy", parent=styles["Heading1"], textColor=NAVY, fontSize=18, spaceAfter=4)
    h2_style = ParagraphStyle("H2Navy", parent=styles["Heading2"], textColor=NAVY, fontSize=13, spaceBefore=12, spaceAfter=6)
    body_style = ParagraphStyle("BodySlate", parent=styles["Normal"], textColor=SLATE, fontSize=9.5, leading=13)
    small_style = ParagraphStyle("SmallSlate", parent=styles["Normal"], textColor=SLATE, fontSize=8.2, leading=11)

    story: List[Any] = []

    # Title Page & Table of Contents
    story.append(Spacer(1, 20 * mm))
    story.append(Paragraph("DPR-Guardian AI", ParagraphStyle("CoverBrand", parent=styles["Normal"], textColor=ACCENT_GREEN, fontSize=12, fontName="Helvetica-Bold")))
    story.append(Spacer(1, 3 * mm))
    story.append(Paragraph("National Highway Engineering Validation & Audit Report", ParagraphStyle("CoverTitle", parent=styles["Title"], textColor=NAVY, fontSize=22, leading=28, alignment=0)))
    story.append(Spacer(1, 6 * mm))
    story.append(HRFlowable(width="100%", thickness=2, color=NAVY))
    story.append(Spacer(1, 8 * mm))
    story.append(Paragraph(f"<b>Project Name:</b> {project['name']}", body_style))
    story.append(Paragraph(f"<b>Highway Code:</b> {project['highway_code']}", body_style))
    story.append(Paragraph(f"<b>Corridor / State:</b> {project['corridor'] or 'N/A'} / {project['state'] or 'N/A'}", body_style))
    story.append(Paragraph(f"<b>Total Length:</b> {project['total_length_km']} km", body_style))
    story.append(Paragraph(f"<b>Report Version:</b> v{version}.0", body_style))
    story.append(Paragraph(f"<b>Generated At:</b> {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}", body_style))
    story.append(Spacer(1, 14 * mm))
    story.append(Paragraph("Table of Contents", h2_style))
    toc_rows = [
        ["Section", "Title"],
        ["1", "Executive & Validation Summary"],
        ["2", "Uploaded Document Inventory"],
        ["3", "Structured Engineering Extraction Summary"],
        ["4", "Detailed Discrepancy Findings, Evidence & Investigations"],
        ["5", "Human-in-the-Loop Review Audit Trail"],
    ]
    t_toc = Table(toc_rows, colWidths=[25 * mm, 150 * mm])
    t_toc.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_GRAY),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(t_toc)
    story.append(PageBreak())

    # Header
    story.append(Paragraph(f"DPR-Guardian AI — Engineering Validation Audit Report (v{version}.0)", title_style))
    story.append(
        Paragraph(
            f"<b>Project:</b> {project['name']} ({project['highway_code']}) &nbsp;|&nbsp; "
            f"<b>Corridor:</b> {project['corridor'] or 'N/A'} &nbsp;|&nbsp; "
            f"<b>State:</b> {project['state'] or 'N/A'}",
            body_style,
        )
    )
    story.append(
        Paragraph(
            f"<b>Total Length:</b> {project['total_length_km']} km &nbsp;|&nbsp; "
            f"<b>Status:</b> {project['status'].upper()} &nbsp;|&nbsp; "
            f"<b>Generated:</b> {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
            small_style,
        )
    )
    story.append(Spacer(1, 4 * mm))
    story.append(HRFlowable(width="100%", thickness=1.5, color=NAVY))
    story.append(Spacer(1, 4 * mm))

    # 1. Executive & Validation Summary
    sev_counts: Dict[str, int] = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0, "Informational": 0}
    status_counts: Dict[str, int] = {}
    for d in discrepancies:
        sev_counts[d["severity"]] = sev_counts.get(d["severity"], 0) + 1
        st = d["investigation_status"]
        status_counts[st] = status_counts.get(st, 0) + 1

    story.append(Paragraph("1. Executive & Validation Summary", h2_style))
    summary_data = [
        ["Documents Uploaded", str(len(documents)), "Total Extracted Entities", str(len(entities))],
        ["Total Findings", str(len(discrepancies)), "Critical / High Findings", f"{sev_counts['Critical']} / {sev_counts['High']}"],
        ["Medium / Low / Info", f"{sev_counts['Medium']} / {sev_counts['Low']} / {sev_counts['Informational']}", "Reviewed / Resolved", str(status_counts.get("resolved", 0) + status_counts.get("accepted", 0))],
    ]
    t_sum = Table(summary_data, colWidths=[44 * mm, 44 * mm, 46 * mm, 44 * mm])
    t_sum.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), LIGHT_BG),
                ("BACKGROUND", (2, 0), (2, -1), LIGHT_BG),
                ("TEXTCOLOR", (0, 0), (-1, -1), NAVY),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_GRAY),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(t_sum)

    # 2. Uploaded Document Inventory
    story.append(Paragraph("2. Uploaded Document Inventory", h2_style))
    doc_rows = [["Filename", "Type", "Pages/Sheets", "OCR", "Status"]]
    for d in documents:
        doc_rows.append(
            [
                Paragraph(d["filename"], small_style),
                d["doc_type"],
                str(d["page_count"]),
                "Yes" if d["ocr_used"] else "No",
                d["status"].upper(),
            ]
        )
    t_docs = Table(doc_rows, colWidths=[70 * mm, 35 * mm, 26 * mm, 18 * mm, 29 * mm])
    t_docs.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_GRAY),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(t_docs)

    # 3. Extraction Summary
    story.append(Paragraph("3. Structured Engineering Extraction Summary", h2_style))
    ent_counts: Dict[str, int] = {}
    for e in entities:
        ent_counts[e["entity_type"]] = ent_counts.get(e["entity_type"], 0) + 1
    ent_rows = [["Entity Type", "Count"]] + [[k.replace("_", " ").title(), str(v)] for k, v in sorted(ent_counts.items())]
    if len(ent_rows) == 1:
        ent_rows.append(["None extracted", "0"])
    t_ent = Table(ent_rows, colWidths=[90 * mm, 40 * mm])
    t_ent.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_GRAY),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(t_ent)

    # 4. Detailed Discrepancies, Risk & Evidence
    story.append(Paragraph("4. Detailed Discrepancy Findings & Evidence", h2_style))
    if not discrepancies:
        story.append(Paragraph("No discrepancies detected.", body_style))
    for d in discrepancies:
        refs = parse_json_field(d["evidence_refs_json"], [])
        trace = parse_json_field(d["investigation_trace_json"], [])
        ref_str = "; ".join(
            f"{r.get('document')} (p.{r.get('page', '-')} {r.get('sheet', '')} {r.get('cell_ref', '')})".strip()
            for r in refs[:4]
        )
        story.append(
            Paragraph(
                f"<b>{d['finding_code']} — {d['title']}</b> "
                f"[{d['severity']} | Risk: {d['risk_score']} | Conf: {int(d['confidence']*100)}% | Status: {d['investigation_status'].upper()}]",
                body_style,
            )
        )
        story.append(Paragraph(f"<b>Component:</b> {d['affected_component']} &nbsp;|&nbsp; <b>Agent:</b> {d['detected_by_agent']}", small_style))
        story.append(Paragraph(f"<b>Description:</b> {d['description']}", small_style))
        story.append(Paragraph(f"<b>Comparison:</b> {d['original_value']} <b>vs</b> {d['compared_value']}", small_style))
        story.append(Paragraph(f"<b>Evidence References:</b> {ref_str or 'N/A'}", small_style))
        story.append(Paragraph(f"<b>Recommended Action:</b> {d['suggested_action']}", small_style))
        if trace:
            summary_step = next((s for s in trace if s.get("step") == 7), None)
            if summary_step:
                story.append(Paragraph(f"<b>Investigation Summary:</b> {summary_step.get('finding')}", small_style))
        story.append(Spacer(1, 3 * mm))

    # 5. Engineer Review Audit Trail
    story.append(Paragraph("5. Human-in-the-Loop Review Audit Trail", h2_style))
    if not reviews:
        story.append(Paragraph("No engineer review actions recorded yet.", body_style))
    else:
        rev_rows = [["Timestamp", "Action", "Reviewer", "Status Transition", "Comment"]]
        for r in reviews:
            rev_rows.append(
                [
                    r["created_at"][:19].replace("T", " "),
                    r["action"].upper(),
                    r["reviewer_name"],
                    f"{r['previous_status']} -> {r['new_status']}",
                    Paragraph(r["comment"] or "-", small_style),
                ]
            )
        t_rev = Table(rev_rows, colWidths=[34 * mm, 22 * mm, 34 * mm, 34 * mm, 54 * mm])
        t_rev.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), ACCENT_GREEN),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8),
                    ("GRID", (0, 0), (-1, -1), 0.5, BORDER_GRAY),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(t_rev)

    def _draw_footer(canvas, doc_obj):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(SLATE)
        canvas.drawString(16 * mm, 10 * mm, f"DPR-Guardian AI — {project['highway_code']} Audit Report v{version}.0")
        canvas.drawRightString(194 * mm, 10 * mm, f"Page {doc_obj.page}")
        canvas.restoreState()

    doc.build(story, onFirstPage=_draw_footer, onLaterPages=_draw_footer)
    return buffer.getvalue()
