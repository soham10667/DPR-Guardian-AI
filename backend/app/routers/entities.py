import json
from typing import List, Optional
from fastapi import APIRouter, Body, HTTPException
from app.database import db_session, parse_json_field, utc_now
from app.models import EntityOut
from app.services.geo_validator import validate_and_enrich_gis_structures, is_in_india
from app.services.knowledge_graph import build_project_knowledge_graph

router = APIRouter(prefix="/api", tags=["entities"])


@router.get("/projects/{project_id}/entities", response_model=List[EntityOut])
def list_entities(
    project_id: int,
    entity_type: Optional[str] = None,
    document_id: Optional[int] = None,
):
    query = "SELECT * FROM extracted_entities WHERE project_id = ?"
    params: list = [project_id]
    if entity_type:
        query += " AND entity_type = ?"
        params.append(entity_type)
    if document_id:
        query += " AND document_id = ?"
        params.append(document_id)
    query += " ORDER BY id ASC"

    with db_session() as conn:
        rows = conn.execute(query, params).fetchall()
        return [
            {
                **dict(r),
                "attributes": parse_json_field(r["attributes_json"], {}),
                "uncertainty_flag": bool(r["uncertainty_flag"]),
            }
            for r in rows
        ]


@router.get("/projects/{project_id}/knowledge-graph")
def get_knowledge_graph(project_id: int):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM knowledge_graphs WHERE project_id = ?", (project_id,)).fetchone()
        if not row:
            return {"nodes": [], "edges": [], "stats": {"total_nodes": 0, "total_edges": 0, "type_counts": {}, "density": 0.0}}
        graph = parse_json_field(row["graph_json"], {"nodes": [], "edges": []})
        stats = parse_json_field(row["stats_json"], {})
        return {**graph, "stats": stats, "updated_at": row["updated_at"]}


@router.get("/projects/{project_id}/digital-twin")
def get_digital_twin(project_id: int):
    with db_session() as conn:
        proj_row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj_row:
            raise HTTPException(status_code=404, detail="Project not found")
        project = dict(proj_row)

        kg_row = conn.execute("SELECT graph_json FROM knowledge_graphs WHERE project_id = ?", (project_id,)).fetchone()
        discrepancies = [
            {
                **dict(r),
                "source_documents": parse_json_field(r["source_documents_json"], []),
            }
            for r in conn.execute("SELECT * FROM discrepancies WHERE project_id = ?", (project_id,)).fetchall()
        ]

    graph = parse_json_field(kg_row["graph_json"], {"nodes": [], "edges": []}) if kg_row else {"nodes": [], "edges": []}
    nodes = graph.get("nodes", [])
    edges = graph.get("edges", [])

    structures = [n for n in nodes if n.get("node_type") in ("bridge", "culvert", "underpass", "overpass")]
    sections = [n for n in nodes if n.get("node_type") == "road_section"]
    boq_nodes = {n["id"]: n for n in nodes if n.get("node_type") == "boq_item"}
    for s in structures:
        linked_boq_ids = [e["target"] for e in edges if e.get("source") == s["id"] and e.get("relation") == "QUANTIFIED_BY"]
        s["related_boq"] = [boq_nodes[bid] for bid in linked_boq_ids if bid in boq_nodes]

    hwy_node = next((n for n in nodes if n.get("node_type") == "highway"), None)
    total_len = (hwy_node or {}).get("total_length_km") or project.get("total_length_km") or 40.0

    return {
        "project": project,
        "total_length_km": total_len,
        "sections": sections,
        "structures": structures,
        "discrepancies": discrepancies,
    }


@router.get("/projects/{project_id}/gis")
def get_gis_data(project_id: int):
    with db_session() as conn:
        proj_row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj_row:
            raise HTTPException(status_code=404, detail="Project not found")
        kg_row = conn.execute("SELECT graph_json FROM knowledge_graphs WHERE project_id = ?", (project_id,)).fetchone()
        discrepancies = [dict(r) for r in conn.execute("SELECT * FROM discrepancies WHERE project_id = ?", (project_id,)).fetchall()]
        doc_count = conn.execute("SELECT COUNT(*) FROM documents WHERE project_id = ?", (project_id,)).fetchone()[0]
        processed_count = conn.execute("SELECT COUNT(*) FROM documents WHERE project_id = ? AND status = 'processed'", (project_id,)).fetchone()[0]

    graph = parse_json_field(kg_row["graph_json"], {"nodes": []}) if kg_row else {"nodes": []}
    structures = [n for n in graph.get("nodes", []) if n.get("node_type") in ("bridge", "culvert", "underpass", "overpass")]

    geo_result = validate_and_enrich_gis_structures(structures)
    proj_dict = dict(proj_row)
    if not proj_dict.get("total_length_km") and structures:
        max_km = max((s.get("chainage_km") or 0.0) for s in structures)
        if max_km > 0:
            proj_dict["total_length_km"] = round(max_km, 2)

    return {
        "project": proj_dict,
        "document_count": doc_count,
        "processed_count": processed_count,
        **geo_result,
        "discrepancies": discrepancies,
    }


@router.post("/projects/{project_id}/structures/{identifier}/correct-location")
def correct_structure_location(
    project_id: int,
    identifier: str,
    lat: float = Body(...),
    lon: float = Body(...),
):
    if not is_in_india(lat, lon):
        raise HTTPException(
            status_code=400,
            detail=f"Coordinate ({lat}, {lon}) is outside India's verified boundary and cannot be saved.",
        )

    now = utc_now()
    with db_session() as conn:
        proj_row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj_row:
            raise HTTPException(status_code=404, detail="Project not found")

        ents = conn.execute(
            "SELECT * FROM extracted_entities WHERE project_id = ? AND UPPER(identifier) = UPPER(?)",
            (project_id, identifier),
        ).fetchall()
        if not ents:
            raise HTTPException(status_code=404, detail=f"Structure {identifier} not found")

        for r in ents:
            attrs = parse_json_field(r["attributes_json"], {})
            attrs["lat"] = lat
            attrs["lon"] = lon
            attrs["location_corrected_by_engineer"] = True
            conn.execute(
                "UPDATE extracted_entities SET attributes_json = ? WHERE id = ?",
                (json.dumps(attrs), r["id"]),
            )

        all_ents = [
            {**dict(r), "attributes": parse_json_field(r["attributes_json"], {})}
            for r in conn.execute("SELECT * FROM extracted_entities WHERE project_id = ?", (project_id,)).fetchall()
        ]
        all_discs = [
            dict(r) for r in conn.execute("SELECT * FROM discrepancies WHERE project_id = ?", (project_id,)).fetchall()
        ]
        kg_data = build_project_knowledge_graph(dict(proj_row), all_ents, all_discs)
        conn.execute(
            """
            INSERT INTO knowledge_graphs (project_id, graph_json, stats_json, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(project_id) DO UPDATE SET
                graph_json = excluded.graph_json,
                stats_json = excluded.stats_json,
                updated_at = excluded.updated_at
            """,
            (project_id, json.dumps({"nodes": kg_data["nodes"], "edges": kg_data["edges"]}), json.dumps(kg_data["stats"]), now),
        )

    return {"updated": True, "identifier": identifier, "lat": lat, "lon": lon}
