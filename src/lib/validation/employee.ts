import { z } from 'zod';
import {
  EMPLOYEE_STATUSES,
  EMPLOYMENT_TYPES,
  MIN_EMPLOYEE_AGE,
  SKILL_LEVELS,
} from '@/lib/employees';
import { ageOn, normalizeNic, parseNic } from '@/lib/nic';
import { DISTRICTS, isDistrictInProvince, PROVINCES } from '@/lib/sri-lanka';
import {
  dateString,
  moneyString,
  NAME_RE,
  nameField,
  optionalDate,
  optionalMoney,
  optionalPhone,
  optionalText,
  phoneListSchema,
  requiredText,
  uuidOrNull,
} from './common';

const employeeFields = {
  firstName: nameField(80, 'Enter the first name'),
  lastName: nameField(80, 'Enter the last name'),
  nameWithInitials: optionalText(120),
  callingName: optionalText(60),
  nic: z
    .string()
    .trim()
    .min(1, 'Enter the NIC number')
    .refine((v) => parseNic(v) !== null, 'Enter a valid NIC (e.g. 853400937V or 198534000937)')
    .transform(normalizeNic),

  primaryTypeId: z.uuid('Choose the employee type'),
  skillIds: z.array(z.uuid()).max(10).default([]),
  skillLevel: z.enum(SKILL_LEVELS, 'Choose a skill level'),
  employmentType: z.enum(EMPLOYMENT_TYPES, 'Choose how they are employed'),
  payRate: moneyString.refine((v) => v !== '0.00', 'Enter the pay rate'),
  otHourlyRate: optionalMoney,
  joinDate: dateString,
  leftDate: optionalDate,
  status: z.enum(EMPLOYEE_STATUSES),
  doNotRehire: z.boolean().default(false),
  doNotRehireReason: optionalText(500),

  phones: phoneListSchema,
  addressLine: requiredText(255, 'Enter the address'),
  city: requiredText(80, 'Enter the city').regex(NAME_RE, 'Use letters only'),
  district: z.enum(DISTRICTS, 'Choose the district'),
  province: z.enum(PROVINCES, 'Choose the province'),

  emergencyContactName: optionalText(120),
  emergencyContactPhone: optionalPhone,
  emergencyContactRelationship: optionalText(40),

  bankName: optionalText(80),
  bankBranch: optionalText(80),
  bankAccountNo: optionalText(30).refine((v) => !v || /^\d{6,20}$/.test(v), 'Digits only (6–20)'),

  photoFileId: uuidOrNull,
  nicFrontFileId: uuidOrNull,
  nicBackFileId: uuidOrNull,
  notes: optionalText(2000),
};

type Fields = z.infer<z.ZodObject<typeof employeeFields>>;

function crossFieldRules(v: Fields, ctx: z.RefinementCtx): void {
  const nic = parseNic(v.nic);
  if (nic && ageOn(nic.dateOfBirth) < MIN_EMPLOYEE_AGE) {
    ctx.addIssue({
      code: 'custom',
      path: ['nic'],
      message: `Employees must be at least ${MIN_EMPLOYEE_AGE} years old`,
    });
  }
  if (!isDistrictInProvince(v.district, v.province)) {
    ctx.addIssue({
      code: 'custom',
      path: ['district'],
      message: `${v.district} is not in ${v.province} Province`,
    });
  }
  if (v.leftDate && v.leftDate < v.joinDate) {
    ctx.addIssue({ code: 'custom', path: ['leftDate'], message: 'Cannot be before the join date' });
  }
  if (v.status === 'LEFT' && !v.leftDate) {
    ctx.addIssue({ code: 'custom', path: ['leftDate'], message: 'Enter the date they left' });
  }
  if (v.doNotRehire && !v.doNotRehireReason) {
    ctx.addIssue({ code: 'custom', path: ['doNotRehireReason'], message: 'Give a reason' });
  }
  const hasBank = v.bankName || v.bankBranch || v.bankAccountNo;
  if (hasBank && !(v.bankName && v.bankAccountNo)) {
    ctx.addIssue({
      code: 'custom',
      path: [v.bankName ? 'bankAccountNo' : 'bankName'],
      message: 'Enter both the bank and the account number',
    });
  }
  if (
    (v.emergencyContactName && !v.emergencyContactPhone) ||
    (!v.emergencyContactName && v.emergencyContactPhone)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: [v.emergencyContactName ? 'emergencyContactPhone' : 'emergencyContactName'],
      message: 'Enter both the name and the phone number',
    });
  }
}

/** Extra skills never repeat the main type. */
const dropPrimaryFromSkills = <T extends Fields>(v: T): T => ({
  ...v,
  skillIds: [...new Set(v.skillIds)].filter((id) => id !== v.primaryTypeId),
});

export const employeeSchema = z
  .object(employeeFields)
  .superRefine(crossFieldRules)
  .transform(dropPrimaryFromSkills);
export type EmployeeInput = z.input<typeof employeeSchema>;
export type EmployeeData = z.output<typeof employeeSchema>;

export const updateEmployeeSchema = z
  .object({ id: z.uuid(), ...employeeFields })
  .superRefine(crossFieldRules)
  .transform(dropPrimaryFromSkills);
export type UpdateEmployeeInput = z.input<typeof updateEmployeeSchema>;

export const idSchema = z.object({ id: z.uuid() });
