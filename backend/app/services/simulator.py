from typing import Any, Dict, List
from app.database import db_session, parse_json_field
from app.models import WhatIfAdjustment


def run_what_if_simulation(
    project_id: int,
    adjustments: List[WhatIfAdjustment],
    contingency_pct: float = 5.0,
    escalation_pct: float = 0.0,
) -> Dict[str, Any]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT * FROM extracted_entities
            WHERE project_id = ? AND entity_type = 'boq_item'
            ORDER BY id ASC
            """,
            (project_id,),
        ).fetchall()

    adj_map = {a.boq_item_id: a for a in adjustments}
    baseline_subtotal = 0.0
    simulated_subtotal = 0.0
    line_comparisons: List[Dict[str, Any]] = []

    for r in rows:
        attrs = parse_json_field(r["attributes_json"], {})
        qty = float(attrs.get("quantity") or 0.0)
        rate = float(attrs.get("rate") or 0.0)
        amt = float(attrs.get("amount") or (qty * rate))

        baseline_subtotal += amt

        adj = adj_map.get(r["id"])
        sim_qty = float(adj.new_quantity) if (adj and adj.new_quantity is not None) else qty
        sim_rate = float(adj.new_rate) if (adj and adj.new_rate is not None) else rate
        sim_amt = sim_qty * sim_rate if (rate > 0 or (adj and adj.new_rate is not None)) else amt

        simulated_subtotal += sim_amt
        changed = abs(sim_amt - amt) > 0.01 or abs(sim_qty - qty) > 0.001

        line_comparisons.append(
            {
                "boq_item_id": r["id"],
                "identifier": r["identifier"],
                "name": r["name"],
                "unit": attrs.get("unit", ""),
                "source_doc": r["source_doc"],
                "cell_ref": r["cell_ref"],
                "baseline_qty": round(qty, 2),
                "baseline_rate": round(rate, 2),
                "baseline_amount": round(amt, 2),
                "simulated_qty": round(sim_qty, 2),
                "simulated_rate": round(sim_rate, 2),
                "simulated_amount": round(sim_amt, 2),
                "delta_amount": round(sim_amt - amt, 2),
                "changed": changed,
            }
        )

    baseline_total = baseline_subtotal
    sim_with_factors = simulated_subtotal * (1.0 + contingency_pct / 100.0) * (1.0 + escalation_pct / 100.0)
    delta_total = sim_with_factors - baseline_total
    delta_pct = (delta_total / baseline_total * 100.0) if baseline_total > 0 else 0.0

    return {
        "scenario_disclaimer": (
            "SCENARIO ESTIMATE ONLY: Calculated What-If values are speculative projections for engineering sensitivity "
            "analysis and are NOT verified or approved DPR quantities/costs."
        ),
        "baseline_boq_subtotal": round(baseline_total, 2),
        "simulated_boq_subtotal": round(simulated_subtotal, 2),
        "contingency_pct": contingency_pct,
        "escalation_pct": escalation_pct,
        "simulated_grand_total": round(sim_with_factors, 2),
        "net_cost_impact": round(delta_total, 2),
        "net_cost_impact_pct": round(delta_pct, 2),
        "modified_items_count": sum(1 for x in line_comparisons if x["changed"]),
        "items": line_comparisons,
    }
