from datetime import date, datetime
from decimal import Decimal
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


class RuleVersionInfo(BaseModel):
    version_tag: str = Field(..., examples=["v2026.1.0"])
    description: str


class PremiumCalculationRequest(BaseModel):
    product_code: str = Field(..., min_length=2, max_length=40)
    product_type: Literal["HEALTH", "VEHICLE", "HOME", "LIFE", "TRAVEL"]
    base_rate_minor: int = Field(..., gt=0)
    coverage_multiplier: Decimal = Field(default=Decimal("1.0000"), gt=0)
    coverage_amount_minor: int = Field(..., gt=0)
    deductible_minor: int = Field(..., ge=0)
    applicant_age: int = Field(..., ge=0, le=120)
    risk_tier: Literal["LOW", "STANDARD", "HIGH"] = "STANDARD"
    term_months: int = Field(default=12, ge=1, le=60)
    effective_date: date
    kyc_verified: bool = True
    rule_version: str = Field(default="v2026.1.0")
    min_coverage_minor: int = Field(default=100000, ge=0)
    max_coverage_minor: int = Field(default=100000000, gt=0)
    min_age: int = Field(default=18, ge=0)
    max_age: int = Field(default=85, le=120)

    @field_validator("effective_date")
    @classmethod
    def validate_effective_date(cls, v: date) -> date:
        # Allow today or future dates, or within 30 days for backdated sandbox quotes
        delta_days = (v - date.today()).days
        if delta_days < -30:
            raise ValueError("Effective date cannot be more than 30 days in the past")
        if delta_days > 365:
            raise ValueError("Effective date cannot be more than 365 days in the future")
        return v


class PremiumBreakdown(BaseModel):
    base_premium_minor: int
    coverage_charge_minor: int
    risk_adjustment_minor: int
    deductible_credit_minor: int
    tax_minor: int
    total_premium_minor: int
    monthly_equivalent_minor: int


class PremiumCalculationResponse(BaseModel):
    eligible: bool
    eligibility_reasons: List[str]
    breakdown: PremiumBreakdown
    deductible_minor: int
    coverage_limit_minor: int
    applied_rule_version: str
    explanation: str


class ClaimEvaluationRequest(BaseModel):
    claim_number: str
    policy_effective_date: date
    policy_expiry_date: date
    incident_date: date
    policy_status: str
    coverage_limit_minor: int = Field(..., gt=0)
    deductible_minor: int = Field(..., ge=0)
    claimed_amount_minor: int = Field(..., gt=0)
    claim_category: str
    policy_exclusions: List[str] = Field(default_factory=list)
    prior_approved_claims_minor: int = Field(default=0, ge=0)
    rule_version: str = Field(default="v2026.1.0")


class ClaimEvaluationResponse(BaseModel):
    eligible_for_coverage: bool
    reasons: List[str]
    remaining_coverage_minor: int
    deductible_applied_minor: int
    recommended_settlement_minor: int
    advisory_only: bool = True
    applied_rule_version: str
    explanation: str


class ClaimRecordInput(BaseModel):
    claim_number: str
    product_type: str
    status: str
    claimed_amount_minor: int = Field(..., ge=0)
    approved_amount_minor: Optional[int] = Field(default=None, ge=0)
    created_at: datetime
    settled_at: Optional[datetime] = None
    incident_date: datetime
    policy_effective_date: datetime


class ClaimsAnalyticsRequest(BaseModel):
    claims: List[ClaimRecordInput]


class AnomalyIndicator(BaseModel):
    claim_number: str
    risk_score: float
    severity: Literal["LOW", "MEDIUM", "HIGH"]
    reasons: List[str]
    advisory_notice: str = "Advisory only. Final decision must be made by authorized staff."


class ClaimsAnalyticsResponse(BaseModel):
    total_claims: int
    approval_rate_pct: float
    rejection_rate_pct: float
    avg_processing_hours: float
    total_claimed_minor: int
    total_settled_minor: int
    by_product: Dict[str, Dict[str, Any]]
    monthly_trends: List[Dict[str, Any]]
    anomalies: List[AnomalyIndicator]
    methodology_notes: List[str]
