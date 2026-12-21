from collections import defaultdict
from typing import Any, Dict, List
from .schemas import AnomalyIndicator, ClaimsAnalyticsRequest, ClaimsAnalyticsResponse


def compute_claims_analytics(req: ClaimsAnalyticsRequest) -> ClaimsAnalyticsResponse:
    claims = req.claims
    total = len(claims)

    if total == 0:
        return ClaimsAnalyticsResponse(
            total_claims=0,
            approval_rate_pct=0.0,
            rejection_rate_pct=0.0,
            avg_processing_hours=0.0,
            total_claimed_minor=0,
            total_settled_minor=0,
            by_product={},
            monthly_trends=[],
            anomalies=[],
            methodology_notes=[
                "All calculations use synthetic claim records.",
                "Anomaly indicators are advisory only and never trigger automatic rejections.",
            ],
        )

    approved_statuses = {"APPROVED", "SETTLEMENT_PENDING", "SETTLED"}
    rejected_statuses = {"REJECTED"}

    approved_count = sum(1 for c in claims if c.status in approved_statuses)
    rejected_count = sum(1 for c in claims if c.status in rejected_statuses)

    processing_hours: List[float] = []
    for c in claims:
        if c.settled_at is not None:
            diff = (c.settled_at - c.created_at).total_seconds() / 3600.0
            if diff >= 0:
                processing_hours.append(diff)

    avg_hours = round(sum(processing_hours) / len(processing_hours), 2) if processing_hours else 0.0
    total_claimed = sum(c.claimed_amount_minor for c in claims)
    total_settled = sum((c.approved_amount_minor or 0) for c in claims if c.status == "SETTLED")

    by_product: Dict[str, Dict[str, Any]] = {}
    product_groups = defaultdict(list)
    monthly_groups = defaultdict(lambda: {"count": 0, "claimed_minor": 0, "settled_minor": 0})

    for c in claims:
        product_groups[c.product_type].append(c)
        month_key = c.created_at.strftime("%Y-%m")
        monthly_groups[month_key]["count"] += 1
        monthly_groups[month_key]["claimed_minor"] += c.claimed_amount_minor
        if c.status == "SETTLED":
            monthly_groups[month_key]["settled_minor"] += c.approved_amount_minor or 0

    for ptype, items in product_groups.items():
        p_approved = sum(1 for i in items if i.status in approved_statuses)
        by_product[ptype] = {
            "count": len(items),
            "claimed_minor": sum(i.claimed_amount_minor for i in items),
            "approved_count": p_approved,
            "approval_rate_pct": round((p_approved / len(items)) * 100, 1),
        }

    monthly_trends = [
        {"month": k, **v} for k, v in sorted(monthly_groups.items(), key=lambda x: x[0])
    ]

    # Advisory anomaly detection (statistical & rule-based heuristics)
    avg_claim = total_claimed / total
    anomalies: List[AnomalyIndicator] = []
    for c in claims:
        reasons: List[str] = []
        score = 0.0

        days_since_effective = (c.incident_date - c.policy_effective_date).days
        if 0 <= days_since_effective <= 7:
            score += 0.40
            reasons.append(f"Incident occurred within {days_since_effective} days of policy inception")

        if avg_claim > 0 and c.claimed_amount_minor > avg_claim * 2.5:
            score += 0.45
            reasons.append("Claimed amount exceeds 2.5x portfolio average")

        if score >= 0.40:
            severity = "HIGH" if score >= 0.75 else ("MEDIUM" if score >= 0.45 else "LOW")
            anomalies.append(
                AnomalyIndicator(
                    claim_number=c.claim_number,
                    risk_score=round(min(score, 0.99), 2),
                    severity=severity,
                    reasons=reasons,
                )
            )

    return ClaimsAnalyticsResponse(
        total_claims=total,
        approval_rate_pct=round((approved_count / total) * 100, 1),
        rejection_rate_pct=round((rejected_count / total) * 100, 1),
        avg_processing_hours=avg_hours,
        total_claimed_minor=total_claimed,
        total_settled_minor=total_settled,
        by_product=by_product,
        monthly_trends=monthly_trends,
        anomalies=anomalies,
        methodology_notes=[
            "Monetary totals are aggregated in integer minor units (cents).",
            "Early-inception heuristic flags claims filed within 7 days of policy effective date.",
            "High-value heuristic flags claims exceeding 2.5x portfolio mean.",
            "All anomaly flags are advisory only; human claims officers make final decisions.",
        ],
    )
