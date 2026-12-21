import { z } from 'zod';

export enum UserRole {
  POLICYHOLDER = 'POLICYHOLDER',
  AGENT = 'AGENT',
  UNDERWRITER = 'UNDERWRITER',
  CLAIMS_OFFICER = 'CLAIMS_OFFICER',
  FINANCE_OFFICER = 'FINANCE_OFFICER',
  ADMIN = 'ADMIN',
}

export enum PolicyStatus {
  DRAFT = 'DRAFT',
  PENDING_REVIEW = 'PENDING_REVIEW',
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  RENEWED = 'RENEWED',
  CANCELLED = 'CANCELLED',
}

export enum QuoteStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
  ACCEPTED = 'ACCEPTED',
}

export enum ClaimStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  COMPLETENESS_CHECK = 'COMPLETENESS_CHECK',
  ASSIGNED = 'ASSIGNED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  ASSESSMENT = 'ASSESSMENT',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  APPEALED = 'APPEALED',
  SETTLEMENT_PENDING = 'SETTLEMENT_PENDING',
  SETTLED = 'SETTLED',
}

export enum SettlementStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export enum DocumentStatus {
  PENDING_SCAN = 'PENDING_SCAN',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
}

export enum ProductType {
  HEALTH = 'HEALTH',
  VEHICLE = 'VEHICLE',
  HOME = 'HOME',
  LIFE = 'LIFE',
  TRAVEL = 'TRAVEL',
}

export const ALLOWED_CLAIM_TRANSITIONS: Record<ClaimStatus, ClaimStatus[]> = {
  [ClaimStatus.DRAFT]: [ClaimStatus.SUBMITTED],
  [ClaimStatus.SUBMITTED]: [ClaimStatus.COMPLETENESS_CHECK, ClaimStatus.REJECTED],
  [ClaimStatus.COMPLETENESS_CHECK]: [ClaimStatus.ASSIGNED, ClaimStatus.REJECTED],
  [ClaimStatus.ASSIGNED]: [ClaimStatus.UNDER_REVIEW],
  [ClaimStatus.UNDER_REVIEW]: [ClaimStatus.ASSESSMENT, ClaimStatus.REJECTED],
  [ClaimStatus.ASSESSMENT]: [ClaimStatus.APPROVED, ClaimStatus.REJECTED],
  [ClaimStatus.APPROVED]: [ClaimStatus.SETTLEMENT_PENDING],
  [ClaimStatus.REJECTED]: [ClaimStatus.APPEALED],
  [ClaimStatus.APPEALED]: [ClaimStatus.UNDER_REVIEW, ClaimStatus.APPROVED, ClaimStatus.REJECTED],
  [ClaimStatus.SETTLEMENT_PENDING]: [ClaimStatus.SETTLED],
  [ClaimStatus.SETTLED]: [],
};

export function isValidClaimTransition(from: ClaimStatus, to: ClaimStatus): boolean {
  return ALLOWED_CLAIM_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Money helpers using integer minor units (cents) to avoid floating-point errors.
 */
export function toMinorUnits(amountMajor: number | string): number {
  const num = typeof amountMajor === 'string' ? Number(amountMajor) : amountMajor;
  if (!Number.isFinite(num)) {
    throw new Error('Invalid monetary amount');
  }
  return Math.round(num * 100);
}

export function fromMinorUnits(amountMinor: number): string {
  return (amountMinor / 100).toFixed(2);
}

export function formatCurrency(amountMinor: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(amountMinor / 100);
}

// Shared Zod Schemas
export const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const registerSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
  firstName: z.string().min(1, 'First name is required').max(80),
  lastName: z.string().min(1, 'Last name is required').max(80),
  phone: z.string().min(7).max(20).optional(),
});

export const createQuoteSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  coverageId: z.string().min(1, 'Coverage is required'),
  customerId: z.string().optional(),
  effectiveDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  termMonths: z.number().int().min(1).max(60).default(12),
  applicantAge: z.number().int().min(18).max(100),
  riskTier: z.enum(['LOW', 'STANDARD', 'HIGH']).default('STANDARD'),
  coverageAmountMinor: z.number().int().positive(),
  deductibleMinor: z.number().int().nonnegative(),
  notes: z.string().max(1000).optional(),
});

export const createClaimSchema = z.object({
  policyId: z.string().min(1, 'Policy is required'),
  incidentDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  category: z.string().min(2).max(100),
  description: z.string().min(10, 'Please provide at least 10 characters').max(3000),
  claimedAmountMinor: z.number().int().positive('Claimed amount must be positive'),
});

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    requestId?: string;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}
