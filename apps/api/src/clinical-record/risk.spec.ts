import { ageOn, assessRisk, curb65Assessment, curb65Score, findriscCategory, findriscPercent, findriscPoints, parseBloodPressure, qriskCategory, qriskPercent } from './risk';

const baseQrisk = {
  age: 55,
  isMale: true,
  ethnicity: 'White',
  townsend: 0,
  smoker: false,
  diabetesType1: false,
  diabetesType2: false,
  familyHistoryCvd: false,
  chronicKidneyDisease: false,
  atrialFibrillation: false,
  bpTreatment: false,
  rheumatoidArthritis: false,
  systolicBp: 130,
  cholesterolHdlRatio: 4,
  bmi: 26,
};

const emptyHistory = {
  bmi: null,
  bloodPressure: null,
  ethnicity: null,
  smokingStatus: null,
  totalCholesterol: null,
  hdlCholesterol: null,
  diabetesType: null,
  familyCvdHistory: null,
  onBpMedication: null,
  waistCm: null,
  physicalActivity: null,
  eatsVegetablesDaily: null,
  highBloodGlucoseHx: null,
  familyDiabetesHistory: null,
  confusion: null,
  respiratoryRate: null,
  bloodUreaMmolPerL: null,
};

describe('cardiovascular (QRISK3-style, ported from the Blazor app)', () => {
  it('at the centring values equals 1 − baseline survival', () => {
    expect(qriskPercent(baseQrisk)).toBeCloseTo((1 - 0.977268040180206) * 100, 6);
    expect(qriskPercent({ ...baseQrisk, isMale: false })).toBeCloseTo((1 - 0.988876402378082) * 100, 6);
  });

  it('rises with smoking, Pakistani ethnicity and age', () => {
    const base = qriskPercent(baseQrisk);
    expect(qriskPercent({ ...baseQrisk, smoker: true })).toBeGreaterThan(base);
    expect(qriskPercent({ ...baseQrisk, ethnicity: 'Pakistani' })).toBeGreaterThan(base);
    expect(qriskPercent({ ...baseQrisk, age: 70 })).toBeGreaterThan(base);
  });

  it('categories match the original thresholds', () => {
    expect(qriskCategory(9.9)).toBe('Low Risk');
    expect(qriskCategory(10)).toBe('Moderate Risk');
    expect(qriskCategory(20)).toBe('High Risk');
  });
});

describe('FINDRISC', () => {
  const lowRisk = { age: 30, bmi: 22, waistCm: 80, dailyActivity: true, vegetablesDaily: true, bpMedication: false, highGlucoseHistory: false, familyHistoryDiabetes: false, isFemale: false };

  it('scores each factor per the official table', () => {
    expect(findriscPoints(lowRisk)).toBe(0);
    expect(findriscPoints({ ...lowRisk, age: 50 })).toBe(2);
    expect(findriscPoints({ ...lowRisk, bmi: 31 })).toBe(3);
    expect(findriscPoints({ ...lowRisk, waistCm: 100 })).toBe(3);
    expect(findriscPoints({ ...lowRisk, highGlucoseHistory: true, familyHistoryDiabetes: true })).toBe(10);
  });

  it('uses female waist thresholds for women (fixed from the original)', () => {
    expect(findriscPoints({ ...lowRisk, waistCm: 85, isFemale: false })).toBe(0);
    expect(findriscPoints({ ...lowRisk, waistCm: 85, isFemale: true })).toBe(3);
  });

  it('maps points to risk and category', () => {
    expect([6, 7, 12, 15, 21].map(findriscPercent)).toEqual([1, 4, 17, 33, 50]);
    expect(findriscCategory(13)).toBe('Moderate Risk');
  });
});

describe('CURB-65', () => {
  it('one point per criterion', () => {
    expect(curb65Score({ age: 40, confusion: false, ureaMmolL: 5, respiratoryRate: 18, systolicBp: 120, diastolicBp: 80 })).toBe(0);
    expect(curb65Score({ age: 70, confusion: true, ureaMmolL: 8, respiratoryRate: 32, systolicBp: 85, diastolicBp: 55 })).toBe(5);
  });

  it('recommends care by score', () => {
    expect(curb65Assessment(1).category).toBe('Low Risk');
    expect(curb65Assessment(2).recommendation).toContain('hospital admission');
    expect(curb65Assessment(4).category).toBe('High Risk');
  });
});

describe('assessRisk from a history entry', () => {
  it('fills missing values with the original defaults and says so', () => {
    const r = assessRisk(emptyHistory, { age: null, gender: 'FEMALE' });
    expect(r.assumptions.length).toBeGreaterThanOrEqual(5);
    expect(r.pneumonia.score).toBe(0);
  });

  it('counts "Heavy smoker" as smoking (fixed from the original)', () => {
    const non = assessRisk({ ...emptyHistory, smokingStatus: 'Non-smoker' }, { age: 55, gender: 'MALE' });
    const heavy = assessRisk({ ...emptyHistory, smokingStatus: 'Heavy smoker' }, { age: 55, gender: 'MALE' });
    expect(heavy.cardiovascular.riskPct).toBeGreaterThan(non.cardiovascular.riskPct);
  });

  it('parses blood pressure and ages', () => {
    expect(parseBloodPressure('135/85')).toEqual({ systolic: 135, diastolic: 85, parsed: true });
    expect(parseBloodPressure('high').parsed).toBe(false);
    expect(ageOn('1990-06-15', new Date('2026-06-14T00:00:00Z'))).toBe(35);
    expect(ageOn('1990-06-15', new Date('2026-06-15T00:00:00Z'))).toBe(36);
  });
});
