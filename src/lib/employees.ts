/** Employee enums and labels, shared by the UI and the server. */
export const GENDERS = ['MALE', 'FEMALE'] as const;
export type Gender = (typeof GENDERS)[number];

export const SKILL_LEVELS = ['SKILLED', 'SEMI_SKILLED', 'UNSKILLED'] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const EMPLOYMENT_TYPES = ['DAILY_WAGE', 'MONTHLY', 'CONTRACT'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const EMPLOYEE_STATUSES = ['ACTIVE', 'INACTIVE', 'LEFT'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const MIN_EMPLOYEE_AGE = 18;
export const EMPLOYEE_NO_PREFIX = 'EMP';

export function formatEmployeeNo(n: number): string {
  return `${EMPLOYEE_NO_PREFIX}-${String(n).padStart(4, '0')}`;
}

/** Default employee types created by the seed. Admin can add, rename or archive later. */
export const DEFAULT_EMPLOYEE_TYPES = [
  'Mason',
  'Carpenter',
  'Tile Layer',
  'Painter',
  'Electrician',
  'Plumber',
  'Welder',
  'Steel Fixer',
  'Helper / Labourer',
  'Machine Operator',
  'Driver',
  'Site Supervisor',
  'Engineer',
  'Office Staff',
] as const;
