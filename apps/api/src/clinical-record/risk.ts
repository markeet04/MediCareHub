/**
 * Risk calculators ported from the Blazor HMS (Helpers.cs + RiskCalculator.cs).
 * Same coefficients, thresholds and defaults; pure functions so they are unit-tested.
 *
 * These are screening estimates, not the licensed QRISK3 algorithm: the
 * cardiovascular model uses approximate published coefficients, as the
 * original did. Two mapping bugs of the original are fixed and marked below.
 */

// ───────────── QRISK3-style 10-year cardiovascular risk ─────────────

const BASE_SURVIVAL = { male: 0.977268040180206, female: 0.988876402378082 };

const ETHNICITY: Record<string, [male: number, female: number]> = {
  indian: [0.4498674, 0.3835521],
  pakistani: [0.7877854, 0.5432419],
  bangladeshi: [0.3840996, 0.8009063],
  'other asian': [0.3543645, 0.1682606],
  'black caribbean': [0.230659, -0.0417948],
  'black african': [-0.0551322, -0.2779804],
  chinese: [0.1068192, -0.233915],
  'other ethnic group': [0.2519657, 0.0431053],
};

export interface QriskInput {
  age: number;
  isMale: boolean;
  ethnicity: string;
  townsend: number;
  smoker: boolean;
  diabetesType1: boolean;
  diabetesType2: boolean;
  familyHistoryCvd: boolean;
  chronicKidneyDisease: boolean;
  atrialFibrillation: boolean;
  bpTreatment: boolean;
  rheumatoidArthritis: boolean;
  systolicBp: number;
  cholesterolHdlRatio: number;
  bmi: number;
}

export function qriskPercent(i: QriskInput): number {
  const age = Math.max(25, Math.min(84, i.age));
  const a = age - 55;
  const t = i.townsend;
  const sbp = i.systolicBp - 130;
  const chol = i.cholesterolHdlRatio - 4;
  const bmi = i.bmi - 26;
  const b = (x: boolean) => (x ? 1 : 0);
  const eth = ETHNICITY[i.ethnicity.toLowerCase()]?.[i.isMale ? 0 : 1] ?? 0;

  const logHazard = i.isMale
    ? a * 0.0443318 + a ** 2 * 0.0000361 + eth + t * 0.0331538 + b(i.smoker) * 0.5316107 + b(i.diabetesType1) * 0.9454348 +
      b(i.diabetesType2) * 0.4663267 + b(i.familyHistoryCvd) * 0.5470602 + b(i.chronicKidneyDisease) * 0.6186864 +
      b(i.atrialFibrillation) * 0.8398877 + b(i.bpTreatment) * 0.1933779 + b(i.rheumatoidArthritis) * 0.3111209 +
      sbp * 0.0096317 + chol * 0.1684397 + bmi * 0.0073716 + bmi ** 2 * 0.0004077
    : a * 0.0730874 + a ** 2 * -0.0000328 + eth + t * 0.0269191 + b(i.smoker) * 0.7034061 + b(i.diabetesType1) * 1.2343425 +
      b(i.diabetesType2) * 0.6968926 + b(i.familyHistoryCvd) * 0.4387883 + b(i.chronicKidneyDisease) * 0.4907757 +
      b(i.atrialFibrillation) * 1.2785425 + b(i.bpTreatment) * 0.1540293 + b(i.rheumatoidArthritis) * 0.2579415 +
      sbp * 0.0127586 + chol * 0.1530949 + bmi * -0.0018971 + bmi ** 2 * 0.0009518;

  const survival = (i.isMale ? BASE_SURVIVAL.male : BASE_SURVIVAL.female) ** Math.exp(logHazard);
  return Math.max(0, Math.min(100, (1 - survival) * 100));
}

export const qriskCategory = (pct: number) => (pct < 10 ? 'Low Risk' : pct < 20 ? 'Moderate Risk' : 'High Risk');

// ───────────── FINDRISC 10-year type 2 diabetes risk ─────────────

export interface FindriscInput {
  age: number;
  bmi: number;
  waistCm: number;
  dailyActivity: boolean;
  vegetablesDaily: boolean;
  bpMedication: boolean;
  highGlucoseHistory: boolean;
  familyHistoryDiabetes: boolean;
  isFemale: boolean;
}

export function findriscPoints(i: FindriscInput): number {
  let p = 0;
  if (i.age >= 45 && i.age <= 54) p += 2;
  else if (i.age >= 55 && i.age <= 64) p += 3;
  else if (i.age >= 65) p += 4;

  if (i.bmi >= 25 && i.bmi < 30) p += 1;
  else if (i.bmi >= 30) p += 3;

  const [lower, upper] = i.isFemale ? [80, 88] : [94, 102];
  if (i.waistCm >= lower && i.waistCm <= upper) p += 3;
  else if (i.waistCm > upper) p += 4;

  if (!i.dailyActivity) p += 2;
  if (!i.vegetablesDaily) p += 1;
  if (i.bpMedication) p += 2;
  if (i.highGlucoseHistory) p += 5;
  if (i.familyHistoryDiabetes) p += 5; // boolean only: treated as parent/sibling, as in the original
  return Math.max(0, Math.min(26, p));
}

export const findriscPercent = (points: number) => (points <= 6 ? 1 : points <= 11 ? 4 : points <= 14 ? 17 : points <= 20 ? 33 : 50);

export const findriscCategory = (points: number) =>
  points <= 6 ? 'Low Risk' : points <= 11 ? 'Slightly Elevated Risk' : points <= 14 ? 'Moderate Risk' : points <= 20 ? 'High Risk' : 'Very High Risk';

// ───────────── CURB-65 pneumonia severity ─────────────

export interface Curb65Input {
  age: number;
  confusion: boolean;
  ureaMmolL: number;
  respiratoryRate: number;
  systolicBp: number;
  diastolicBp: number;
}

export function curb65Score(i: Curb65Input): number {
  let s = 0;
  if (i.confusion) s++;
  if (i.ureaMmolL > 7) s++;
  if (i.respiratoryRate >= 30) s++;
  if (i.systolicBp < 90 || i.diastolicBp <= 60) s++;
  if (i.age >= 65) s++;
  return Math.max(0, Math.min(5, s));
}

const CURB65_MORTALITY = [0.7, 2.1, 9.2, 14.5, 40.0, 57.0];
export const curb65Mortality = (score: number) => CURB65_MORTALITY[score] ?? 0;

export function curb65Assessment(score: number): { category: string; recommendation: string } {
  if (score <= 1) return { category: 'Low Risk', recommendation: 'Consider home treatment' };
  if (score === 2) return { category: 'Moderate Risk', recommendation: 'Consider hospital admission or close outpatient monitoring' };
  return { category: 'High Risk', recommendation: 'Urgent hospital admission – consider ICU referral' };
}

// ───────────── from a medical-history entry (RiskCalculator.cs) ─────────────

export interface HistoryForRisk {
  bmi: number | null;
  bloodPressure: string | null;
  ethnicity: string | null;
  smokingStatus: string | null;
  totalCholesterol: number | null;
  hdlCholesterol: number | null;
  diabetesType: string | null;
  familyCvdHistory: boolean | null;
  onBpMedication: boolean | null;
  waistCm: number | null;
  physicalActivity: boolean | null;
  eatsVegetablesDaily: boolean | null;
  highBloodGlucoseHx: boolean | null;
  familyDiabetesHistory: boolean | null;
  confusion: boolean | null;
  respiratoryRate: number | null;
  bloodUreaMmolPerL: number | null;
}

/** "120/80" → [120, 80]; defaults as in the original when missing or unreadable. */
export function parseBloodPressure(bp: string | null): { systolic: number; diastolic: number; parsed: boolean } {
  const m = bp?.match(/^\s*(\d{2,3})\s*\/\s*(\d{2,3})\s*$/);
  return m ? { systolic: Number(m[1]), diastolic: Number(m[2]), parsed: true } : { systolic: 120, diastolic: 80, parsed: false };
}

/** Age in completed years (the original subtracted birth years only). */
export function ageOn(dateOfBirth: string | null, today = new Date()): number | null {
  if (!dateOfBirth) return null;
  const [y, m, d] = dateOfBirth.split('-').map(Number) as [number, number, number];
  let age = today.getUTCFullYear() - y;
  if (today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d)) age--;
  return age;
}

export function assessRisk(h: HistoryForRisk, patient: { age: number | null; gender: 'MALE' | 'FEMALE' | 'OTHER' | null }) {
  const assumptions: string[] = [];
  const use = <T>(value: T | null, fallback: T, label: string): T => {
    if (value === null || value === undefined) {
      assumptions.push(label);
      return fallback;
    }
    return value;
  };

  const age = use(patient.age, 50, 'Age unknown — 50 assumed');
  const bp = parseBloodPressure(h.bloodPressure);
  if (!bp.parsed) assumptions.push('Blood pressure not recorded — 120/80 assumed');
  const bmi = use(h.bmi, 25, 'BMI not recorded — 25 assumed');
  const ratio = h.totalCholesterol !== null && h.hdlCholesterol ? h.totalCholesterol / h.hdlCholesterol : use<number>(null, 4, 'Cholesterol/HDL not recorded — 4.0 assumed');
  const diabetes = h.diabetesType?.toLowerCase() ?? '';
  // Fixed: the original only counted smokingStatus === "current", which the form never offers.
  const status = h.smokingStatus ?? '';
  const smoker = /^current/i.test(status) || (/\bsmoker\b/i.test(status) && !/^(non|ex)-/i.test(status));

  const cvd = qriskPercent({
    age,
    isMale: patient.gender === 'MALE',
    ethnicity: h.ethnicity ?? 'White',
    townsend: 0,
    smoker,
    diabetesType1: diabetes === 'type1',
    diabetesType2: diabetes === 'type2',
    familyHistoryCvd: h.familyCvdHistory ?? false,
    chronicKidneyDisease: false,
    atrialFibrillation: false,
    bpTreatment: h.onBpMedication ?? false,
    rheumatoidArthritis: false,
    systolicBp: bp.systolic,
    cholesterolHdlRatio: ratio,
    bmi,
  });

  const points = findriscPoints({
    age,
    bmi,
    waistCm: use(h.waistCm, 85, 'Waist not recorded — 85 cm assumed'),
    dailyActivity: h.physicalActivity ?? true,
    vegetablesDaily: h.eatsVegetablesDaily ?? true,
    bpMedication: h.onBpMedication ?? false,
    highGlucoseHistory: h.highBloodGlucoseHx ?? false,
    familyHistoryDiabetes: h.familyDiabetesHistory ?? false,
    // Fixed: the original never passed the sex, so women were scored on male waist thresholds.
    isFemale: patient.gender === 'FEMALE',
  });

  const score = curb65Score({
    age,
    confusion: h.confusion ?? false,
    ureaMmolL: use(h.bloodUreaMmolPerL, 5, 'Blood urea not recorded — 5.0 mmol/L assumed'),
    respiratoryRate: use(h.respiratoryRate, 18, 'Respiratory rate not recorded — 18/min assumed'),
    systolicBp: bp.systolic,
    diastolicBp: bp.diastolic,
  });

  return {
    cardiovascular: { riskPct: Math.round(cvd * 10) / 10, category: qriskCategory(cvd) },
    diabetes: { points, riskPct: findriscPercent(points), category: findriscCategory(points) },
    pneumonia: { score, mortalityPct: curb65Mortality(score), ...curb65Assessment(score) },
    assumptions,
  };
}
