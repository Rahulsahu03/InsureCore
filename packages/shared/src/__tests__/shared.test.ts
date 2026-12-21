import { describe, it, expect } from 'vitest';
import {
  ClaimStatus,
  isValidClaimTransition,
  toMinorUnits,
  fromMinorUnits,
  formatCurrency,
} from '../index';

describe('Shared domain helpers', () => {
  it('converts minor units accurately without floating point drift', () => {
    expect(toMinorUnits('19.99')).toBe(1999);
    expect(toMinorUnits(100.5)).toBe(10050);
    expect(fromMinorUnits(1999)).toBe('19.99');
    expect(formatCurrency(250000)).toBe('$2,500.00');
  });

  it('enforces valid claim state transitions', () => {
    expect(isValidClaimTransition(ClaimStatus.DRAFT, ClaimStatus.SUBMITTED)).toBe(true);
    expect(isValidClaimTransition(ClaimStatus.APPROVED, ClaimStatus.SETTLEMENT_PENDING)).toBe(true);
    expect(isValidClaimTransition(ClaimStatus.SETTLED, ClaimStatus.APPROVED)).toBe(false);
    expect(isValidClaimTransition(ClaimStatus.DRAFT, ClaimStatus.SETTLED)).toBe(false);
  });
});
