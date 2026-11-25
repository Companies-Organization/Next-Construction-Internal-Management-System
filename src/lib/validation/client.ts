import { z } from 'zod';
import { CLIENT_ORIGINS, CLIENT_STATUSES, CLIENT_TYPES } from '@/lib/clients';
import { COUNTRY_CODES, SRI_LANKA } from '@/lib/countries';
import { normalizeNic, parseNic } from '@/lib/nic';
import { DISTRICTS, isDistrictInProvince, PROVINCES } from '@/lib/sri-lanka';
import {
  emailListSchema,
  NAME_RE,
  nameField,
  optionalText,
  phoneListSchema,
  requiredText,
} from './common';

const optionalCity = optionalText(80).refine((v) => !v || NAME_RE.test(v), 'Use letters only');

const clientFields = {
  clientType: z.enum(CLIENT_TYPES),
  companyName: optionalText(150),
  businessRegNo: optionalText(40),
  firstName: nameField(80, 'Enter the first name'),
  lastName: nameField(80, 'Enter the last name'),
  contactDesignation: optionalText(80),

  origin: z.enum(CLIENT_ORIGINS),
  countryCode: z.enum(COUNTRY_CODES as [string, ...string[]], 'Choose the country'),
  nic: optionalText(14),
  passportNo: optionalText(20).transform((v) => (v ? v.replace(/\s+/g, '').toUpperCase() : null)),

  phones: phoneListSchema,
  emails: emailListSchema,

  addressLine: requiredText(255, 'Enter the address'),
  city: optionalCity,
  district: z
    .union([z.literal(''), z.enum(DISTRICTS)])
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  province: z
    .union([z.literal(''), z.enum(PROVINCES)])
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),

  status: z.enum(CLIENT_STATUSES),
  notes: optionalText(2000),
};

type Fields = z.infer<z.ZodObject<typeof clientFields>>;

function rules(v: Fields, ctx: z.RefinementCtx): void {
  const add = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });

  if (v.clientType === 'COMPANY' && !v.companyName) add('companyName', 'Enter the company name');

  if (v.origin === 'LOCAL') {
    if (v.clientType === 'INDIVIDUAL' && !v.nic) add('nic', 'Enter the NIC number');
    if (v.nic && !parseNic(v.nic))
      add('nic', 'Enter a valid NIC (e.g. 853400937V or 198534000937)');
    if (!v.province) add('province', 'Choose the province');
    if (!v.district) add('district', 'Choose the district');
    else if (v.province && !isDistrictInProvince(v.district, v.province)) {
      add('district', `${v.district} is not in ${v.province} Province`);
    }
    if (!v.city) add('city', 'Enter the city');
  } else {
    if (v.countryCode === SRI_LANKA)
      add('countryCode', 'Choose the client’s country (not Sri Lanka)');
    if (v.clientType === 'INDIVIDUAL' && !v.passportNo)
      add('passportNo', 'Enter the passport number');
    if (v.passportNo && !/^[A-Z0-9]{5,20}$/.test(v.passportNo))
      add('passportNo', 'Letters and numbers only (5–20)');
  }
}

/** Keeps only the fields that apply to this kind of client, so stale values never get saved. */
function tidy<T extends Fields>(v: T): T {
  const local = v.origin === 'LOCAL';
  return {
    ...v,
    companyName: v.clientType === 'COMPANY' ? v.companyName : null,
    businessRegNo: v.clientType === 'COMPANY' ? v.businessRegNo : null,
    contactDesignation: v.clientType === 'COMPANY' ? v.contactDesignation : null,
    countryCode: local ? SRI_LANKA : v.countryCode,
    nic: local && v.nic ? normalizeNic(v.nic) : null,
    passportNo: local ? null : v.passportNo,
    province: local ? v.province : null,
    district: local ? v.district : null,
  };
}

export const clientSchema = z.object(clientFields).superRefine(rules).transform(tidy);
export type ClientInput = z.input<typeof clientSchema>;
export type ClientData = z.output<typeof clientSchema>;

export const updateClientSchema = z
  .object({ id: z.uuid(), ...clientFields })
  .superRefine(rules)
  .transform(tidy);
export type UpdateClientInput = z.input<typeof updateClientSchema>;
