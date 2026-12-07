from pathlib import Path
import openpyxl
import ezdxf
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle


OUT_DIR = Path(__file__).resolve().parent


def create_dpr_pdf(path: Path):
    doc = SimpleDocTemplate(str(path), pagesize=A4)
    styles = getSampleStyleSheet()
    story = [
        Paragraph("NATIONAL HIGHWAYS AUTHORITY OF INDIA (NHAI)", styles["Title"]),
        Paragraph("Detailed Project Report (DPR) - NH-44 Four-Laning Corridor (Nagpur - Wardha Section)", styles["Heading2"]),
        Spacer(1, 8),
        Paragraph(
            "Project Overview: Total Project Length: 42.5 km (Chainage 0+000 to Km 42+500). "
            "Design Standards: IRC:SP:84-2019, MoRTH Section 400 & Section 1700, M35 grade concrete, VG-40 bitumen.",
            styles["Normal"],
        ),
        Spacer(1, 8),
        Paragraph("Road Section Details:", styles["Heading3"]),
        Paragraph("Section 1 (Package-I): Km 0+000 to Km 21+000 - Four Lane Divided Carriageway (Width: 2 x 8.75m)", styles["Normal"]),
        Paragraph("Section 2 (Package-II): Km 21+000 to Km 42+500 - Four Lane Divided Carriageway (Width: 2 x 8.75m)", styles["Normal"]),
        Spacer(1, 10),
        Paragraph("Bridge & Structure Inventory (8 Bridges, 4 Culverts, 2 Underpasses, 1 Overpass):", styles["Heading3"]),
    ]

    structures = [
        "BR-01 Major Bridge at Km 04+120 | Span: 4x30m | Width: 12.0m | Lat: 21.1458, Lon: 79.0882",
        "BR-02 Minor Bridge at Km 09+450 | Span: 2x15m | Width: 12.0m | Lat: 21.1120, Lon: 79.0410",
        "BR-03 Major Bridge at Km 14+250 | Span: 3x25m | Width: 12.0m | Lat: 21.0840, Lon: 78.9950",
        "BR-04 Minor Bridge at Km 18+700 | Span: 2x18m | Width: 12.0m | Lat: 21.0520, Lon: 78.9600",
        "BR-05 Minor Bridge at Km 23+300 | Span: 1x20m | Width: 12.0m | Lat: 21.0110, Lon: 78.9120",
        "BR-06 Major Bridge at Km 28+900 | Span: 5x28m | Width: 12.0m | Lat: 20.9750, Lon: 78.8750",
        "BR-07 Minor Bridge at Km 34+150 | Span: 2x16m | Width: 12.0m | Lat: 20.9310, Lon: 78.8320",
        "BR-08 Minor Bridge at Km 39+600 | Span: 2x15m | Width: 12.0m | Lat: 20.8920, Lon: 78.7890",
        "CUL-01 Box Culvert at Km 06+200 | Span: 1x4m | Lat: 21.1320, Lon: 79.0690",
        "CUL-02 Box Culvert at Km 12+800 | Span: 1x5m | Lat: 21.0950, Lon: 79.0120",
        "CUL-03 Pipe Culvert at Km 26+400 | Span: 2x1.2m | Lat: 20.9900, Lon: 78.8910",
        "CUL-04 Box Culvert at Km 36+750 | Span: 1x4m | Lat: 20.9120, Lon: 78.8100",
        "VUP-01 Vehicular Underpass at Km 16+500 | Span: 1x20m | Lat: 21.0680, Lon: 78.9780",
        "VUP-02 Vehicular Underpass at Km 31+200 | Span: 1x20m | Lat: 20.9540, Lon: 78.8540",
        "ROB-01 Railway Overpass at Km 20+100 | Span: 1x45m | Lat: 21.0380, Lon: 78.9420",
    ]
    for s in structures:
        story.append(Paragraph(s, styles["Normal"]))

    story.append(Spacer(1, 12))
    story.append(Paragraph("DPR Executive BOQ Summary Table:", styles["Heading3"]))
    boq_data = [
        ["Item Code", "Description", "Unit", "Qty", "Rate", "Amount"],
        ["BOQ-201", "Structural Concrete M35 for Bridges (BR-01 to BR-08)", "cum", "12400", "7850", "97340000"],
        ["BOQ-304", "Dense Bituminous Macadam DBM VG-40", "cum", "48500", "8200", "397700000"],
    ]
    t = Table(boq_data)
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F2744")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ]
        )
    )
    story.append(t)
    doc.build(story)


def create_drawings_pdf(path: Path):
    doc = SimpleDocTemplate(str(path), pagesize=A4)
    styles = getSampleStyleSheet()
    story = [
        Paragraph("NH-44 GENERAL ARRANGEMENT DRAWINGS (GAD) INVENTORY", styles["Title"]),
        Paragraph("Drawing Set: NHAI/NH44/GAD/2026 - Approved Alignment & Bridge Drawings", styles["Heading2"]),
        Spacer(1, 8),
    ]
    lines = [
        "DWG NO: GAD-BR-01 | BR-01 Major Bridge at Km 04+120 | Span: 4x30m | Width: 12.0m",
        "DWG NO: GAD-BR-02 | BR-02 Minor Bridge at Km 09+450 | Span: 2x15m | Width: 12.0m",
        "DWG NO: GAD-BR-03 | BR-03 Major Bridge at Km 14+250 | Span: 2x25m | Width: 12.0m",
        "DWG NO: GAD-BR-04 | BR-04 Minor Bridge at Km 18+700 | Span: 2x18m | Width: 12.0m",
        "DWG NO: GAD-BR-05 | BR-05 Minor Bridge at Km 23+300 | Span: 1x20m | Width: 12.0m",
        "DWG NO: GAD-BR-06 | BR-06 Major Bridge at Km 28+900 | Span: 5x28m | Width: 12.0m",
        "DWG NO: GAD-BR-07 | BR-07 Minor Bridge at Km 34+150 | Span: 2x16m | Width: 12.0m",
        "DWG NO: GAD-BR-08 | BR-08 Minor Bridge at Km 39+600 | Span: 2x15m | Width: 12.0m",
    ]
    for ln in lines:
        story.append(Paragraph(ln, styles["Normal"]))
        story.append(Spacer(1, 4))
    doc.build(story)


def create_tech_schedule_excel(path: Path):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Bridge_Culvert_Schedule"
    ws.append(["Structure ID", "Type", "Chainage", "Span Arrangement", "Deck Width", "Remarks"])
    rows = [
        ["BR-01", "Major Bridge", "Km 04+120", "4x30m", "Width: 12.0m", "RCC T-Girder"],
        ["BR-02", "Minor Bridge", "Km 09+450", "2x15m", "Width: 12.0m", "RCC Slab"],
        ["BR-03", "Major Bridge", "Km 14+850", "3x25m", "Width: 12.0m", "PSC Girder (Chainage shifted in Schedule)"],
        ["BR-04", "Minor Bridge", "Km 18+700", "2x18m", "Width: 12.0m", "RCC Slab"],
        ["BR-05", "Minor Bridge", "Km 23+300", "1x20m", "Width: 12.0m", "PSC Box"],
        ["BR-06", "Major Bridge", "Km 28+900", "5x28m", "Width: 12.0m", "PSC Girder"],
        # Deliberately omit BR-07!
        ["BR-08", "Minor Bridge", "Km 39+600", "2x15m", "Width: 12.0m", "RCC Slab"],
        ["CUL-01", "Box Culvert", "Km 06+200", "1x4m", "Width: 12.0m", "IRC Class AA"],
        ["CUL-02", "Box Culvert", "Km 12+800", "1x5m", "Width: 12.0m", "IRC Class AA"],
        ["CUL-03", "Pipe Culvert", "Km 26+400", "2x1.2m", "Width: 12.0m", "NP4 Hume Pipe"],
        ["CUL-04", "Box Culvert", "Km 36+750", "1x4m", "Width: 12.0m", "IRC Class AA"],
        ["VUP-01", "Vehicular Underpass", "Km 16+500", "1x20m", "Width: 12.0m", "Clearance 5.5m"],
        ["VUP-02", "Vehicular Underpass", "Km 31+200", "1x20m", "Width: 12.0m", "Clearance 5.5m"],
        ["ROB-01", "Railway Overpass", "Km 20+100", "1x45m", "Width: 12.0m", "Composite Steel"],
    ]
    for r in rows:
        ws.append(r)
    wb.save(str(path))


def create_boq_excel(path: Path):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "BOQ_Civil_Structures"
    ws.append(["Item Code", "Description", "Unit", "Quantity", "Rate", "Amount"])
    rows = [
        ["BOQ-101", "Clearing and Grubbing Roadway", "ha", 185, 52000, 9620000],
        ["BOQ-102", "Earthwork in Excavation & Embankment", "cum", 420000, 310, 130200000],
        ["BOQ-105", "RCC M30 for Box Culverts (CUL-01 to CUL-04)", "cum", 3200, 6900, 20500000],
        ["BOQ-201", "Structural Concrete M35 for Bridges (BR-01 to BR-08)", "cum", 15800, 7850, 124030000],
        ["BOQ-202", "HYSD Fe500D Reinforcement Steel for Bridges", "MT", 2450, 74000, 181300000],
        ["BOQ-304", "Dense Bituminous Macadam DBM VG-40", "cum", 48500, 8200, 397700000],
        ["BOQ-304", "Dense Bituminous Macadam DBM VG-40 (Duplicate)", "cum", 48500, 8200, 397700000],
        ["BOQ-401", "Metal Beam Crash Barrier & Road Furniture", "rm", 28000, 3200, 89600000],
    ]
    for r in rows:
        ws.append(r)

    ws_sum = wb.create_sheet("Cost_Summary")
    ws_sum.append(["Cost Head", "Description", "Unit", "Amount"])
    ws_sum.append(["COST-01", "Total Civil Works Cost (Summary)", "INR", 950000000])
    wb.save(str(path))


def create_dxf_drawing(path: Path):
    doc = ezdxf.new("R2010")
    msp = doc.modelspace()
    msp.add_line((0, 0), (42500, 0), dxfattribs={"layer": "ALIGNMENT"})
    labels = [
        ("BR-01 Major Bridge Km 04+120 Span 4x30m", (4120, 40)),
        ("BR-03 Major Bridge Km 14+250 Span 2x25m", (14250, 40)),
        ("BR-07 Minor Bridge Km 34+150 Span 2x16m", (34150, 40)),
        ("VUP-01 Vehicular Underpass Km 16+500", (16500, -35)),
        ("ROB-01 Railway Overpass Km 20+100", (20100, 50)),
    ]
    for text, pos in labels:
        msp.add_text(text, dxfattribs={"layer": "STRUCTURES", "height": 12}).set_placement(pos)
    doc.saveas(str(path))


def generate_all(target_dir: Path = OUT_DIR):
    target_dir.mkdir(parents=True, exist_ok=True)
    files = {
        "dpr_pdf": target_dir / "NH44_DPR_Main_Report.pdf",
        "drawing_pdf": target_dir / "NH44_Bridge_Drawings_Inventory.pdf",
        "tech_schedule": target_dir / "NH44_Technical_Bridge_Schedule.xlsx",
        "boq_excel": target_dir / "NH44_BOQ_Cost_Estimate.xlsx",
        "drawing_cad": target_dir / "NH44_Alignment_Plan.dxf",
    }
    create_dpr_pdf(files["dpr_pdf"])
    create_drawings_pdf(files["drawing_pdf"])
    create_tech_schedule_excel(files["tech_schedule"])
    create_boq_excel(files["boq_excel"])
    create_dxf_drawing(files["drawing_cad"])
    return files


if __name__ == "__main__":
    generate_all()
    print("Generated NH-44 sample DPR documents in", OUT_DIR)
