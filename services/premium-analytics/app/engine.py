from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List, Tuple
from .schemas import (
    ClaimEvaluationRequest,
    ClaimEvaluationResponse,
    PremiumBreakdown,
    PremiumCalculationRequest,
    PremiumCalculationResponse,
)

RULE_VERSIONS: Dict[str, Dict[str, Decimal | str]] = {
    "v2026.1.0": {
        "description": "Standard 2026 actuarial rating & eligibility ruleset",
        "tax_rate": Decimal("0.0800"),
        "low_risk_factor": Decimal("0.8500"),
        "standard_risk_factor": Decimal("1.0000"),
        "high_risk_factor": Decimal("1.3500"),
        "deductible_credit_rate": Decimal("0.1200"),
        "coverage_rate_per_1000": Decimal("3.2500"),
    },
    "v2026.2.0": {
        "description": "Updated Q2 2026 rating ruleset with revised high-risk loading",
        "tax_rate": Decimal("0.0850"),
        "low_risk_factor": Decimal("0.8200"),
        "standard_risk_factor": Decimal("1.0000"),
        "high_risk_factor": Decimal("1.4200"),
        "deductible_credit_rate": Decimal("0.1500"),
        "coverage_rate_per_1000": Decimal("3.4000"),
    },
}


def _round_minor(value: Decimal) -> int:
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _age_factor(age: int, product_type: str) -> Decimal:
    if product_type in ("HEALTH", "LIFE"):
        if age < 30:
            return Decimal("0.9000")
        if age <= 45:
            return Decimal("1.0500")
        if age <= 60:
            return Decimal("1.2500")
        return Decimal("1.5500")
    if product_type == "VEHICLE":
        if age < 25:
            return Decimal("1.3000")
        if age <= 60:
            return Decimal("1.0000")
        return Decimal("1.1500")
    return Decimal("1.0000")


def evaluate_eligibility(req: PremiumCalculationRequest) -> Tuple[bool, List[str]]:
    reasons: List[str] = []

    if req.applicant_age < req.min_age:
        reasons.append(f"Applicant age {req.applicant_age} is below minimum {req.min_age}")
    if req.applicant_age > req.max_age:
        reasons.append(f"Applicant age {req.applicant_age} exceeds maximum {req.max_age}")
    if req.coverage_amount_minor < req.min_coverage_minor:
        reasons.append(
            f"Requested coverage {req.coverage_amount_minor} minor units is below minimum {req.min_coverage_minor}"
        )
    if req.coverage_amount_minor > req.max_coverage_minor:
        reasons.append(
            f"Requested coverage {req.coverage_amount_minor} minor units exceeds maximum {req.max_coverage_minor}"
        )
    if req.deductible_minor >= req.coverage_amount_minor:
        reasons.append("Deductible must be strictly less than coverage limit")
    if not req.kyc_verified:
        reasons.append("Customer identity verification (KYC) is required before quoting")
    if req.rule_version not in RULE_VERSIONS:
        reasons.append(f"Unknown rule version: {req.rule_version}")

    return (len(reasons) == 0, reasons)


def calculate_premium(req: PremiumCalculationRequest) -> PremiumCalculationResponse:
    eligible, reasons = evaluate_eligibility(req)
    rule_cfg = RULE_VERSIONS.get(req.rule_version, RULE_VERSIONS["v2026.1.0"])

    term_factor = Decimal(req.term_months) / Decimal("12")
    base_premium = Decimal(req.base_rate_minor) * term_factor

    # Coverage charge based on coverage amount in major units ($1,000 blocks)
    coverage_thousands = Decimal(req.coverage_amount_minor) / Decimal("100000")
    coverage_charge = (
        coverage_thousands
        * Decimal(rule_cfg["coverage_rate_per_1000"])
        * Decimal("100")
        * req.coverage_multiplier
        * term_factor
    )

    risk_map = {
        "LOW": Decimal(rule_cfg["low_risk_factor"]),
        "STANDARD": Decimal(rule_cfg["standard_risk_factor"]),
        "HIGH": Decimal(rule_cfg["high_risk_factor"]),
    }
    combined_factor = risk_map[req.risk_tier] * _age_factor(req.applicant_age, req.product_type)
    subtotal_before_risk = base_premium + coverage_charge
    risk_adjusted = subtotal_before_risk * combined_factor
    risk_adjustment = risk_adjusted - subtotal_before_risk

    # Deductible credit (capped at 25% of risk-adjusted subtotal)
    raw_credit = Decimal(req.deductible_minor) * Decimal(rule_cfg["deductible_credit_rate"]) * term_factor
    max_credit = risk_adjusted * Decimal("0.2500")
    deductible_credit = min(raw_credit, max_credit)

    taxable_amount = max(Decimal("0"), risk_adjusted - deductible_credit)
    tax = taxable_amount * Decimal(rule_cfg["tax_rate"])
    total_premium = taxable_amount + tax

    base_minor = _round_minor(base_premium)
    cov_minor = _round_minor(coverage_charge)
    risk_minor = _round_minor(risk_adjustment)
    credit_minor = _round_minor(deductible_credit)
    tax_minor = _round_minor(tax)
    total_minor = max(100, base_minor + cov_minor + risk_minor - credit_minor + tax_minor)
    monthly_minor = _round_minor(Decimal(total_minor) / Decimal(req.term_months))

    breakdown = PremiumBreakdown(
        base_premium_minor=base_minor,
        coverage_charge_minor=cov_minor,
        risk_adjustment_minor=risk_minor,
        deductible_credit_minor=credit_minor,
        tax_minor=tax_minor,
        total_premium_minor=total_minor,
        monthly_equivalent_minor=monthly_minor,
    )

    explanation = (
        f"Calculated under {req.rule_version} for {req.product_type} ({req.term_months}m, "
        f"tier={req.risk_tier}, age={req.applicant_age}). "
        f"Eligible={eligible}."
    )

    return PremiumCalculationResponse(
        eligible=eligible,
        eligibility_reasons=reasons,
        breakdown=breakdown,
        deductible_minor=req.deductible_minor,
        coverage_limit_minor=req.coverage_amount_minor,
        applied_rule_version=req.rule_version if req.rule_version in RULE_VERSIONS else "v2026.1.0",
        explanation=explanation,
    )


def evaluate_claim(req: ClaimEvaluationRequest) -> ClaimEvaluationResponse:
    reasons: List[str] = []

    if req.policy_status != "ACTIVE":
        reasons.append(f"Policy status is {req.policy_status}; must be ACTIVE on incident date")

    if req.incident_date < req.policy_effective_date or req.incident_date > req.policy_expiry_date:
        reasons.append(
            f"Incident date {req.incident_date} is outside policy coverage period "
            f"({req.policy_effective_date} to {req.policy_expiry_date})"
        )

    normalized_cat = req.claim_category.strip().lower()
    for excl in req.policy_exclusions:
        if excl.strip().lower() == normalized_cat or excl.strip().lower() in normalized_cat:
            reasons.append(f"Claim category '{req.claim_category}' matches policy exclusion '{excl}'")

    remaining_coverage = max(0, req.coverage_limit_minor - req.prior_approved_claims_minor)
    if remaining_coverage <= 0:
        reasons.append("Policy coverage limit has been exhausted by prior approved claims")

    eligible = len(reasons) == 0

    if not eligible:
        recommended = 0
        deductible_applied = 0
    else:
        capped_claim = min(req.claimed_amount_minor, remaining_coverage)
        deductible_applied = min(req.deductible_minor, capped_claim)
        recommended = max(0, capped_claim - deductible_applied)
        if recommended == 0:
            reasons.append("Claimed amount does not exceed policy deductible")

    explanation = (
        f"Advisory claim evaluation under {req.rule_version} for {req.claim_number}: "
        f"eligible={eligible}, remaining_coverage={remaining_coverage}, "
        f"deductible={deductible_applied}, recommended_settlement={recommended}."
    )

    return ClaimEvaluationResponse(
        eligible_for_coverage=eligible,
        reasons=reasons,
        remaining_coverage_minor=remaining_coverage,
        deductible_applied_minor=deductible_applied,
        recommended_settlement_minor=recommended,
        advisory_only=True,
        applied_rule_version=req.rule_version,
        explanation=explanation,
    )
