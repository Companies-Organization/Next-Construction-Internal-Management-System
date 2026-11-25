import { z } from 'zod';
import { PAYMENT_METHODS, SITE_STATUSES, STAGE_BASES } from '@/lib/sites';
import { DISTRICTS, isDistrictInProvince, PROVINCES } from '@/lib/sri-lanka';
import {
  dateString,
  moneyString,
  NAME_RE,
  optionalDate,
  optionalMoney,
  optionalText,
  requiredText,
  uuidOrNull,
} from './common';

/**
 * Accepts a Google Maps link (maps.app.goo.gl, goo.gl/maps, google.com/maps, maps.google.com)
 * or plain coordinates like "6.9271, 79.8612", which become a Maps link.
 */
export function normalizeMapUrl(input: string): string | null {
  const v = input.trim();
  const coords = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(v);
  if (coords) {
    const lat = Number(coords[1]);
    const lng = Number(coords[2]);
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return `https://www.google.com/maps?q=${coords[1]},${coords[2]}`;
  }
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  const ok =
    host === 'maps.app.goo.gl' ||
    (host === 'goo.gl' && url.pathname.startsWith('/maps')) ||
    host === 'maps.google.com' ||
    ((host === 'google.com' || host === 'www.google.com' || host.endsWith('.google.com')) &&
      url.pathname.startsWith('/maps'));
  if (!ok) return null;
  url.protocol = 'https:';
  return url.toString().slice(0, 500);
}

const mapUrl = optionalText(500)
  .refine(
    (v) => !v || normalizeMapUrl(v) !== null,
    'Paste a Google Maps link or coordinates like 6.9271, 79.8612',
  )
  .transform((v) => (v ? normalizeMapUrl(v) : null));

const siteFields = {
  name: requiredText(150, 'Enter the site name'),
  clientId: z.uuid('Choose the client'),
  workTypeId: z.uuid('Choose the type of work'),
  contractTypeId: z.uuid('Choose the contract type'),
  status: z.enum(SITE_STATUSES),
  supervisorId: uuidOrNull,

  addressLine: requiredText(255, 'Enter the site address'),
  city: requiredText(80, 'Enter the city').regex(NAME_RE, 'Use letters only'),
  district: z.enum(DISTRICTS, 'Choose the district'),
  province: z.enum(PROVINCES, 'Choose the province'),
  mapUrl,

  startDate: optionalDate,
  expectedEndDate: optionalDate,
  actualEndDate: optionalDate,

  contractValue: moneyString.refine((v) => v !== '0.00', 'Enter the contract value'),
  budget: optionalMoney,

  description: optionalText(4000),
  photoFileIds: z.array(z.uuid()).max(20, 'Up to 20 photos').default([]),
};

type Fields = z.infer<z.ZodObject<typeof siteFields>>;

function rules(v: Fields, ctx: z.RefinementCtx): void {
  const add = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });
  if (!isDistrictInProvince(v.district, v.province))
    add('district', `${v.district} is not in ${v.province} Province`);
  if (v.startDate && v.expectedEndDate && v.expectedEndDate < v.startDate)
    add('expectedEndDate', 'Cannot be before the start date');
  if (v.startDate && v.actualEndDate && v.actualEndDate < v.startDate)
    add('actualEndDate', 'Cannot be before the start date');
  if (
    (v.status === 'IN_PROGRESS' || v.status === 'ON_HOLD' || v.status === 'COMPLETED') &&
    !v.startDate
  ) {
    add('startDate', 'Enter the date work started');
  }
  if (v.status === 'COMPLETED' && !v.actualEndDate)
    add('actualEndDate', 'Enter the date the work was completed');
}

export const siteSchema = z.object(siteFields).superRefine(rules);
export type SiteInput = z.input<typeof siteSchema>;
export type SiteData = z.output<typeof siteSchema>;

export const updateSiteSchema = z.object({ id: z.uuid(), ...siteFields }).superRefine(rules);
export type UpdateSiteInput = z.input<typeof updateSiteSchema>;

// ---------- Payment plan ----------

const PERCENT_RE = /^\d{1,3}(\.\d{1,3})?$/;

export const stageSchema = z
  .object({
    /** Existing stage id when editing (payments point at it); empty for a new stage. */
    id: uuidOrNull,
    name: requiredText(100, 'Name the stage, e.g. Advance'),
    basis: z.enum(STAGE_BASES),
    percent: z.string().trim().optional().nullable(),
    amount: z.string().trim().optional().nullable(),
    dueDate: optionalDate,
    milestone: optionalText(200),
  })
  .superRefine((s, ctx) => {
    if (s.basis === 'PERCENT') {
      if (
        !s.percent ||
        !PERCENT_RE.test(s.percent) ||
        Number(s.percent) <= 0 ||
        Number(s.percent) > 100
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['percent'],
          message: 'Enter a percentage above 0 and up to 100',
        });
      }
    } else if (
      !s.amount ||
      !moneyString.safeParse(s.amount).success ||
      /^0+(\.0+)?$/.test(s.amount)
    ) {
      ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Enter an amount like 250000' });
    }
  })
  .transform((s) => ({
    ...s,
    percent: s.basis === 'PERCENT' ? s.percent! : null,
    amount: s.basis === 'FIXED' ? moneyString.parse(s.amount) : null,
  }));

export const paymentPlanSchema = z.object({
  siteId: z.uuid(),
  stages: z.array(stageSchema).max(20, 'Up to 20 stages'),
});
export type PaymentPlanInput = z.input<typeof paymentPlanSchema>;
export type PaymentPlanData = z.output<typeof paymentPlanSchema>;

// ---------- Extra work (variations) ----------

export const variationSchema = z.object({
  siteId: z.uuid(),
  date: dateString,
  description: requiredText(300, 'Describe the extra work'),
  amount: moneyString.refine((v) => v !== '0.00', 'Enter the amount'),
});
export type VariationInput = z.input<typeof variationSchema>;

// ---------- Client payments ----------

export const paymentSchema = z
  .object({
    siteId: z.uuid(),
    /** '' = not linked; 'stage:<id>' or 'variation:<id>'. */
    target: z
      .union([z.literal(''), z.string().regex(/^(stage|variation):[0-9a-f-]{36}$/)])
      .default(''),
    paymentDate: dateString,
    amount: moneyString.refine((v) => v !== '0.00', 'Enter the amount received'),
    method: z.enum(PAYMENT_METHODS, 'Choose how it was paid'),
    referenceNo: optionalText(60),
    chequeNo: optionalText(30),
    chequeBank: optionalText(80),
    chequeDate: optionalDate,
    slipFileId: uuidOrNull,
    notes: optionalText(1000),
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    const today = new Date().toISOString().slice(0, 10);
    if (v.paymentDate > today) add('paymentDate', 'Cannot be in the future');
    if (v.method === 'CHEQUE') {
      if (!v.chequeNo) add('chequeNo', 'Enter the cheque number');
      if (!v.chequeBank) add('chequeBank', 'Enter the bank');
      if (!v.chequeDate) add('chequeDate', 'Enter the cheque date');
    }
  })
  .transform((v) => {
    const [kind, id] = v.target
      ? (v.target.split(':') as ['stage' | 'variation', string])
      : [null, null];
    return {
      ...v,
      stageId: kind === 'stage' ? id : null,
      variationId: kind === 'variation' ? id : null,
      // Only keep the fields that belong to the chosen method.
      referenceNo: v.method === 'BANK_TRANSFER' ? v.referenceNo : null,
      chequeNo: v.method === 'CHEQUE' ? v.chequeNo : null,
      chequeBank: v.method === 'CHEQUE' ? v.chequeBank : null,
      chequeDate: v.method === 'CHEQUE' ? v.chequeDate : null,
    };
  });
export type PaymentInput = z.input<typeof paymentSchema>;
export type PaymentData = z.output<typeof paymentSchema>;

export const voidPaymentSchema = z.object({
  id: z.uuid(),
  reason: requiredText(300, 'Give a reason').min(5, 'Give a short reason (at least 5 characters)'),
});
export type VoidPaymentInput = z.input<typeof voidPaymentSchema>;
