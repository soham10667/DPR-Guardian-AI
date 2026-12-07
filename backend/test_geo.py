from app.services.geo_validator import (
    is_in_india,
    validate_and_enrich_gis_structures,
    distance_to_route_km,
)


def main():
    # 1. India boundary containment checks
    assert is_in_india(21.1458, 79.0882), "Nagpur must be inside India"
    assert is_in_india(21.65, 73.18), "Netrang/Gujarat must be inside India"
    assert not is_in_india(79.0882, 21.1458), "Swapped Lat/Lon must be rejected"
    assert not is_in_india(10.0, 65.0), "Arabian Sea must be rejected"
    assert not is_in_india(13.0, 85.0), "Bay of Bengal must be rejected"
    assert not is_in_india(7.87, 80.77), "Sri Lanka must be rejected"
    assert not is_in_india(0.0, 0.0), "Null Island (0,0) must be rejected"

    # 2. Corridor validation, swap detection, outside-corridor rejection & chainage interpolation
    sample = [
        {"id": "STR:BR-01", "identifier": "BR-01", "node_type": "bridge", "chainage": "04+120", "chainage_km": 4.12, "lat": 21.1458, "lon": 79.0882},
        {"id": "STR:BR-02", "identifier": "BR-02", "node_type": "bridge", "chainage": "14+250", "chainage_km": 14.25, "lat": 21.0840, "lon": 78.9950},
        {"id": "STR:BR-03", "identifier": "BR-03", "node_type": "bridge", "chainage": "28+900", "chainage_km": 28.90, "lat": 20.9750, "lon": 78.8750},
        # Chainage-only structure (should interpolate onto route!)
        {"id": "STR:VUP-01", "identifier": "VUP-01", "node_type": "underpass", "chainage": "20+000", "chainage_km": 20.0, "lat": None, "lon": None},
        # Swapped lat/lon (Indian Ocean / outside India)
        {"id": "STR:BAD-SWAP", "identifier": "BAD-SWAP", "node_type": "bridge", "chainage": "10+000", "chainage_km": 10.0, "lat": 79.08, "lon": 21.14},
        # Valid Indian city (Mumbai) but far outside Nagpur-Wardha corridor
        {"id": "STR:BAD-CORR", "identifier": "BAD-CORR", "node_type": "culvert", "chainage": "12+000", "chainage_km": 12.0, "lat": 19.0760, "lon": 72.8777},
    ]

    res = validate_and_enrich_gis_structures(sample, max_corridor_offset_km=15.0)
    summary = res["integrity_summary"]
    print("GEO INTEGRITY SUMMARY:", summary)

    assert summary["gps_verified"] == 3, f"Expected 3 gps_verified, got {summary['gps_verified']}"
    assert summary["chainage_derived"] == 1, f"Expected 1 chainage_derived, got {summary['chainage_derived']}"
    assert summary["invalid_outside_india"] == 1, f"Expected 1 outside_india, got {summary['invalid_outside_india']}"
    assert summary["outside_corridor"] == 1, f"Expected 1 outside_corridor, got {summary['outside_corridor']}"

    # Ensure GeoJSON is [lon, lat]
    coords = res["route_geojson"]["geometry"]["coordinates"]
    assert len(coords) == 4
    for lon, lat in coords:
        assert 68 <= lon <= 98 and 8 <= lat <= 37, f"Invalid GeoJSON [lon, lat]: {[lon, lat]}"

    # Ensure chainage-derived VUP-01 is close to route
    vup = next(x for x in res["georeferenced_structures"] if x["identifier"] == "VUP-01")
    assert vup["location_status"] == "chainage_derived"
    dist = distance_to_route_km(vup["lat"], vup["lon"], [(21.1458, 79.0882), (21.0840, 78.9950), (20.9750, 78.8750)])
    assert dist < 1.0, f"Interpolated structure too far from route: {dist}"

    print("ALL GEOSPATIAL VALIDATION TESTS PASSED!")


if __name__ == "__main__":
    main()
