import time
from datetime import date, datetime, timedelta, timezone
from fastapi.testclient import TestClient
from app.main import app, EXPECTED_API_KEY

client = TestClient(app)
HEADERS = {"x-internal-api-key": EXPECTED_API_KEY}


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "v2026.1.0" in body["rule_versions"]


def test_auth_required_for_calculation():
    res = client.post("/api/v1/premium/calculate", json={})
    assert res.status_code == 401


def test_premium_calculation_success():
    payload = {
        "product_code": "HLT-PRIME",
        "product_type": "HEALTH",
        "base_rate_minor": 45000,
        "coverage_multiplier": "1.2000",
        "coverage_amount_minor": 25000000,
        "deductible_minor": 100000,
        "applicant_age": 34,
        "risk_tier": "STANDARD",
        "term_months": 12,
        "effective_date": date.today().isoformat(),
        "kyc_verified": True,
        "rule_version": "v2026.1.0",
    }
    res = client.post("/api/v1/premium/calculate", json=payload, headers=HEADERS)
    assert res.status_code == 200
    data = res.json()
    assert data["eligible"] is True
    assert data["applied_rule_version"] == "v2026.1.0"
    assert data["breakdown"]["total_premium_minor"] > 0
    assert isinstance(data["breakdown"]["total_premium_minor"], int)


def test_eligibility_rejection_age_and_deductible():
    payload = {
        "product_code": "HLT-PRIME",
        "product_type": "HEALTH",
        "base_rate_minor": 45000,
        "coverage_amount_minor": 500000,
        "deductible_minor": 600000,
        "applicant_age": 16,
        "risk_tier": "LOW",
        "term_months": 12,
        "effective_date": date.today().isoformat(),
        "kyc_verified": False,
        "rule_version": "v2026.1.0",
    }
    res = client.post("/api/v1/premium/calculate", json=payload, headers=HEADERS)
    assert res.status_code == 200
    data = res.json()
    assert data["eligible"] is False
    assert len(data["eligibility_reasons"]) >= 3


def test_invalid_effective_date_rejected():
    payload = {
        "product_code": "VEH-STD",
        "product_type": "VEHICLE",
        "base_rate_minor": 30000,
        "coverage_amount_minor": 5000000,
        "deductible_minor": 50000,
        "applicant_age": 30,
        "effective_date": (date.today() - timedelta(days=90)).isoformat(),
    }
    res = client.post("/api/v1/premium/calculate", json=payload, headers=HEADERS)
    assert res.status_code == 422


def test_claim_evaluation_exclusion_and_expiry():
    today = date.today()
    payload = {
        "claim_number": "CLM-TEST-001",
        "policy_effective_date": (today - timedelta(days=60)).isoformat(),
        "policy_expiry_date": (today - timedelta(days=5)).isoformat(),
        "incident_date": today.isoformat(),
        "policy_status": "EXPIRED",
        "coverage_limit_minor": 5000000,
        "deductible_minor": 50000,
        "claimed_amount_minor": 200000,
        "claim_category": "Cosmetic Surgery",
        "policy_exclusions": ["Cosmetic Surgery"],
        "prior_approved_claims_minor": 0,
    }
    res = client.post("/api/v1/claims/evaluate", json=payload, headers=HEADERS)
    assert res.status_code == 200
    data = res.json()
    assert data["eligible_for_coverage"] is False
    assert data["recommended_settlement_minor"] == 0
    assert data["advisory_only"] is True
    assert len(data["reasons"]) >= 2


def test_claims_analytics_and_anomalies():
    now = datetime.now(timezone.utc)
    payload = {
        "claims": [
            {
                "claim_number": "CLM-1",
                "product_type": "HEALTH",
                "status": "SETTLED",
                "claimed_amount_minor": 100000,
                "approved_amount_minor": 90000,
                "created_at": (now - timedelta(hours=24)).isoformat(),
                "settled_at": now.isoformat(),
                "incident_date": (now - timedelta(days=30)).isoformat(),
                "policy_effective_date": (now - timedelta(days=120)).isoformat(),
            },
            {
                "claim_number": "CLM-2",
                "product_type": "VEHICLE",
                "status": "UNDER_REVIEW",
                "claimed_amount_minor": 1500000,
                "approved_amount_minor": None,
                "created_at": now.isoformat(),
                "settled_at": None,
                "incident_date": (now - timedelta(days=2)).isoformat(),
                "policy_effective_date": (now - timedelta(days=4)).isoformat(),
            },
        ]
    }
    res = client.post("/api/v1/analytics/claims", json=payload, headers=HEADERS)
    assert res.status_code == 200
    data = res.json()
    assert data["total_claims"] == 2
    assert len(data["anomalies"]) == 1
    assert data["anomalies"][0]["claim_number"] == "CLM-2"


def test_correctness_and_performance_benchmark():
    payload = {
        "product_code": "HOM-PLUS",
        "product_type": "HOME",
        "base_rate_minor": 60000,
        "coverage_amount_minor": 30000000,
        "deductible_minor": 150000,
        "applicant_age": 40,
        "risk_tier": "LOW",
        "term_months": 12,
        "effective_date": date.today().isoformat(),
    }
    start = time.perf_counter()
    for _ in range(50):
        res = client.post("/api/v1/premium/calculate", json=payload, headers=HEADERS)
        assert res.status_code == 200
    elapsed_ms = (time.perf_counter() - start) * 1000
    assert elapsed_ms < 2000
