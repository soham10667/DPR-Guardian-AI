from fastapi.testclient import TestClient
from app.main import app


def main():
    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200, r.text
        print("HEALTH:", r.json())

        demo = client.post("/api/projects/demo/load-nh44")
        assert demo.status_code == 200, demo.text
        djson = demo.json()
        pid = djson["project_id"]
        print("DEMO LOADED PID:", pid, "SUMMARY:", djson["validation"]["audit_summary"])

        discs = client.get(f"/api/projects/{pid}/discrepancies").json()
        print("DISCREPANCIES COUNT:", len(discs))
        for d in discs:
            print(" -", d["finding_code"], d["severity"], d["title"])

        assert len(discs) >= 5, "Expected at least 5 discrepancies"
        first_id = discs[0]["id"]
        inv = client.post(f"/api/discrepancies/{first_id}/investigate")
        assert inv.status_code == 200, inv.text
        print("INVESTIGATION STEPS:", len(inv.json()["trace"]))

        rev = client.post(
            f"/api/discrepancies/{first_id}/review",
            json={"action": "accept", "comment": "Verified against GAD"},
        )
        assert rev.status_code == 200, rev.text
        print("REVIEW STATUS:", rev.json()["investigation_status"])

        kg = client.get(f"/api/projects/{pid}/knowledge-graph").json()
        print("KG STATS:", kg["stats"])

        gis = client.get(f"/api/projects/{pid}/gis").json()
        print("GIS HAS COORDS:", gis["has_coordinates"], "COUNT:", len(gis["georeferenced_structures"]))

        sim = client.post(
            f"/api/projects/{pid}/simulate",
            json={"adjustments": [], "contingency_pct": 5.0, "escalation_pct": 2.0},
        ).json()
        print("SIMULATOR BASELINE:", sim["baseline_boq_subtotal"], "SIM TOTAL:", sim["simulated_grand_total"])

        pdf = client.get(f"/api/projects/{pid}/report/pdf")
        assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF-"), "Invalid PDF"
        print("PDF REPORT BYTES:", len(pdf.content))
        print("ALL E2E CHECKS PASSED!")


if __name__ == "__main__":
    main()
