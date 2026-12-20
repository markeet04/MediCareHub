/**
 * Phone and CNIC helpers. Phones are stored in E.164 (`+923001234567`).
 * Pakistani local formats (`0300-1234567`, `3001234567`, `923001234567`) are accepted.
 */

const E164 = /^\+[1-9]\d{9,14}$/;
const PK_MOBILE = /^\+923\d{9}$/;

export function normalizePhone(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const hasPlus = raw.startsWith('+');
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  if (hasPlus) return E164.test(`+${digits}`) ? `+${digits}` : null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('03') && digits.length === 11) digits = `92${digits.slice(1)}`;
  else if (digits.startsWith('3') && digits.length === 10) digits = `92${digits}`;

  const candidate = `+${digits}`;
  return E164.test(candidate) ? candidate : null;
}

export function isPakistaniMobile(e164: string): boolean {
  return PK_MOBILE.test(e164);
}

/** `+923001234567` → `0300-1234567`; other numbers are returned unchanged. */
export function formatPhone(e164: string): string {
  if (isPakistaniMobile(e164)) {
    const local = `0${e164.slice(3)}`;
    return `${local.slice(0, 4)}-${local.slice(4)}`;
  }
  return e164;
}

/** `+923001234567` → `0300-***4567` for screens visible to the public. */
export function maskPhone(e164: string): string {
  const formatted = formatPhone(e164);
  return formatted.replace(/\d(?=\d{4})/g, (d, i: number) => (i < 5 ? d : '*'));
}

const CNIC = /^\d{5}-\d{7}-\d$/;

/** Accepts `3520212345671` or `35202-1234567-1`; returns the dashed form or null. */
export function normalizeCnic(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  if (digits.length !== 13) return null;
  const dashed = `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
  return CNIC.test(dashed) ? dashed : null;
}
