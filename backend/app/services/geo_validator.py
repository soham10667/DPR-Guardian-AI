import math
from typing import Any, Dict, List, Optional, Tuple

# Simplified high-fidelity India mainland boundary polygon (lon, lat) in WGS84 / EPSG:4326
# Excludes Arabian Sea, Bay of Bengal, Indian Ocean, Sri Lanka, Pakistan, Bangladesh, etc.
INDIA_BOUNDARY_POLYGON: List[Tuple[float, float]] = [
    (68.18, 23.65), (68.90, 22.80), (69.05, 22.25), (70.10, 20.85), (72.60, 21.65),
    (72.80, 19.05), (73.25, 17.00), (74.10, 14.80), (74.85, 12.85), (75.80, 11.20),
    (76.25, 9.95),  (77.55, 8.08),  (78.15, 8.80),  (79.35, 9.30),  (79.85, 10.30),
    (80.28, 13.08), (80.15, 15.80), (82.25, 16.95), (83.35, 17.70), (85.85, 19.80),
    (87.05, 21.45), (88.85, 21.65), (88.95, 24.15), (88.15, 25.25), (89.85, 26.05),
    (91.75, 25.15), (92.85, 24.45), (93.90, 24.10), (95.35, 26.95), (97.35, 28.05),
    (96.10, 29.25), (92.10, 27.85), (88.80, 27.95), (88.10, 27.15), (84.90, 27.45),
    (81.05, 28.60), (78.95, 31.10), (79.40, 32.50), (77.85, 35.40), (74.60, 37.05),
    (73.75, 34.50), (74.85, 32.65), (73.95, 30.15), (70.50, 28.05), (69.55, 26.85),
    (68.85, 24.65), (68.18, 23.65),
]


def is_point_in_polygon(lon: float, lat: float, polygon: List[Tuple[float, float]]) -> bool:
    inside = False
    n = len(polygon)
    j = n - 1
    for i in range(n):
        xi, yi = polygon[i]
        xj, yj = polygon[j]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def is_in_india(lat: float, lon: float) -> bool:
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        return False
    return is_point_in_polygon(lon, lat, INDIA_BOUNDARY_POLYGON)


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def point_to_segment_distance_km(
    lat: float, lon: float, lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    # Local equirectangular projection for short corridor segments
    avg_lat = math.radians((lat1 + lat2) / 2.0)
    kx = 111.32 * math.cos(avg_lat)
    ky = 110.574
    px, py = (lon - lon1) * kx, (lat - lat1) * ky
    sx, sy = (lon2 - lon1) * kx, (lat2 - lat1) * ky
    seg_len_sq = sx * sx + sy * sy
    if seg_len_sq <= 1e-9:
        return math.hypot(px, py)
    t = max(0.0, min(1.0, (px * sx + py * sy) / seg_len_sq))
    proj_x, proj_y = t * sx, t * sy
    return math.hypot(px - proj_x, py - proj_y)


def distance_to_route_km(lat: float, lon: float, route_pts: List[Tuple[float, float]]) -> float:
    if not route_pts:
        return 0.0
    if len(route_pts) == 1:
        return haversine_km(lat, lon, route_pts[0][0], route_pts[0][1])
    return min(
        point_to_segment_distance_km(lat, lon, route_pts[i][0], route_pts[i][1], route_pts[i + 1][0], route_pts[i + 1][1])
        for i in range(len(route_pts) - 1)
    )


def interpolate_along_route(
    chainage_km: float,
    anchored: List[Dict[str, Any]],
) -> Optional[Tuple[float, float]]:
    if len(anchored) < 2:
        return None
    pts = sorted(anchored, key=lambda x: x["chainage_km"])
    if chainage_km <= pts[0]["chainage_km"]:
        return pts[0]["lat"], pts[0]["lon"]
    if chainage_km >= pts[-1]["chainage_km"]:
        return pts[-1]["lat"], pts[-1]["lon"]
    for i in range(len(pts) - 1):
        c1, c2 = pts[i]["chainage_km"], pts[i + 1]["chainage_km"]
        if c1 <= chainage_km <= c2 and abs(c2 - c1) > 1e-6:
            ratio = (chainage_km - c1) / (c2 - c1)
            lat = pts[i]["lat"] + ratio * (pts[i + 1]["lat"] - pts[i]["lat"])
            lon = pts[i]["lon"] + ratio * (pts[i + 1]["lon"] - pts[i]["lon"])
            return round(lat, 6), round(lon, 6)
    return None


def validate_and_enrich_gis_structures(
    structures: List[Dict[str, Any]],
    max_corridor_offset_km: float = 15.0,
) -> Dict[str, Any]:
    """
    Applies strict WGS84 validation:
    1. Coordinate range & India Polygon containment
    2. Lat/Lon swap detection
    3. Project corridor distance check (using median centroid + route segments)
    4. Chainage-based interpolation along verified route for GPS-missing structures
    """
    india_valid = []
    flagged = []

    for s in structures:
        lat = s.get("lat")
        lon = s.get("lon")
        if lat is None or lon is None:
            continue
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            flagged.append({
                **s,
                "location_status": "invalid_coordinate",
                "geo_issue_reason": f"Out-of-range WGS84 coordinate ({lat}, {lon}).",
            })
        elif not is_in_india(lat, lon):
            swapped_in_india = is_in_india(lon, lat)
            reason = (
                f"Coordinate ({lat}, {lon}) falls outside India; swapped ({lon}, {lat}) is inside India (likely Lat/Lon swap)."
                if swapped_in_india
                else f"Coordinate ({lat}, {lon}) falls outside India's verified mainland boundary (ocean or foreign territory)."
            )
            flagged.append({
                **s,
                "location_status": "invalid_outside_india",
                "geo_issue_reason": reason,
            })
        else:
            india_valid.append(s)

    # Establish verified corridor backbone using median centroid to reject isolated outliers
    corridor_verified: List[Dict[str, Any]] = []
    if india_valid:
        med_lat = sorted(x["lat"] for x in india_valid)[len(india_valid) // 2]
        med_lon = sorted(x["lon"] for x in india_valid)[len(india_valid) // 2]

        cluster = [x for x in india_valid if haversine_km(x["lat"], x["lon"], med_lat, med_lon) <= 120.0]
        route_pts = [(x["lat"], x["lon"]) for x in sorted(cluster, key=lambda k: k.get("chainage_km") or 0.0)]

        for x in india_valid:
            dist_km = distance_to_route_km(x["lat"], x["lon"], route_pts)
            if dist_km > max_corridor_offset_km:
                flagged.append({
                    **x,
                    "location_status": "outside_corridor",
                    "geo_issue_reason": f"Coordinate is {dist_km:.1f} km away from the verified project corridor (limit {max_corridor_offset_km} km).",
                })
            else:
                corridor_verified.append({
                    **x,
                    "location_status": "gps_verified",
                    "corridor_offset_km": round(dist_km, 3),
                })

    # Anchored structures for chainage interpolation
    anchored = [x for x in corridor_verified if x.get("chainage_km") is not None]
    flagged_ids = {f["id"] for f in flagged}
    verified_ids = {v["id"] for v in corridor_verified}

    chainage_derived: List[Dict[str, Any]] = []
    unverified_only: List[Dict[str, Any]] = []

    for s in structures:
        if s["id"] in verified_ids or s["id"] in flagged_ids:
            continue
        ch_km = s.get("chainage_km")
        if ch_km is not None and len(anchored) >= 2:
            interp = interpolate_along_route(ch_km, anchored)
            if interp:
                chainage_derived.append({
                    **s,
                    "lat": interp[0],
                    "lon": interp[1],
                    "location_status": "chainage_derived",
                    "corridor_offset_km": 0.0,
                })
                continue
        unverified_only.append({
            **s,
            "location_status": "unverified",
            "geo_issue_reason": "No verified GPS coordinate or anchorable chainage route available.",
        })

    plottable = sorted(corridor_verified + chainage_derived, key=lambda x: x.get("chainage_km") or 0.0)
    route_geojson_coords = [[p["lon"], p["lat"]] for p in plottable if p.get("lat") is not None and p.get("lon") is not None]

    return {
        "has_coordinates": len(plottable) > 0,
        "georeferenced_structures": plottable,
        "chainage_only_structures": unverified_only,
        "flagged_structures": flagged,
        "route_geojson": {
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": route_geojson_coords},
            "properties": {"coordinate_count": len(route_geojson_coords)},
        } if len(route_geojson_coords) >= 2 else None,
        "india_boundary_geojson": {
            "type": "Feature",
            "geometry": {"type": "Polygon", "coordinates": [[[lon, lat] for lon, lat in INDIA_BOUNDARY_POLYGON]]},
        },
        "integrity_summary": {
            "total_structures": len(structures),
            "gps_verified": len(corridor_verified),
            "chainage_derived": len(chainage_derived),
            "invalid_outside_india": sum(1 for f in flagged if f["location_status"] in ("invalid_outside_india", "invalid_coordinate")),
            "outside_corridor": sum(1 for f in flagged if f["location_status"] == "outside_corridor"),
            "unverified": len(unverified_only),
        },
    }
