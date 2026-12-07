import json
from collections import defaultdict
from typing import Any, Dict, List, Tuple
import numpy as np
from app.services.cost_ml_model import score_boq_item_ml


def compute_risk_score(
    category: str,
    confidence: float,
    source_count: int,
    magnitude_pct: float = 0.0,
) -> Tuple[float, str]:
    base_weights = {
        "structure_count_mismatch": 82.0,
        "missing_schedule_entry": 78.0,
        "chainage_mismatch": 76.0,
        "dimension_mismatch": 80.0,
        "boq_quantity_discrepancy": 74.0,
        "boq_arithmetic_error": 70.0,
        "duplicate_boq_item": 55.0,
        "cost_anomaly": 72.0,
        "quantity_outlier": 52.0,
        "uncertainty_verification": 35.0,
    }
    base = base_weights.get(category, 50.0)
    mag_bonus = min(12.0, magnitude_pct * 0.25) if magnitude_pct > 0 else 0.0
    src_bonus = min(6.0, max(0, source_count - 1) * 3.0)
    raw_score = (base + mag_bonus + src_bonus) * (0.65 + 0.35 * max(0.2, min(1.0, confidence)))
    score = round(min(99.0, max(10.0, raw_score)), 1)

    if score >= 85.0:
        sev = "Critical"
    elif score >= 65.0:
        sev = "High"
    elif score >= 40.0:
        sev = "Medium"
    elif score >= 20.0:
        sev = "Low"
    else:
        sev = "Informational"
    return score, sev


def _ref_obj(ent: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "document": ent["source_doc"],
        "page": ent.get("page_number", 0),
        "sheet": ent.get("sheet_name", ""),
        "cell_ref": ent.get("cell_ref", ""),
        "table": ent.get("table_name", ""),
        "snippet": ent.get("raw_text", "")[:180],
    }


def run_cross_document_validation(
    project: Dict[str, Any],
    documents: List[Dict[str, Any]],
    entities: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    findings: List[Dict[str, Any]] = []
    doc_type_by_id = {d["id"]: d["doc_type"] for d in documents}
    counter = 1

    def add_finding(
        title: str,
        description: str,
        category: str,
        affected_component: str,
        original_value: str,
        compared_value: str,
        refs: List[Dict[str, Any]],
        explanation: str,
        suggested_action: str,
        agent: str,
        confidence: float = 0.92,
        magnitude_pct: float = 0.0,
        override_severity: str = "",
    ):
        nonlocal counter
        src_docs = sorted({r["document"] for r in refs if r.get("document")})
        score, sev = compute_risk_score(category, confidence, len(src_docs), magnitude_pct)
        if override_severity:
            sev = override_severity
        findings.append(
            {
                "finding_code": f"FND-{counter:03d}",
                "title": title,
                "description": description,
                "category": category,
                "severity": sev,
                "risk_score": score,
                "confidence": round(confidence, 3),
                "affected_component": affected_component,
                "original_value": original_value,
                "compared_value": compared_value,
                "source_documents": src_docs,
                "evidence_refs": refs,
                "explanation": explanation,
                "suggested_action": suggested_action,
                "detected_by_agent": agent,
            }
        )
        counter += 1

    # Parse attributes safely
    parsed_entities: List[Dict[str, Any]] = []
    for e in entities:
        attrs = e.get("attributes", {})
        if isinstance(attrs, str):
            try:
                attrs = json.loads(attrs)
            except Exception:
                attrs = {}
        parsed_entities.append({**e, "attributes": attrs, "doc_type": doc_type_by_id.get(e["document_id"], "unknown")})

    # 1. Structure inventory comparison across document types (bridges, culverts, underpasses, overpasses)
    for stype in ("bridge", "culvert", "underpass", "overpass"):
        type_ents = [e for e in parsed_entities if e["entity_type"] == stype]
        if not type_ents:
            continue

        by_doc: Dict[str, Dict[str, Dict[str, Any]]] = defaultdict(dict)
        by_ident: Dict[str, List[Dict[str, Any]]] = defaultdict(list)

        for e in type_ents:
            ident = e["identifier"].upper()
            by_doc[e["source_doc"]][ident] = e
            by_ident[ident].append(e)

        if len(by_doc) >= 2:
            counts = {doc: len(items) for doc, items in by_doc.items()}
            unique_counts = set(counts.values())
            if len(unique_counts) > 1:
                all_idents = sorted(by_ident.keys())
                missing_details = []
                refs = []
                for doc, items in by_doc.items():
                    missing = [i for i in all_idents if i not in items]
                    if missing:
                        missing_details.append(f"{doc} missing: {', '.join(missing)}")
                    for it in list(items.values())[:3]:
                        refs.append(_ref_obj(it))

                count_summary = "; ".join(f"{d}: {c}" for d, c in counts.items())
                max_c, min_c = max(counts.values()), min(counts.values())
                mag = ((max_c - min_c) / max(1, max_c)) * 100.0
                add_finding(
                    title=f"{stype.title()} Count Inconsistency Across Documents",
                    description=(
                        f"Cross-document count mismatch detected for {stype}s: {count_summary}. "
                        f"{' | '.join(missing_details)}"
                    ),
                    category="structure_count_mismatch",
                    affected_component=f"ALL_{stype.upper()}S",
                    original_value=f"Max count: {max_c} ({', '.join(all_idents)})",
                    compared_value=f"Observed counts -> {count_summary}",
                    refs=refs,
                    explanation=(
                        f"Different project documents report conflicting {stype} inventories. "
                        "Rather than assuming which document is authoritative, this discrepancy requires "
                        "verification against the approved alignment plan and site survey."
                    ),
                    suggested_action=(
                        f"Verify missing {stype} IDs ({'; '.join(missing_details)}) with the Highway Design Lead "
                        "and reconcile the Technical Schedule, DPR text, and Drawing Inventory."
                    ),
                    agent="Geometry Validation Agent",
                    confidence=0.95,
                    magnitude_pct=mag,
                )

        # 2. Per-structure chainage & dimension consistency
        for ident, occs in by_ident.items():
            # Chainage check
            ch_map: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
            for o in occs:
                ch = o["attributes"].get("chainage")
                if ch:
                    ch_map[ch].append(o)
            if len(ch_map) > 1:
                ch_vals = list(ch_map.keys())
                refs = [_ref_obj(o) for o in occs]
                kms = [o["attributes"].get("chainage_km") for o in occs if o["attributes"].get("chainage_km") is not None]
                diff_km = abs(max(kms) - min(kms)) if len(kms) >= 2 else 0.0
                add_finding(
                    title=f"Chainage Mismatch for {ident} ({stype.title()})",
                    description=(
                        f"Structure {ident} is referenced at conflicting chainages: "
                        + " vs ".join(f"Km {c} ({', '.join(x['source_doc'] for x in lst)})" for c, lst in ch_map.items())
                    ),
                    category="chainage_mismatch",
                    affected_component=ident,
                    original_value=f"Km {ch_vals[0]}",
                    compared_value=f"Km {ch_vals[1]} (delta {diff_km:.3f} km)",
                    refs=refs,
                    explanation=(
                        f"Structure {ident} has an alignment chainage offset of {diff_km:.3f} km between documents. "
                        "Chainage errors can misplace structural foundations, land acquisition boundaries, and utility shifting."
                    ),
                    suggested_action=f"Cross-check {ident} coordinates on the L-Section / Plan & Profile CAD drawing and update the misaligned document.",
                    agent="Geometry Validation Agent",
                    confidence=0.94,
                    magnitude_pct=min(40.0, diff_km * 20.0),
                )

            # Span / Dimension check
            span_map: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
            width_map: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
            for o in occs:
                sp = (o["attributes"].get("span") or "").replace(" ", "").lower()
                if sp:
                    span_map[sp].append(o)
                wd = o["attributes"].get("width_m")
                if wd is not None:
                    width_map[str(wd)].append(o)

            if len(span_map) > 1:
                vals = list(span_map.keys())
                add_finding(
                    title=f"Span Configuration Mismatch for {ident}",
                    description=f"Conflicting span arrangements found for {ident}: {' vs '.join(vals)}.",
                    category="dimension_mismatch",
                    affected_component=ident,
                    original_value=vals[0],
                    compared_value=" vs ".join(vals[1:]),
                    refs=[_ref_obj(o) for o in occs],
                    explanation=(
                        f"Structural span configuration for {ident} differs between the DPR/Schedule and Engineering Drawing. "
                        "This directly impacts girder design, foundation loads, and BOQ concrete/steel quantities."
                    ),
                    suggested_action=f"Confirm approved GAD (General Arrangement Drawing) for {ident} with Structural Engineer.",
                    agent="Drawing Analysis Agent",
                    confidence=0.91,
                    magnitude_pct=25.0,
                )

            if len(width_map) > 1:
                vals = list(width_map.keys())
                add_finding(
                    title=f"Deck Width Mismatch for {ident}",
                    description=f"Conflicting deck/carriageway widths for {ident}: {'m vs '.join(vals)}m.",
                    category="dimension_mismatch",
                    affected_component=ident,
                    original_value=f"{vals[0]} m",
                    compared_value=f"{vals[1]} m",
                    refs=[_ref_obj(o) for o in occs],
                    explanation="Deck width mismatch affects traffic lane capacity and superstructure concrete quantities.",
                    suggested_action=f"Verify IRC carriageway width standard for {ident} in the approved GAD.",
                    agent="Drawing Analysis Agent",
                    confidence=0.9,
                    magnitude_pct=15.0,
                )

    # 3. BOQ Validation: Arithmetic, Duplicates, Outliers, Cross-Document Quantity Comparison
    boq_ents = [e for e in parsed_entities if e["entity_type"] == "boq_item"]
    seen_boq_codes: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    boq_amounts: List[Tuple[float, Dict[str, Any]]] = []

    for b in boq_ents:
        attrs = b["attributes"]
        code = (attrs.get("item_code") or b["identifier"]).strip().upper()
        if code:
            seen_boq_codes[code].append(b)

        qty = attrs.get("quantity")
        rate = attrs.get("rate")
        amt = attrs.get("amount")

        if qty is not None and rate is not None and amt is not None and amt > 0:
            expected_amt = qty * rate
            diff_pct = abs(expected_amt - amt) / max(1.0, expected_amt) * 100.0
            if diff_pct > 1.5:
                add_finding(
                    title=f"BOQ Arithmetic Discrepancy in {code}",
                    description=(
                        f"Item '{b['name']}' has Qty ({qty:,.2f}) × Rate ({rate:,.2f}) = {expected_amt:,.2f}, "
                        f"but stated Amount is {amt:,.2f} (variance {diff_pct:.1f}%)."
                    ),
                    category="boq_arithmetic_error",
                    affected_component=code,
                    original_value=f"Computed: {expected_amt:,.2f}",
                    compared_value=f"Stated: {amt:,.2f}",
                    refs=[_ref_obj(b)],
                    explanation="Quantity × Unit Rate does not match the extended Amount in the BOQ sheet.",
                    suggested_action=f"Audit cell {b['cell_ref']} in sheet '{b['sheet_name']}' of {b['source_doc']}.",
                    agent="Quantity Validation Agent",
                    confidence=0.98,
                    magnitude_pct=diff_pct,
                )

        if amt is not None and amt > 0:
            boq_amounts.append((amt, b))

        # Trained Scikit-learn Cost & Rate Intelligence check
        ml_res = score_boq_item_ml(qty, rate, amt, code)
        if ml_res.get("ml_available") and ml_res.get("ra_mismatch"):
            bench = ml_res["ra_benchmark"]
            add_finding(
                title=f"Rate Analysis (RA) Benchmark Variance: {code}",
                description=(
                    f"BOQ item '{b['name']}' uses rate {rate:,.2f}, whereas NHAI Rate Analysis (RA) benchmark "
                    f"for '{bench['description']}' is {bench['rate']:,.2f} ({ml_res['ra_diff_pct']}% variance)."
                ),
                category="cost_anomaly",
                affected_component=code,
                original_value=f"RA Benchmark: {bench['rate']:,.2f}",
                compared_value=f"BOQ Rate: {rate:,.2f}",
                refs=[_ref_obj(b)],
                explanation="Trained NHAI Rate Analysis benchmark check detected a >15% unit rate deviation.",
                suggested_action="Verify whether updated SoR/lead escalation justifies the unit rate variance.",
                agent="Cost Intelligence Agent",
                confidence=0.89,
                magnitude_pct=min(40.0, ml_res["ra_diff_pct"]),
            )
        elif ml_res.get("ml_available") and ml_res.get("is_anomaly"):
            add_finding(
                title=f"ML Cost Distribution Anomaly: {code}",
                description=(
                    f"Trained IsolationForest cost model flagged '{b['name']}' (Qty={qty:,.2f}, Rate={rate:,.2f}, "
                    f"Amt={amt:,.2f}) as a statistical outlier (score {ml_res['ml_score']})."
                ),
                category="cost_anomaly",
                affected_component=code,
                original_value="Within trained NHAI BOQ distribution",
                compared_value=f"Outlier Amt: {amt:,.2f}",
                refs=[_ref_obj(b)],
                explanation="Scikit-learn IsolationForest trained on NHAI Cost Estimate abstracts flagged this item's cost profile.",
                suggested_action="Review quantity takeoff and unit rate for this high-impact BOQ item.",
                agent="Cost Intelligence Agent",
                confidence=0.84,
                magnitude_pct=15.0,
            )

    # Duplicate BOQ items
    for code, items in seen_boq_codes.items():
        if len(items) > 1:
            # Check if from same sheet or multiple sheets
            add_finding(
                title=f"Duplicate BOQ Item Code Detected: {code}",
                description=f"BOQ item code {code} ('{items[0]['name']}') appears {len(items)} times across BOQ entries.",
                category="duplicate_boq_item",
                affected_component=code,
                original_value=f"1 expected entry for {code}",
                compared_value=f"{len(items)} entries found",
                refs=[_ref_obj(i) for i in items],
                explanation="Duplicate BOQ item codes can cause double-counting in total project cost estimates.",
                suggested_action=f"Consolidate or renumber duplicate entries for {code} in the BOQ workbook.",
                agent="Quantity Validation Agent",
                confidence=0.93,
            )

    # Cross-document BOQ vs DPR/PDF BOQ comparison (same item_code across different docs)
    for code, items in seen_boq_codes.items():
        docs_for_code = {i["source_doc"]: i for i in items}
        if len(docs_for_code) >= 2:
            qtys = [
                (i["source_doc"], i["attributes"].get("quantity"))
                for i in docs_for_code.values()
                if i["attributes"].get("quantity") is not None
            ]
            if len(qtys) >= 2:
                vals = [q[1] for q in qtys]
                if max(vals) > 0 and (max(vals) - min(vals)) / max(vals) > 0.02:
                    pct = (max(vals) - min(vals)) / max(vals) * 100.0
                    add_finding(
                        title=f"Cross-Document BOQ Quantity Mismatch for {code}",
                        description=(
                            f"Quantity for BOQ item {code} ('{items[0]['name']}') differs across documents: "
                            + " vs ".join(f"{d}: {q:,.2f}" for d, q in qtys)
                        ),
                        category="boq_quantity_discrepancy",
                        affected_component=code,
                        original_value=f"{qtys[0][1]:,.2f} ({qtys[0][0]})",
                        compared_value=f"{qtys[1][1]:,.2f} ({qtys[1][0]})",
                        refs=[_ref_obj(i) for i in docs_for_code.values()],
                        explanation=(
                            f"A {pct:.1f}% quantity variance exists for {code} between the DPR summary table and the Excel BOQ. "
                            "This directly alters the estimated civil works cost."
                        ),
                        suggested_action=f"Reconcile quantity takeoff sheets for {code} and confirm which value reflects the final GFC/DPR revision.",
                        agent="Quantity Validation Agent",
                        confidence=0.96,
                        magnitude_pct=pct,
                    )

    # Statistical Outlier Detection on BOQ Amounts (using IQR)
    if len(boq_amounts) >= 5:
        vals = np.array([a[0] for a in boq_amounts])
        q1, q3 = np.percentile(vals, [25, 75])
        iqr = q3 - q1
        upper_fence = q3 + 3.0 * iqr
        for amt, item in boq_amounts:
            if iqr > 0 and amt > upper_fence:
                add_finding(
                    title=f"High-Value Cost Outlier in BOQ Item {item['identifier']}",
                    description=(
                        f"BOQ item '{item['name']}' has an amount of {amt:,.2f}, significantly exceeding "
                        f"the statistical upper fence ({upper_fence:,.2f}) for this project's BOQ distribution."
                    ),
                    category="cost_anomaly",
                    affected_component=item["identifier"],
                    original_value=f"IQR Upper Fence: {upper_fence:,.2f}",
                    compared_value=f"Item Amount: {amt:,.2f}",
                    refs=[_ref_obj(item)],
                    explanation="Statistical IQR analysis flagged this item as an extreme cost driver requiring rate & quantity verification.",
                    suggested_action="Verify unit rate against current NHAI / State PWD Schedule of Rates (SoR).",
                    agent="Cost Intelligence Agent",
                    confidence=0.82,
                    magnitude_pct=15.0,
                )

    # 4. Cost Estimate vs Sum of BOQ check
    cost_ents = [e for e in parsed_entities if e["entity_type"] == "cost_component"]
    if boq_amounts and cost_ents:
        boq_sum = sum(a[0] for a in boq_amounts)
        for ce in cost_ents:
            if "total" in ce["name"].lower() or "civil" in ce["name"].lower():
                stated_total = ce["attributes"].get("amount")
                if stated_total and stated_total > 0:
                    diff_pct = abs(boq_sum - stated_total) / max(1.0, stated_total) * 100.0
                    if diff_pct > 5.0:
                        add_finding(
                            title=f"Cost Summary vs BOQ Total Variance ({ce['name']})",
                            description=(
                                f"Sum of extracted BOQ line items ({boq_sum:,.2f}) differs from '{ce['name']}' "
                                f"({stated_total:,.2f}) by {diff_pct:.1f}%."
                            ),
                            category="cost_anomaly",
                            affected_component=ce["identifier"] or "COST-SUMMARY",
                            original_value=f"BOQ Sum: {boq_sum:,.2f}",
                            compared_value=f"Stated Summary: {stated_total:,.2f}",
                            refs=[_ref_obj(ce)],
                            explanation="Aggregate BOQ cost does not reconcile with the stated Cost Estimate summary head.",
                            suggested_action="Check whether taxes, contingencies, or omitted BOQ sheets account for the variance.",
                            agent="Cost Intelligence Agent",
                            confidence=0.88,
                            magnitude_pct=diff_pct,
                        )

    # 5. Highway Total Length consistency
    len_ents = [e for e in parsed_entities if e["entity_type"] == "highway" and e["attributes"].get("total_length_km")]
    if len_ents:
        lengths = {e["attributes"]["total_length_km"]: e for e in len_ents}
        if len(lengths) > 1:
            vals = list(lengths.keys())
            add_finding(
                title="Highway Total Project Length Inconsistency",
                description=f"Documents report different total highway lengths: {' km vs '.join(str(v) for v in vals)} km.",
                category="chainage_mismatch",
                affected_component=project["highway_code"],
                original_value=f"{vals[0]} km",
                compared_value=f"{vals[1]} km",
                refs=[_ref_obj(e) for e in lengths.values()],
                explanation="Total project length inconsistency affects per-km cost benchmarks and pavement BOQ quantities.",
                suggested_action="Verify start and end chainages in the Executive Summary and Alignment Plan.",
                agent="Geometry Validation Agent",
                confidence=0.92,
            )

    # 6. Explicit Uncertainty / OCR Verification Flags
    uncertain_ents = [e for e in parsed_entities if e.get("uncertainty_flag")]
    if uncertain_ents:
        by_doc_unc = defaultdict(list)
        for ue in uncertain_ents:
            by_doc_unc[ue["source_doc"]].append(ue)
        for doc_name, ulist in by_doc_unc.items():
            add_finding(
                title=f"Manual Engineering Verification Required: {doc_name}",
                description=(
                    f"{len(ulist)} extracted item(s) in {doc_name} had low OCR confidence or incomplete "
                    "chainage/dimension metadata and were flagged rather than guessed."
                ),
                category="uncertainty_verification",
                affected_component=doc_name,
                original_value="Uncertain / Low-confidence extraction",
                compared_value=f"{len(ulist)} flagged item(s)",
                refs=[_ref_obj(u) for u in ulist[:5]],
                explanation=(
                    "DPR-Guardian AI never fabricates missing dimensions or unclear scanned text. "
                    "These items require human engineering inspection."
                ),
                suggested_action=f"Open {doc_name} and verify the highlighted pages/annotations manually.",
                agent="Drawing Analysis Agent",
                confidence=0.7,
                override_severity="Informational",
            )

    return findings
