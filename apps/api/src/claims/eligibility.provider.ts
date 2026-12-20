import { Injectable } from '@nestjs/common';
import { HealthCardType } from '@prisma/client';
import type { EligibilityResult } from '@hp/shared';

export const ELIGIBILITY_PROVIDER = Symbol('ELIGIBILITY_PROVIDER');

export interface EligibilityQuery {
  cnic: string | null;
  cardType: HealthCardType;
  cardNumber: string | null;
}

/**
 * Health-card eligibility lookup. Swap the simulator for a real Sehat Sahulat
 * programme integration by implementing this interface (claims.module.ts).
 */
export interface EligibilityProviderPort {
  check(q: EligibilityQuery): Promise<EligibilityResult>;
}

/** First CNIC digit → province (NADRA convention). */
const PROVINCE_BY_DIGIT: Record<string, string> = {
  '1': 'KPK',
  '2': 'FATA',
  '3': 'Punjab',
  '4': 'Sindh',
  '5': 'Balochistan',
  '6': 'Islamabad',
  '7': 'Gilgit-Baltistan',
};

/**
 * Deterministic stand-in until an official API is available: the card's
 * province must match the CNIC's province, and a hash of the CNIC decides the
 * remaining yearly coverage (a small share are reported as exhausted).
 */
@Injectable()
export class SimulatedEligibilityProvider implements EligibilityProviderPort {
  async check(q: EligibilityQuery): Promise<EligibilityResult> {
    const result = (status: EligibilityResult['status'], note: string, remainingCoverage: number | null = null): EligibilityResult => ({
      status,
      note,
      remainingCoverage,
      source: 'SIMULATED',
    });

    if (q.cardType === HealthCardType.NONE) return result('NOT_ELIGIBLE', 'Patient has no health card.');
    if (!q.cnic) return result('UNKNOWN', 'CNIC is required to check Sehat card eligibility.');

    const province = PROVINCE_BY_DIGIT[q.cnic[0]!] ?? 'Unknown';
    const expected = q.cardType === HealthCardType.SEHAT_KPK ? 'KPK' : 'Punjab';
    if (province !== expected) {
      return result('NOT_ELIGIBLE', `CNIC is registered in ${province}; the ${expected} Sehat card does not cover this family.`);
    }

    const digits = q.cnic.replace(/\D/g, '');
    const hash = [...digits].reduce((h, d) => (h * 31 + Number(d)) % 1_000_003, 7);
    if (hash % 10 === 0) return result('NOT_ELIGIBLE', 'Yearly coverage for this family has been used up.', 0);
    const remaining = 1_000_000 - (hash % 60) * 10_000;
    return result('ELIGIBLE', `Family covered under the ${expected} Sehat card programme.`, remaining);
  }
}
