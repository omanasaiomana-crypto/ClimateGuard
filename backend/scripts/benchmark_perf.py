"""Performance benchmarking script for ClimateGuard AI (BE-09).

Measures:
1. Warm GET /api/risk/overview (Target < 300 ms)
2. Warm GET /api/locations (Target < 200 ms)
3. Plan Creation DAG (Target < 5.0 s)
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import time
from fastapi.testclient import TestClient
from app.main import app

def run_benchmarks():
    client = TestClient(app)

    # 1. Warm-up requests
    client.get("/api/health")
    client.get("/api/locations?as_of=2024-07-31")
    client.get("/api/risk/overview?as_of=2024-07-31")

    # 2. Benchmark GET /api/locations
    loc_times = []
    for _ in range(10):
        t0 = time.perf_counter()
        r = client.get("/api/locations?as_of=2024-07-31")
        assert r.status_code == 200
        loc_times.append((time.perf_counter() - t0) * 1000)
    avg_loc = sum(loc_times) / len(loc_times)
    min_loc = min(loc_times)

    # 3. Benchmark GET /api/risk/overview
    risk_times = []
    for _ in range(10):
        t0 = time.perf_counter()
        r = client.get("/api/risk/overview?as_of=2024-07-31")
        assert r.status_code == 200
        risk_times.append((time.perf_counter() - t0) * 1000)
    avg_risk = sum(risk_times) / len(risk_times)
    min_risk = min(risk_times)

    # 4. Benchmark Plan Creation DAG
    plan_times = []
    for i in range(3):
        t0 = time.perf_counter()
        r = client.post(
            "/api/incidents",
            json={"title": f"Benchmark Incident {i}", "as_of": "2024-07-31"},
            headers={"X-Role": "Operator"},
        )
        assert r.status_code == 201
        plan_times.append(time.perf_counter() - t0)
    avg_plan = sum(plan_times) / len(plan_times)

    print("\n================== PERFORMANCE TIMING TABLE ==================")
    print(f"{'Endpoint / Operation':<35} | {'Target':<12} | {'Measured (avg)':<15} | {'Status'}")
    print("-" * 75)
    print(f"{'GET /api/locations':<35} | {'< 200 ms':<12} | {avg_loc:>10.2f} ms   | {'PASS' if avg_loc < 200 else 'FAIL'}")
    print(f"{'GET /api/risk/overview':<35} | {'< 300 ms':<12} | {avg_risk:>10.2f} ms   | {'PASS' if avg_risk < 300 else 'FAIL'}")
    print(f"{'Plan Creation (18-Agent DAG)':<35} | {'< 5.0 s':<12}  | {avg_plan:>10.2f} s    | {'PASS' if avg_plan < 5.0 else 'FAIL'}")
    print("===============================================================\n")

if __name__ == "__main__":
    run_benchmarks()
