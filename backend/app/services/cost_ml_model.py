import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import joblib
import numpy as np
import openpyxl
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

MODEL_DIR = Path(__file__).resolve().parent.parent.parent / "models"
MODEL_PATH = MODEL_DIR / "nhai_cost_model.joblib"
META_PATH = MODEL_DIR / "nhai_cost_model_meta.json"

DEFAULT_EXCEL = (
    Path(__file__).resolve().parent.parent.parent.parent
    / "data from their website"
    / "PATSC Documents"
    / "Cost Estimate - Road works (R4) (15.09.2026).xlsx"
)


def _to_float(val: Any) -> Optional[float]:
    if isinstance(val, (int, float)):
        return float(val)
    if isinstance(val, str):
        s = val.strip().replace(",", "")
        try:
            return float(s)
        except ValueError:
            return None
    return None


def extract_training_records_from_workbook(excel_path: Path) -> Tuple[List[Dict[str, Any]], Dict[str, Dict[str, Any]]]:
    wb = openpyxl.load_workbook(str(excel_path), data_only=True, read_only=True)
    boq_records: List[Dict[str, Any]] = []
    ra_benchmarks: Dict[str, Dict[str, Any]] = {}

    for sname in wb.sheetnames:
        ws = wb[sname]
        low_name = sname.lower()

        # 1. Rate Analysis (RA) sheets
        if low_name == "ra" or "rate" in low_name:
            for row in ws.iter_rows(values_only=True):
                vals = [v for v in row[:8]]
                if len(vals) >= 4:
                    code = str(vals[0]).strip() if vals[0] is not None else ""
                    desc = str(vals[1]).strip() if vals[1] is not None else ""
                    rate = _to_float(vals[2])
                    unit = str(vals[3]).strip() if vals[3] is not None else ""
                    if code and desc and rate is not None and rate > 0 and code.lower() != "item no":
                        ra_benchmarks[code.upper()] = {
                            "code": code,
                            "description": desc,
                            "rate": rate,
                            "unit": unit,
                            "sheet": sname,
                        }

        # 2. Abstract of Cost (Abs-*) sheets
        if low_name.startswith("abs") or "abstract" in low_name:
            col_map: Dict[str, int] = {}
            for row in ws.iter_rows(values_only=True):
                cells = list(row[:12])
                str_cells = [str(c).strip().lower() if c is not None else "" for c in cells]

                if not col_map and any("quantity" in c or "qty" in c for c in str_cells) and any("rate" in c for c in str_cells):
                    for idx, h in enumerate(str_cells):
                        if ("quantity" in h or "qty" in h) and "qty" not in col_map:
                            col_map["qty"] = idx
                        elif "rate" in h and "rate" not in col_map:
                            col_map["rate"] = idx
                        elif "amount" in h and "amt" not in col_map:
                            col_map["amt"] = idx
                        elif ("description" in h or "item" in h) and "desc" not in col_map:
                            col_map["desc"] = idx
                        elif ("reference" in h or "ref" in h or "sor" in h) and "ref" not in col_map:
                            col_map["ref"] = idx
                        elif "unit" in h and "unit" not in col_map:
                            col_map["unit"] = idx
                    continue

                if col_map:
                    qty = _to_float(cells[col_map["qty"]]) if "qty" in col_map and col_map["qty"] < len(cells) else None
                    rate = _to_float(cells[col_map["rate"]]) if "rate" in col_map and col_map["rate"] < len(cells) else None
                    amt = _to_float(cells[col_map["amt"]]) if "amt" in col_map and col_map["amt"] < len(cells) else None
                    desc = str(cells[col_map["desc"]]).strip() if "desc" in col_map and col_map["desc"] < len(cells) and cells[col_map["desc"]] else ""
                    ref = str(cells[col_map["ref"]]).strip() if "ref" in col_map and col_map["ref"] < len(cells) and cells[col_map["ref"]] else ""
                    unit = str(cells[col_map["unit"]]).strip() if "unit" in col_map and col_map["unit"] < len(cells) and cells[col_map["unit"]] else ""

                    if desc and qty is not None and rate is not None and amt is not None and qty > 0 and rate > 0 and amt > 0:
                        if "total" in desc.lower():
                            continue
                        boq_records.append(
                            {
                                "sheet": sname,
                                "reference": ref,
                                "description": desc[:140],
                                "unit": unit,
                                "quantity": qty,
                                "rate": rate,
                                "amount": amt,
                            }
                        )

    wb.close()
    return boq_records, ra_benchmarks


def train_cost_intelligence_model(excel_path: Optional[Path] = None) -> Dict[str, Any]:
    target = excel_path or DEFAULT_EXCEL
    if not target.exists():
        raise FileNotFoundError(f"Training Excel not found: {target}")

    records, ra_benchmarks = extract_training_records_from_workbook(target)
    if len(records) < 5:
        raise ValueError(f"Insufficient BOQ Abstract records found in {target.name} ({len(records)} rows).")

    X = np.array(
        [[np.log1p(r["quantity"]), np.log1p(r["rate"]), np.log1p(r["amount"])] for r in records],
        dtype=np.float64,
    )
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    iso = IsolationForest(n_estimators=150, contamination=0.06, random_state=42)
    preds = iso.fit_predict(X_scaled)
    outlier_count = int(np.sum(preds == -1))

    # Unit rate statistics by unit
    unit_rates: Dict[str, List[float]] = {}
    for r in records:
        u = (r["unit"] or "unit").strip().lower()
        unit_rates.setdefault(u, []).append(r["rate"])

    unit_stats = {
        u: {
            "count": len(vals),
            "median_rate": round(float(np.median(vals)), 2),
            "p95_rate": round(float(np.percentile(vals, 95)), 2),
        }
        for u, vals in unit_rates.items()
    }

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump({"scaler": scaler, "iso": iso, "ra_benchmarks": ra_benchmarks, "unit_stats": unit_stats}, MODEL_PATH)

    meta = {
        "trained": True,
        "source_workbook": target.name,
        "training_samples": len(records),
        "ra_benchmark_items": len(ra_benchmarks),
        "sheets_covered": sorted({r["sheet"] for r in records}),
        "training_outliers_detected": outlier_count,
        "unit_stats": unit_stats,
    }
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


_loaded_bundle = None


def get_cost_model_bundle():
    global _loaded_bundle
    if _loaded_bundle is None and MODEL_PATH.exists():
        _loaded_bundle = joblib.load(MODEL_PATH)
    return _loaded_bundle


def get_cost_model_status() -> Dict[str, Any]:
    if META_PATH.exists():
        return json.loads(META_PATH.read_text(encoding="utf-8"))
    return {"trained": False, "training_samples": 0, "ra_benchmark_items": 0}


def score_boq_item_ml(
    quantity: Optional[float],
    rate: Optional[float],
    amount: Optional[float],
    reference: str = "",
) -> Dict[str, Any]:
    bundle = get_cost_model_bundle()
    if not bundle or quantity is None or rate is None or amount is None or quantity <= 0 or rate <= 0 or amount <= 0:
        return {"ml_available": False, "is_anomaly": False, "ra_mismatch": False}

    scaler = bundle["scaler"]
    iso = bundle["iso"]
    ra = bundle["ra_benchmarks"]

    X = np.array([[np.log1p(quantity), np.log1p(rate), np.log1p(amount)]], dtype=np.float64)
    X_scaled = scaler.transform(X)
    pred = int(iso.predict(X_scaled)[0])
    score = float(iso.decision_function(X_scaled)[0])

    ra_entry = ra.get(reference.strip().upper()) if reference else None
    ra_mismatch = False
    ra_diff_pct = 0.0
    if ra_entry and ra_entry["rate"] > 0:
        ra_diff_pct = abs(rate - ra_entry["rate"]) / ra_entry["rate"] * 100.0
        ra_mismatch = ra_diff_pct > 15.0

    return {
        "ml_available": True,
        "is_anomaly": pred == -1,
        "ml_score": round(score, 4),
        "ra_benchmark": ra_entry,
        "ra_mismatch": ra_mismatch,
        "ra_diff_pct": round(ra_diff_pct, 2),
    }
