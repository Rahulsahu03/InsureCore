import os
from fastapi import Depends, FastAPI, Header, HTTPException, status
from .analytics import compute_claims_analytics
from .engine import RULE_VERSIONS, calculate_premium, evaluate_claim
from .schemas import (
    ClaimEvaluationRequest,
    ClaimEvaluationResponse,
    ClaimsAnalyticsRequest,
    ClaimsAnalyticsResponse,
    PremiumCalculationRequest,
    PremiumCalculationResponse,
)

app = FastAPI(
    title="InsureCore Premium & Claims Analytics Engine",
    version="1.0.0",
    description="Python FastAPI service using Decimal precision for insurance rating, eligibility, and advisory claims analytics.",
)

EXPECTED_API_KEY = os.getenv("PYTHON_ENGINE_API_KEY", "insurecore_internal_engine_key_dev")


def verify_internal_key(x_internal_api_key: str | None = Header(default=None)) -> None:
    if x_internal_api_key != EXPECTED_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal service API key",
        )


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "insurecore-premium-analytics",
        "rule_versions": list(RULE_VERSIONS.keys()),
    }


@app.get("/api/v1/rules/versions", dependencies=[Depends(verify_internal_key)])
def list_rule_versions():
    return {
        "versions": [
            {"version_tag": k, "description": str(v["description"])}
            for k, v in RULE_VERSIONS.items()
        ]
    }


@app.post(
    "/api/v1/premium/calculate",
    response_model=PremiumCalculationResponse,
    dependencies=[Depends(verify_internal_key)],
)
def calculate_premium_endpoint(payload: PremiumCalculationRequest):
    return calculate_premium(payload)


@app.post(
    "/api/v1/claims/evaluate",
    response_model=ClaimEvaluationResponse,
    dependencies=[Depends(verify_internal_key)],
)
def evaluate_claim_endpoint(payload: ClaimEvaluationRequest):
    return evaluate_claim(payload)


@app.post(
    "/api/v1/analytics/claims",
    response_model=ClaimsAnalyticsResponse,
    dependencies=[Depends(verify_internal_key)],
)
def claims_analytics_endpoint(payload: ClaimsAnalyticsRequest):
    return compute_claims_analytics(payload)
