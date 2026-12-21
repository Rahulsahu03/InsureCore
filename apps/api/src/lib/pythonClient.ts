import { env } from '../config/env';
import { logger } from './logger';

export interface PythonPremiumInput {
  product_code: string;
  product_type: 'HEALTH' | 'VEHICLE' | 'HOME' | 'LIFE' | 'TRAVEL';
  base_rate_minor: number;
  coverage_multiplier: string;
  coverage_amount_minor: number;
  deductible_minor: number;
  applicant_age: number;
  risk_tier: 'LOW' | 'STANDARD' | 'HIGH';
  term_months: number;
  effective_date: string;
  kyc_verified: boolean;
  rule_version: string;
  min_coverage_minor: number;
  max_coverage_minor: number;
  min_age: number;
  max_age: number;
}

export interface PythonPremiumResult {
  eligible: boolean;
  eligibility_reasons: string[];
  breakdown: {
    base_premium_minor: number;
    coverage_charge_minor: number;
    risk_adjustment_minor: number;
    deductible_credit_minor: number;
    tax_minor: number;
    total_premium_minor: number;
    monthly_equivalent_minor: number;
  };
  deductible_minor: number;
  coverage_limit_minor: number;
  applied_rule_version: string;
  explanation: string;
}

async function callPython<T>(path: string, body?: unknown, method = 'POST'): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.pythonEngineTimeoutMs);
  const baseUrl = process.env.PYTHON_ENGINE_URL || env.pythonEngineUrl;
  const targetUrl = new URL(path.replace(/^\//, ''), baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);

  try {
    const res = await fetch(targetUrl, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-internal-api-key': env.pythonEngineApiKey,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Python engine HTTP ${res.status}: ${text}`);
    }

    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function calculatePremiumWithEngine(
  input: PythonPremiumInput,
): Promise<PythonPremiumResult> {
  try {
    return await callPython<PythonPremiumResult>('/api/v1/premium/calculate', input);
  } catch (err) {
    logger.warn('Python premium engine unreachable; using deterministic integer fallback', {
      error: err instanceof Error ? err.message : 'unknown',
    });

    // Deterministic fallback in integer minor units (no floating point)
    const reasons: string[] = [];
    if (input.applicant_age < input.min_age || input.applicant_age > input.max_age) {
      reasons.push(`Applicant age ${input.applicant_age} outside [${input.min_age}, ${input.max_age}]`);
    }
    if (
      input.coverage_amount_minor < input.min_coverage_minor ||
      input.coverage_amount_minor > input.max_coverage_minor
    ) {
      reasons.push('Requested coverage outside product bounds');
    }
    if (input.deductible_minor >= input.coverage_amount_minor) {
      reasons.push('Deductible must be less than coverage limit');
    }

    const baseMinor = Math.round((input.base_rate_minor * input.term_months) / 12);
    const covMinor = Math.round(
      ((input.coverage_amount_minor / 100000) * 325 * input.term_months) / 12,
    );
    const riskPct = input.risk_tier === 'LOW' ? -15 : input.risk_tier === 'HIGH' ? 35 : 0;
    const riskMinor = Math.round(((baseMinor + covMinor) * riskPct) / 100);
    const subtotal = baseMinor + covMinor + riskMinor;
    const creditMinor = Math.min(
      Math.round((input.deductible_minor * 12) / 100),
      Math.round(subtotal * 0.25),
    );
    const taxable = Math.max(0, subtotal - creditMinor);
    const taxMinor = Math.round(taxable * 0.08);
    const totalMinor = Math.max(100, taxable + taxMinor);

    return {
      eligible: reasons.length === 0,
      eligibility_reasons: reasons,
      breakdown: {
        base_premium_minor: baseMinor,
        coverage_charge_minor: covMinor,
        risk_adjustment_minor: riskMinor,
        deductible_credit_minor: creditMinor,
        tax_minor: taxMinor,
        total_premium_minor: totalMinor,
        monthly_equivalent_minor: Math.round(totalMinor / input.term_months),
      },
      deductible_minor: input.deductible_minor,
      coverage_limit_minor: input.coverage_amount_minor,
      applied_rule_version: input.rule_version,
      explanation: `Fallback calculation under ${input.rule_version} (Python service offline)`,
    };
  }
}

export async function evaluateClaimWithEngine(payload: Record<string, unknown>) {
  try {
    return await callPython('/api/v1/claims/evaluate', payload);
  } catch (err) {
    logger.warn('Python claim evaluation unreachable; returning advisory fallback', {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}

export async function getClaimsAnalyticsFromEngine(claims: unknown[]) {
  try {
    return await callPython('/api/v1/analytics/claims', { claims });
  } catch (err) {
    logger.warn('Python analytics unreachable; returning null for local aggregation', {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}
