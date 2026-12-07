import re
from typing import Any, Dict, List, Optional, Tuple


CHAINAGE_RE = re.compile(r"(?:km|ch\.?|chainage)?\s*(\d{1,3}\+\d{3}(?:\.\d+)?)", re.IGNORECASE)
LENGTH_RE = re.compile(r"(?:total\s+(?:project\s+)?length|length\s+of\s+highway)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:km|kms|kilometers)", re.IGNORECASE)
LAT_LON_RE = re.compile(r"(?:lat(?:itude)?\s*[:=]?\s*(\d{1,2}\.\d{3,7}))[,;\s]+(?:lon(?:gitude)?\s*[:=]?\s*(\d{1,2}\.\d{3,7}))", re.IGNORECASE)
SPAN_RE = re.compile(r"(\d+\s*[x×]\s*\d+(?:\.\d+)?\s*m)", re.IGNORECASE)
WIDTH_RE = re.compile(r"(?:width|deck\s*width|carriageway)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*m", re.IGNORECASE)
STRUCTURE_ID_RE = re.compile(r"\b((?:MJB|MNB|BR|CUL|BC|PC|SC|VUP|LVUP|PUP|ROB|OVP|FLY)[-_/]?\d{1,3})\b", re.IGNORECASE)
SPEC_RE = re.compile(r"\b(IRC[:\-\s]*\d+(?:-\d+)?|MoRTH\s*(?:Section|Clause)?\s*\d+(?:\.\d+)?|M\s*(?:20|25|30|35|40|45|50)\s*(?:grade\s*)?concrete|VG[-\s]?(?:30|40))\b", re.IGNORECASE)


def chainage_to_km(ch_str: str) -> Optional[float]:
    m = re.search(r"(\d{1,3})\+(\d{3}(?:\.\d+)?)", ch_str)
    if not m:
        return None
    km = int(m.group(1))
    meters = float(m.group(2))
    return round(km + meters / 1000.0, 4)


def _classify_structure(text: str, ident: str = "") -> str:
    low = f"{ident} {text}".lower()
    if any(k in low for k in ["underpass", "vup", "lvup", "pup"]):
        return "underpass"
    if any(k in low for k in ["overpass", "rob", "flyover", "ovp"]):
        return "overpass"
    if any(k in low for k in ["culvert", "cul-", "bc-", "pc-", "sc-"]):
        return "culvert"
    return "bridge"


def _extract_coords(text: str) -> Optional[Tuple[float, float]]:
    m = LAT_LON_RE.search(text)
    if m:
        return float(m.group(1)), float(m.group(2))
    return None


def extract_from_processed_document(
    doc_record: Dict[str, Any], parsed: Dict[str, Any]
) -> List[Dict[str, Any]]:
    entities: List[Dict[str, Any]] = []
    doc_id = doc_record["id"]
    filename = doc_record["filename"]
    doc_type = doc_record["doc_type"]
    fmt = parsed.get("format")

    if fmt in ("pdf", "image"):
        for page in parsed.get("pages", []):
            pnum = page["page_number"]
            text = page.get("text", "")
            unc = bool(page.get("uncertainty_flag", False))
            conf = float(page.get("ocr_confidence", 0.94))

            # 1. Length / Highway info
            for lm in LENGTH_RE.finditer(text):
                entities.append(
                    {
                        "document_id": doc_id,
                        "entity_type": "highway",
                        "name": f"Highway Length ({lm.group(1)} km)",
                        "identifier": "HWY-LEN",
                        "attributes": {"total_length_km": float(lm.group(1))},
                        "source_doc": filename,
                        "page_number": pnum,
                        "table_name": "",
                        "sheet_name": "",
                        "cell_ref": "",
                        "raw_text": lm.group(0),
                        "confidence": conf,
                        "uncertainty_flag": unc,
                    }
                )

            # 2. Specifications
            seen_specs = set()
            for sm in SPEC_RE.finditer(text):
                spec_val = re.sub(r"\s+", " ", sm.group(1)).strip()
                if spec_val.upper() in seen_specs:
                    continue
                seen_specs.add(spec_val.upper())
                entities.append(
                    {
                        "document_id": doc_id,
                        "entity_type": "specification",
                        "name": spec_val,
                        "identifier": spec_val.upper().replace(" ", "-"),
                        "attributes": {"standard": spec_val},
                        "source_doc": filename,
                        "page_number": pnum,
                        "table_name": "",
                        "sheet_name": "",
                        "cell_ref": "",
                        "raw_text": spec_val,
                        "confidence": conf,
                        "uncertainty_flag": unc,
                    }
                )

            # 3. Line-by-line structures, drawings, road sections, chainages
            for line in text.splitlines():
                line_s = line.strip()
                if len(line_s) < 6:
                    continue

                id_match = STRUCTURE_ID_RE.search(line_s)
                ch_match = CHAINAGE_RE.search(line_s)
                coords = _extract_coords(line_s)

                if id_match or any(
                    k in line_s.lower()
                    for k in ["major bridge", "minor bridge", "box culvert", "pipe culvert", "underpass", "overpass", "flyover", "rob"]
                ):
                    ident = id_match.group(1).upper() if id_match else ""
                    etype = _classify_structure(line_s, ident)
                    ch_str = ch_match.group(1) if ch_match else ""
                    ch_km = chainage_to_km(ch_str) if ch_str else None
                    span_m = SPAN_RE.search(line_s)
                    width_m = WIDTH_RE.search(line_s)

                    attrs: Dict[str, Any] = {
                        "chainage": ch_str,
                        "chainage_km": ch_km,
                        "span": span_m.group(1) if span_m else "",
                        "width_m": float(width_m.group(1)) if width_m else None,
                    }
                    if coords:
                        attrs["lat"] = coords[0]
                        attrs["lon"] = coords[1]

                    # If this is a drawing PDF, also emit/tag as drawing or structure
                    if doc_type in ("drawing_pdf", "drawing_cad"):
                        attrs["from_drawing"] = True

                    entities.append(
                        {
                            "document_id": doc_id,
                            "entity_type": etype,
                            "name": f"{ident or etype.title()} @ {ch_str or 'Unspecified'}",
                            "identifier": ident or f"{etype[:3].upper()}-P{pnum}",
                            "attributes": attrs,
                            "source_doc": filename,
                            "page_number": pnum,
                            "table_name": "",
                            "sheet_name": "",
                            "cell_ref": "",
                            "raw_text": line_s[:300],
                            "confidence": conf * (0.85 if doc_type == "drawing_pdf" else 1.0),
                            "uncertainty_flag": unc or (ch_km is None),
                        }
                    )

                elif "section" in line_s.lower() and ch_match:
                    all_ch = CHAINAGE_RE.findall(line_s)
                    if len(all_ch) >= 2:
                        start_km = chainage_to_km(all_ch[0])
                        end_km = chainage_to_km(all_ch[1])
                        entities.append(
                            {
                                "document_id": doc_id,
                                "entity_type": "road_section",
                                "name": line_s[:80],
                                "identifier": f"SEC-{all_ch[0]}-{all_ch[1]}",
                                "attributes": {
                                    "start_chainage": all_ch[0],
                                    "end_chainage": all_ch[1],
                                    "start_km": start_km,
                                    "end_km": end_km,
                                    "length_km": round(end_km - start_km, 3) if (start_km is not None and end_km is not None) else None,
                                },
                                "source_doc": filename,
                                "page_number": pnum,
                                "table_name": "",
                                "sheet_name": "",
                                "cell_ref": "",
                                "raw_text": line_s[:300],
                                "confidence": conf,
                                "uncertainty_flag": unc,
                            }
                        )

            # 4. Tables in PDF
            for t_idx, table in enumerate(page.get("tables", []), start=1):
                if not table or len(table) < 2:
                    continue
                header_row = [h.lower() for h in table[0]]
                for r_idx, row in enumerate(table[1:], start=2):
                    row_joined = " | ".join(row)
                    if not row_joined.strip(" |"):
                        continue
                    id_match = STRUCTURE_ID_RE.search(row_joined)
                    ch_match = CHAINAGE_RE.search(row_joined)

                    # Detect BOQ-like table in PDF
                    if any("qty" in h or "quantity" in h or "amount" in h for h in header_row):
                        nums = [c for c in row if re.match(r"^\d[\d,]*(?:\.\d+)?$", c.strip())]
                        qty = float(nums[-3].replace(",", "")) if len(nums) >= 3 else (float(nums[0].replace(",", "")) if nums else None)
                        rate = float(nums[-2].replace(",", "")) if len(nums) >= 3 else None
                        amt = float(nums[-1].replace(",", "")) if len(nums) >= 2 else None
                        entities.append(
                            {
                                "document_id": doc_id,
                                "entity_type": "boq_item",
                                "name": row[1] if len(row) > 1 and row[1] else row[0],
                                "identifier": row[0][:30] if row[0] else f"PDF-BOQ-{pnum}-{r_idx}",
                                "attributes": {
                                    "quantity": qty,
                                    "rate": rate,
                                    "amount": amt,
                                    "structure_ref": id_match.group(1).upper() if id_match else "",
                                    "chainage": ch_match.group(1) if ch_match else "",
                                },
                                "source_doc": filename,
                                "page_number": pnum,
                                "table_name": f"Table-{t_idx}",
                                "sheet_name": "",
                                "cell_ref": f"Row {r_idx}",
                                "raw_text": row_joined[:300],
                                "confidence": 0.9,
                                "uncertainty_flag": False,
                            }
                        )

            # 5. Drawing document metadata
            if doc_type in ("drawing_pdf", "drawing_cad"):
                drw_match = re.search(r"(?:DWG|DRG|DRAWING)\s*(?:NO\.?|#|:)?\s*([A-Z0-9\-/]+)", text, re.IGNORECASE)
                entities.append(
                    {
                        "document_id": doc_id,
                        "entity_type": "drawing",
                        "name": f"Drawing {drw_match.group(1) if drw_match else filename} (p.{pnum})",
                        "identifier": drw_match.group(1) if drw_match else f"DWG-P{pnum}",
                        "attributes": {
                            "page": pnum,
                            "ocr_used": page.get("ocr_used", False),
                        },
                        "source_doc": filename,
                        "page_number": pnum,
                        "table_name": "",
                        "sheet_name": "",
                        "cell_ref": "",
                        "raw_text": text[:250],
                        "confidence": conf,
                        "uncertainty_flag": unc,
                    }
                )

    elif fmt == "excel":
        for sheet in parsed.get("sheets", []):
            sname = sheet["sheet_name"]
            headers = [h.lower() for h in sheet.get("headers", [])]
            for row in sheet.get("rows", []):
                vals = row["values"]
                joined = " | ".join(v for v in vals if v)
                if not joined or joined.lower() == " | ".join(h for h in sheet.get("headers", []) if h).lower():
                    continue

                cell_ref = row["cell_ref"]
                id_match = STRUCTURE_ID_RE.search(joined)
                ch_match = CHAINAGE_RE.search(joined)
                coords = _extract_coords(joined)

                # Determine if this sheet is BOQ, Cost Estimate, or Schedule
                is_boq = any(k in sname.lower() or k in " ".join(headers) for k in ["boq", "bill", "quantity", "qty", "rate", "amount"])
                is_sched = any(k in sname.lower() or k in " ".join(headers) for k in ["schedule", "bridge", "culvert", "structure", "inventory"])

                if is_sched and (id_match or ch_match):
                    ident = id_match.group(1).upper() if id_match else f"SCH-{row['row_number']}"
                    etype = _classify_structure(joined, ident)
                    ch_str = ch_match.group(1) if ch_match else ""
                    span_m = SPAN_RE.search(joined)
                    width_m = WIDTH_RE.search(joined)
                    attrs: Dict[str, Any] = {
                        "chainage": ch_str,
                        "chainage_km": chainage_to_km(ch_str) if ch_str else None,
                        "span": span_m.group(1) if span_m else "",
                        "width_m": float(width_m.group(1)) if width_m else None,
                    }
                    if coords:
                        attrs["lat"] = coords[0]
                        attrs["lon"] = coords[1]

                    entities.append(
                        {
                            "document_id": doc_id,
                            "entity_type": etype,
                            "name": f"{ident} @ {ch_str or 'Unspecified'}",
                            "identifier": ident,
                            "attributes": attrs,
                            "source_doc": filename,
                            "page_number": 0,
                            "table_name": sname,
                            "sheet_name": sname,
                            "cell_ref": cell_ref,
                            "raw_text": joined[:300],
                            "confidence": 0.97,
                            "uncertainty_flag": False,
                        }
                    )
                elif is_boq or doc_type in ("boq_excel", "cost_estimate"):
                    # Header-aware column mapping for NHAI Abs-*, Mes-*, RECAP, and standard BOQ sheets
                    low_sname = sname.lower()
                    is_mes_sheet = low_sname.startswith("mes") or "measurement" in low_sname
                    col_map = {}
                    for h_idx, h_text in enumerate(headers):
                        hl = h_text.lower()
                        if ("quantity" in hl or "qty" in hl) and "qty" not in col_map:
                            col_map["qty"] = h_idx
                        elif "rate" in hl and "rate" not in col_map and not is_mes_sheet:
                            col_map["rate"] = h_idx
                        elif "amount" in hl and "amt" not in col_map and not is_mes_sheet:
                            col_map["amt"] = h_idx
                        elif ("description" in hl or "item" in hl) and "desc" not in col_map:
                            col_map["desc"] = h_idx
                        elif ("reference" in hl or "ref" in hl or "code" in hl or "sr" in hl) and "ref" not in col_map:
                            col_map["ref"] = h_idx
                        elif "unit" in hl and "unit" not in col_map:
                            col_map["unit"] = h_idx

                    def _parse_num(idx_key):
                        if idx_key not in col_map or col_map[idx_key] >= len(vals):
                            return None
                        raw_v = vals[col_map[idx_key]].replace(",", "").strip()
                        try:
                            return float(raw_v)
                        except ValueError:
                            return None

                    if col_map and ("qty" in col_map or "amt" in col_map):
                        qty = _parse_num("qty")
                        rate = _parse_num("rate")
                        amt = _parse_num("amt")
                        desc = vals[col_map["desc"]] if "desc" in col_map and col_map["desc"] < len(vals) else ""
                        item_code = (
                            vals[col_map["ref"]][:40]
                            if "ref" in col_map and col_map["ref"] < len(vals) and vals[col_map["ref"]]
                            else f"{sname[:8].upper()}-R{row['row_number']}"
                        )
                        unit = vals[col_map["unit"]] if "unit" in col_map and col_map["unit"] < len(vals) else ""
                        if not desc:
                            continue
                    else:
                        cells = row.get("cells", {})
                        numeric_vals = []
                        text_vals = []
                        for k, v in cells.items():
                            if isinstance(v, (int, float)):
                                numeric_vals.append((k, float(v)))
                            elif isinstance(v, str) and v.strip():
                                text_vals.append(v.strip())
                        if not text_vals:
                            continue
                        item_code = text_vals[0][:40]
                        desc = text_vals[1] if len(text_vals) > 1 else text_vals[0]
                        unit = text_vals[2] if len(text_vals) > 2 else ""
                        qty = numeric_vals[-3][1] if (not is_mes_sheet and len(numeric_vals) >= 3) else (numeric_vals[0][1] if numeric_vals else None)
                        rate = numeric_vals[-2][1] if (not is_mes_sheet and len(numeric_vals) >= 3) else None
                        amt = numeric_vals[-1][1] if (not is_mes_sheet and len(numeric_vals) >= 2) else None

                    if "total" in desc.lower() or "recap" in low_sname or "summary" in low_sname:
                        if amt is not None or qty is not None:
                            entities.append(
                                {
                                    "document_id": doc_id,
                                    "entity_type": "cost_component",
                                    "name": desc[:100],
                                    "identifier": item_code,
                                    "attributes": {
                                        "amount": amt if amt is not None else qty,
                                        "unit": unit,
                                    },
                                    "source_doc": filename,
                                    "page_number": 0,
                                    "table_name": sname,
                                    "sheet_name": sname,
                                    "cell_ref": cell_ref,
                                    "raw_text": joined[:300],
                                    "confidence": 0.98,
                                    "uncertainty_flag": False,
                                }
                            )
                    elif qty is not None:
                        entities.append(
                            {
                                "document_id": doc_id,
                                "entity_type": "boq_item",
                                "name": desc[:120],
                                "identifier": item_code,
                                "attributes": {
                                    "item_code": item_code,
                                    "description": desc,
                                    "unit": unit,
                                    "quantity": qty,
                                    "rate": rate,
                                    "amount": amt,
                                    "structure_ref": id_match.group(1).upper() if id_match else "",
                                    "chainage": ch_match.group(1) if ch_match else "",
                                },
                                "source_doc": filename,
                                "page_number": 0,
                                "table_name": sname,
                                "sheet_name": sname,
                                "cell_ref": cell_ref,
                                "raw_text": joined[:300],
                                "confidence": 0.98,
                                "uncertainty_flag": False,
                            }
                        )

    elif fmt == "dxf":
        anns = parsed.get("annotations", [])
        for idx, ann in enumerate(anns, start=1):
            txt = ann.get("text", "").strip()
            if not txt:
                continue
            id_match = STRUCTURE_ID_RE.search(txt)
            ch_match = CHAINAGE_RE.search(txt)
            span_m = SPAN_RE.search(txt)
            width_m = WIDTH_RE.search(txt)
            if id_match or ch_match:
                ident = id_match.group(1).upper() if id_match else f"CAD-{idx}"
                etype = _classify_structure(txt, ident)
                ch_str = ch_match.group(1) if ch_match else ""
                entities.append(
                    {
                        "document_id": doc_id,
                        "entity_type": etype,
                        "name": f"{ident} @ {ch_str or 'CAD'}",
                        "identifier": ident,
                        "attributes": {
                            "chainage": ch_str,
                            "chainage_km": chainage_to_km(ch_str) if ch_str else None,
                            "span": span_m.group(1) if span_m else "",
                            "width_m": float(width_m.group(1)) if width_m else None,
                            "layer": ann.get("layer", ""),
                            "cad_pos": ann.get("position", [0, 0]),
                            "from_drawing": True,
                        },
                        "source_doc": filename,
                        "page_number": 1,
                        "table_name": ann.get("layer", ""),
                        "sheet_name": "",
                        "cell_ref": f"XY({ann.get('position', [0,0])[0]},{ann.get('position', [0,0])[1]})",
                        "raw_text": txt[:300],
                        "confidence": 0.93,
                        "uncertainty_flag": False,
                    }
                )
        entities.append(
            {
                "document_id": doc_id,
                "entity_type": "drawing",
                "name": f"CAD Drawing {filename}",
                "identifier": f"CAD-{doc_id}",
                "attributes": {
                    "layers": parsed.get("layers", []),
                    "entity_counts": parsed.get("entity_counts", {}),
                },
                "source_doc": filename,
                "page_number": 1,
                "table_name": "",
                "sheet_name": "",
                "cell_ref": "",
                "raw_text": f"Layers: {', '.join(parsed.get('layers', [])[:8])}",
                "confidence": 0.95,
                "uncertainty_flag": False,
            }
        )

    # Deduplicate identical entity (entity_type, identifier, source_doc, page_number, cell_ref)
    deduped: List[Dict[str, Any]] = []
    seen = set()
    for e in entities:
        key = (e["entity_type"], e["identifier"], e["source_doc"], e["page_number"], e["cell_ref"])
        if key not in seen:
            seen.add(key)
            deduped.append(e)

    return deduped
