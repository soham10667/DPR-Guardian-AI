import json
from typing import Any, Dict, List
import networkx as nx


def build_project_knowledge_graph(
    project: Dict[str, Any],
    entities: List[Dict[str, Any]],
    discrepancies: List[Dict[str, Any]],
) -> Dict[str, Any]:
    G = nx.DiGraph()

    hwy_node_id = f"HWY:{project['highway_code']}"
    G.add_node(
        hwy_node_id,
        node_type="highway",
        label=f"{project['highway_code']} - {project['name']}",
        total_length_km=project.get("total_length_km", 0.0),
        state=project.get("state", ""),
        has_discrepancy=False,
        max_severity="None",
    )

    # Map affected components from discrepancies for highlighting
    sev_rank = {"Critical": 5, "High": 4, "Medium": 3, "Low": 2, "Informational": 1, "None": 0}
    discrepancy_map: Dict[str, List[Dict[str, Any]]] = {}
    for d in discrepancies:
        comp = (d.get("affected_component") or "").upper()
        if comp:
            discrepancy_map.setdefault(comp, []).append(d)

    def _apply_discrepancy_flag(node_id: str, ident: str):
        matches = discrepancy_map.get(ident.upper(), [])
        if matches:
            top_sev = max(matches, key=lambda x: sev_rank.get(x["severity"], 0))["severity"]
            G.nodes[node_id]["has_discrepancy"] = True
            G.nodes[node_id]["max_severity"] = top_sev
            G.nodes[node_id]["discrepancy_codes"] = [m["finding_code"] for m in matches]

    structure_nodes: Dict[str, str] = {}
    chainage_nodes: Dict[str, str] = {}
    drawing_nodes: List[str] = []

    for ent in entities:
        etype = ent["entity_type"]
        ident = ent["identifier"] or f"ENT-{ent['id']}"
        attrs = ent.get("attributes", {})
        if isinstance(attrs, str):
            try:
                attrs = json.loads(attrs)
            except Exception:
                attrs = {}

        if etype == "highway":
            if attrs.get("total_length_km") and not G.nodes[hwy_node_id].get("total_length_km"):
                G.nodes[hwy_node_id]["total_length_km"] = attrs["total_length_km"]
            continue

        if etype == "road_section":
            nid = f"SEC:{ident}"
            if nid not in G:
                G.add_node(
                    nid,
                    node_type="road_section",
                    label=ent["name"],
                    identifier=ident,
                    start_km=attrs.get("start_km"),
                    end_km=attrs.get("end_km"),
                    length_km=attrs.get("length_km"),
                    source_doc=ent["source_doc"],
                    has_discrepancy=False,
                    max_severity="None",
                )
                G.add_edge(hwy_node_id, nid, relation="HAS_SECTION")
            _apply_discrepancy_flag(nid, ident)

        elif etype in ("bridge", "culvert", "underpass", "overpass"):
            nid = f"STR:{ident}"
            if nid not in G:
                G.add_node(
                    nid,
                    node_type=etype,
                    label=f"{ident} ({etype.title()})",
                    identifier=ident,
                    chainage=attrs.get("chainage", ""),
                    chainage_km=attrs.get("chainage_km"),
                    span=attrs.get("span", ""),
                    width_m=attrs.get("width_m"),
                    lat=attrs.get("lat"),
                    lon=attrs.get("lon"),
                    sources=[ent["source_doc"]],
                    has_discrepancy=False,
                    max_severity="None",
                )
                G.add_edge(hwy_node_id, nid, relation="CONTAINS_STRUCTURE")
                structure_nodes[ident.upper()] = nid
            else:
                srcs = G.nodes[nid].get("sources", [])
                if ent["source_doc"] not in srcs:
                    srcs.append(ent["source_doc"])
                G.nodes[nid]["sources"] = srcs
                if not G.nodes[nid].get("chainage_km") and attrs.get("chainage_km") is not None:
                    G.nodes[nid]["chainage_km"] = attrs["chainage_km"]
                    G.nodes[nid]["chainage"] = attrs.get("chainage", "")
                if not G.nodes[nid].get("span") and attrs.get("span"):
                    G.nodes[nid]["span"] = attrs["span"]
                if G.nodes[nid].get("lat") is None and attrs.get("lat") is not None:
                    G.nodes[nid]["lat"] = attrs["lat"]
                    G.nodes[nid]["lon"] = attrs["lon"]

            _apply_discrepancy_flag(nid, ident)

            ch_str = attrs.get("chainage")
            if ch_str:
                ch_nid = f"CH:{ch_str}"
                if ch_nid not in G:
                    G.add_node(
                        ch_nid,
                        node_type="chainage",
                        label=f"Km {ch_str}",
                        chainage=ch_str,
                        chainage_km=attrs.get("chainage_km"),
                        has_discrepancy=False,
                        max_severity="None",
                    )
                    G.add_edge(hwy_node_id, ch_nid, relation="HAS_CHAINAGE")
                    chainage_nodes[ch_str] = ch_nid
                G.add_edge(nid, ch_nid, relation="LOCATED_AT")

        elif etype == "drawing":
            nid = f"DWG:{ent['source_doc']}:{ident}"
            if nid not in G:
                G.add_node(
                    nid,
                    node_type="drawing",
                    label=ent["name"],
                    identifier=ident,
                    source_doc=ent["source_doc"],
                    page_number=ent["page_number"],
                    has_discrepancy=False,
                    max_severity="None",
                )
                G.add_edge(hwy_node_id, nid, relation="HAS_DRAWING")
                drawing_nodes.append(nid)

        elif etype == "specification":
            nid = f"SPEC:{ident}"
            if nid not in G:
                G.add_node(
                    nid,
                    node_type="specification",
                    label=ent["name"],
                    identifier=ident,
                    source_doc=ent["source_doc"],
                    has_discrepancy=False,
                    max_severity="None",
                )
                G.add_edge(hwy_node_id, nid, relation="GOVERNED_BY")

        elif etype == "boq_item":
            nid = f"BOQ:{ent['id']}:{ident}"
            G.add_node(
                nid,
                node_type="boq_item",
                label=f"{ident}: {ent['name'][:45]}",
                identifier=ident,
                quantity=attrs.get("quantity"),
                unit=attrs.get("unit", ""),
                rate=attrs.get("rate"),
                amount=attrs.get("amount"),
                source_doc=ent["source_doc"],
                sheet_name=ent["sheet_name"],
                cell_ref=ent["cell_ref"],
                has_discrepancy=False,
                max_severity="None",
            )
            _apply_discrepancy_flag(nid, ident)
            sref = (attrs.get("structure_ref") or "").upper()
            if sref and sref in structure_nodes:
                G.add_edge(structure_nodes[sref], nid, relation="QUANTIFIED_BY")
            else:
                G.add_edge(hwy_node_id, nid, relation="HAS_BOQ_ITEM")

        elif etype == "cost_component":
            nid = f"COST:{ent['id']}:{ident}"
            G.add_node(
                nid,
                node_type="cost_component",
                label=ent["name"],
                identifier=ident,
                amount=attrs.get("amount"),
                source_doc=ent["source_doc"],
                has_discrepancy=False,
                max_severity="None",
            )
            G.add_edge(hwy_node_id, nid, relation="HAS_COST_HEAD")

    # Link drawings to structures if they share the same source_doc or structure ID
    for str_ident, str_nid in structure_nodes.items():
        str_sources = G.nodes[str_nid].get("sources", [])
        for dwg_nid in drawing_nodes:
            if G.nodes[dwg_nid].get("source_doc") in str_sources:
                G.add_edge(str_nid, dwg_nid, relation="DEPICTED_IN")

    nodes_out = []
    for nid, data in G.nodes(data=True):
        deg = G.degree(nid)
        is_disc = deg <= 1 and data.get("node_type") not in ("highway", "specification", "drawing", "cost_component")
        nodes_out.append({"id": nid, "degree": deg, "is_disconnected": is_disc, **data})

    edges_out = []
    for u, v, data in G.edges(data=True):
        edges_out.append({"source": u, "target": v, **data})

    type_counts: Dict[str, int] = {}
    for n in nodes_out:
        t = n.get("node_type", "unknown")
        type_counts[t] = type_counts.get(t, 0) + 1

    return {
        "nodes": nodes_out,
        "edges": edges_out,
        "stats": {
            "total_nodes": len(nodes_out),
            "total_edges": len(edges_out),
            "type_counts": type_counts,
            "density": round(nx.density(G), 4) if len(nodes_out) > 1 else 0.0,
        },
    }
