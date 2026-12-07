import csv
import os
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Dict, List, Tuple
import fitz  # PyMuPDF
import openpyxl
from openpyxl.utils import get_column_letter
import ezdxf
import cv2
import numpy as np

try:
    from paddleocr import PaddleOCR  # type: ignore
    _PADDLE_AVAILABLE = True
except Exception:
    PaddleOCR = None
    _PADDLE_AVAILABLE = False


_ocr_instance = None


def _get_ocr():
    global _ocr_instance
    if not _PADDLE_AVAILABLE:
        return None
    if _ocr_instance is None:
        _ocr_instance = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
    return _ocr_instance


def preprocess_image_for_ocr(img_bytes: bytes) -> np.ndarray:
    arr = np.frombuffer(img_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode image bytes with OpenCV.")
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    denoised = cv2.fastNlMeansDenoising(gray, h=10)
    thresh = cv2.adaptiveThreshold(
        denoised, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 11
    )
    return thresh


def run_ocr_on_image(img_bytes: bytes) -> Tuple[str, float, bool]:
    """Returns (text, confidence, uncertainty_flag)."""
    ocr = _get_ocr()
    if ocr is None:
        return (
            "[OCR ENGINE NOT INSTALLED: Scanned content detected; manual engineering verification required]",
            0.2,
            True,
        )
    processed = preprocess_image_for_ocr(img_bytes)
    result = ocr.ocr(processed, cls=True)
    lines: List[str] = []
    confs: List[float] = []
    if result and result[0]:
        for line in result[0]:
            if len(line) >= 2 and line[1]:
                txt, conf = line[1][0], float(line[1][1])
                lines.append(txt)
                confs.append(conf)
    avg_conf = sum(confs) / len(confs) if confs else 0.0
    return "\n".join(lines), round(avg_conf, 3), avg_conf < 0.75


def process_pdf(file_path: str) -> Dict[str, Any]:
    doc = fitz.open(file_path)
    pages: List[Dict[str, Any]] = []
    ocr_used = False

    for idx, page in enumerate(doc):
        page_num = idx + 1
        text = page.get_text("text").strip()
        images = page.get_images(full=True)
        tables_found: List[List[List[str]]] = []

        low_text = text.lower()
        if len(text) > 50 and any(k in low_text for k in ("qty", "quantity", "amount", "rate", "boq", "bridge", "culvert", "schedule")):
            try:
                tabs = page.find_tables()
                if tabs and tabs.tables:
                    for t in tabs.tables:
                        extracted = t.extract()
                        if extracted:
                            tables_found.append(
                                [[str(c).strip() if c is not None else "" for c in row] for row in extracted]
                            )
            except Exception:
                pass

        page_ocr = False
        uncertainty = False
        ocr_conf = 1.0

        # If page has minimal selectable text but contains raster images, treat as scanned/drawing
        if len(text) < 40 and len(images) > 0:
            if _PADDLE_AVAILABLE:
                pix = page.get_pixmap(dpi=200)
                ocr_text, ocr_conf, uncertainty = run_ocr_on_image(pix.tobytes("png"))
            else:
                ocr_text = "[OCR ENGINE NOT INSTALLED: Scanned content detected; manual engineering verification required]"
                ocr_conf = 0.2
                uncertainty = True
            text = f"{text}\n{ocr_text}".strip()
            page_ocr = True
            ocr_used = True

        pages.append(
            {
                "page_number": page_num,
                "text": text,
                "tables": tables_found,
                "image_count": len(images),
                "ocr_used": page_ocr,
                "ocr_confidence": ocr_conf,
                "uncertainty_flag": uncertainty,
            }
        )

    page_count = len(doc)
    doc.close()
    return {
        "format": "pdf",
        "page_count": page_count,
        "ocr_used": ocr_used,
        "pages": pages,
    }


def process_excel(file_path: str) -> Dict[str, Any]:
    wb = openpyxl.load_workbook(file_path, data_only=True, read_only=True)
    sheets: List[Dict[str, Any]] = []

    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        rows: List[Dict[str, Any]] = []
        headers: List[str] = []

        for r_idx, values in enumerate(ws.iter_rows(values_only=True), start=1):
            if not values:
                continue
            # Trim trailing Nones for wide sparse sheets
            trimmed = list(values[:25])
            if all(v is None or str(v).strip() == "" for v in trimmed):
                continue

            last_col_letter = get_column_letter(len(trimmed))
            cell_range = f"A{r_idx}:{last_col_letter}{r_idx}"

            str_vals = [str(v).strip() if v is not None else "" for v in trimmed]
            if not headers and any(
                k in " ".join(str_vals).lower()
                for k in ["item", "description", "unit", "qty", "quantity", "rate", "amount", "chainage", "structure", "bridge"]
            ):
                headers = str_vals

            cells_dict = {
                f"{get_column_letter(c_idx)}{r_idx}": v
                for c_idx, v in enumerate(trimmed, start=1)
                if v is not None
            }

            rows.append(
                {
                    "row_number": r_idx,
                    "cell_ref": cell_range,
                    "cells": cells_dict,
                    "values": str_vals,
                }
            )

        sheets.append(
            {
                "sheet_name": sheet_name,
                "headers": headers,
                "row_count": len(rows),
                "rows": rows,
            }
        )

    wb.close()
    return {
        "format": "excel",
        "page_count": len(sheets),
        "ocr_used": False,
        "sheets": sheets,
    }


def process_dxf(file_path: str) -> Dict[str, Any]:
    doc = ezdxf.readfile(file_path)
    msp = doc.modelspace()
    texts: List[Dict[str, Any]] = []
    layers = set()
    entity_counts: Dict[str, int] = {}

    for ent in msp:
        etype = ent.dxftype()
        entity_counts[etype] = entity_counts.get(etype, 0) + 1
        if hasattr(ent.dxf, "layer"):
            layers.add(ent.dxf.layer)

        if etype == "TEXT":
            texts.append(
                {
                    "layer": ent.dxf.layer,
                    "text": ent.dxf.text,
                    "position": [round(ent.dxf.insert.x, 2), round(ent.dxf.insert.y, 2)],
                }
            )
        elif etype == "MTEXT":
            texts.append(
                {
                    "layer": ent.dxf.layer,
                    "text": ent.plain_text(),
                    "position": [round(ent.dxf.insert.x, 2), round(ent.dxf.insert.y, 2)],
                }
            )
        elif etype == "DIMENSION":
            dim_text = getattr(ent.dxf, "text", "") or ""
            texts.append(
                {
                    "layer": ent.dxf.layer,
                    "text": f"DIM:{dim_text}",
                    "position": [0.0, 0.0],
                }
            )

    return {
        "format": "dxf",
        "page_count": 1,
        "ocr_used": False,
        "layers": sorted(layers),
        "entity_counts": entity_counts,
        "annotations": texts,
    }


def process_image(file_path: str) -> Dict[str, Any]:
    data = Path(file_path).read_bytes()
    text, conf, uncertainty = run_ocr_on_image(data)
    return {
        "format": "image",
        "page_count": 1,
        "ocr_used": True,
        "pages": [
            {
                "page_number": 1,
                "text": text,
                "tables": [],
                "image_count": 1,
                "ocr_used": True,
                "ocr_confidence": conf,
                "uncertainty_flag": uncertainty,
            }
        ],
    }


def process_pptx(file_path: str) -> Dict[str, Any]:
    pages: List[Dict[str, Any]] = []
    with zipfile.ZipFile(file_path, "r") as zf:
        slide_names = sorted(
            [n for n in zf.namelist() if n.startswith("ppt/slides/slide") and n.endswith(".xml")],
            key=lambda s: int("".join(ch for ch in Path(s).stem if ch.isdigit()) or 0),
        )
        for idx, sname in enumerate(slide_names, start=1):
            xml_bytes = zf.read(sname)
            root = ET.fromstring(xml_bytes)
            texts = [el.text.strip() for el in root.iter() if el.tag.endswith("}t") and el.text and el.text.strip()]
            pages.append(
                {
                    "page_number": idx,
                    "text": "\n".join(texts),
                    "tables": [],
                    "image_count": 0,
                    "ocr_used": False,
                    "ocr_confidence": 0.95,
                    "uncertainty_flag": False,
                }
            )
    return {
        "format": "pdf",  # Reuse page/text extractor downstream
        "page_count": len(pages),
        "ocr_used": False,
        "pages": pages,
    }


def process_csv(file_path: str) -> Dict[str, Any]:
    rows: List[Dict[str, Any]] = []
    headers: List[str] = []
    with open(file_path, "r", encoding="utf-8", errors="ignore", newline="") as f:
        reader = csv.reader(f)
        for r_idx, row in enumerate(reader, start=1):
            trimmed = [str(c).strip() for c in row[:25]]
            if not any(trimmed):
                continue
            if not headers and any(
                k in " ".join(trimmed).lower()
                for k in ["item", "description", "unit", "qty", "quantity", "rate", "amount", "chainage", "structure", "bridge"]
            ):
                headers = trimmed
            last_col = get_column_letter(max(1, len(trimmed)))
            rows.append(
                {
                    "row_number": r_idx,
                    "cell_ref": f"A{r_idx}:{last_col}{r_idx}",
                    "cells": {f"{get_column_letter(c_idx)}{r_idx}": v for c_idx, v in enumerate(trimmed, start=1) if v != ""},
                    "values": trimmed,
                }
            )
    return {
        "format": "excel",
        "page_count": 1,
        "ocr_used": False,
        "sheets": [{"sheet_name": Path(file_path).stem, "headers": headers, "row_count": len(rows), "rows": rows}],
    }


def process_document_file(file_path: str) -> Dict[str, Any]:
    ext = Path(file_path).suffix.lower()
    if ext == ".pdf":
        return process_pdf(file_path)
    if ext in (".xlsx", ".xlsm", ".xls"):
        return process_excel(file_path)
    if ext == ".csv":
        return process_csv(file_path)
    if ext == ".pptx":
        return process_pptx(file_path)
    if ext == ".dxf":
        return process_dxf(file_path)
    if ext in (".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp"):
        return process_image(file_path)
    raise ValueError(f"Unsupported document format: {ext}")
