/**
 * Sri Lankan NIC numbers.
 *  - Old: 9 digits + V/X, e.g. 853400937V  → YY DDD SSSS C
 *  - New: 12 digits,     e.g. 198534000937 → YYYY DDD SSSS C
 * DDD is the day of the year (+500 for women). The NIC calendar always counts
 * Feb 29 (day 60), even in non-leap years.
 */
export type Gender = 'MALE' | 'FEMALE';

export interface NicInfo {
  /** Normalised: upper-case, no spaces. */
  nic: string;
  format: 'OLD' | 'NEW';
  /** YYYY-MM-DD */
  dateOfBirth: string;
  gender: Gender;
}

const OLD_RE = /^(\d{2})(\d{3})(\d{4})[VX]$/;
const NEW_RE = /^(\d{4})(\d{3})(\d{5})$/;

export function normalizeNic(input: string): string {
  return input.replace(/\s+/g, '').toUpperCase();
}

function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** Returns details for a valid NIC, or null if it is not a valid number. */
export function parseNic(input: string, today: Date = new Date()): NicInfo | null {
  const nic = normalizeNic(input);
  let year: number;
  let dayCode: number;
  let format: NicInfo['format'];

  const oldM = OLD_RE.exec(nic);
  const newM = NEW_RE.exec(nic);
  if (oldM) {
    year = 1900 + Number(oldM[1]);
    dayCode = Number(oldM[2]);
    format = 'OLD';
  } else if (newM) {
    year = Number(newM[1]);
    dayCode = Number(newM[2]);
    format = 'NEW';
  } else {
    return null;
  }

  const gender: Gender = dayCode > 500 ? 'FEMALE' : 'MALE';
  const day = dayCode > 500 ? dayCode - 500 : dayCode;
  if (day < 1 || day > 366) return null;
  // The NIC calendar always has a Feb 29 (day 60). In non-leap years that day
  // cannot occur, and every later day is one ahead of the real day of the year.
  const leap = isLeap(year);
  if (!leap && day === 60) return null;
  const offset = !leap && day > 60 ? day - 2 : day - 1;
  const dob = new Date(Date.UTC(year, 0, 1 + offset));
  if (dob.getUTCFullYear() !== year || dob > today || year < 1900) return null;
  const month = dob.getUTCMonth();
  const dom = dob.getUTCDate();

  const mm = String(month + 1).padStart(2, '0');
  const dd = String(dom).padStart(2, '0');
  return { nic, format, dateOfBirth: `${year}-${mm}-${dd}`, gender };
}

/** Whole years between a YYYY-MM-DD birth date and today. */
export function ageOn(dateOfBirth: string, today: Date = new Date()): number {
  const [y, m, d] = dateOfBirth.split('-').map(Number) as [number, number, number];
  let age = today.getFullYear() - y;
  const beforeBirthday =
    today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}
