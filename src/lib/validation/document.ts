import Decimal from 'decimal.js';
import { z } from 'zod';
import { DOCUMENT_TYPES, MAX_LINES, OFFERED_DOCUMENT_TYPES } from '@/lib/documents';
import {
  moneyString,
  optionalDate,
  optionalMoney,
  optionalText,
  phoneEntrySchema,
  requiredText,
  uuidOrNull,
} from './common';

const VAT_MESSAGE = 'Enter a percentage between 0 and 100, like 15 or 15.5';

/** Quantity: up to 9 whole digits and 3 decimals, more than zero (as on deliveries). */
const quantity = z
  .string()
  .trim()
  .regex(/^\d{1,9}(\.\d{1,3})?$/, 'Enter a quantity like 3 or 2.5')
  .refine((v) => new Decimal(v).gt(0), 'Must be more than 0');

const vatPercent = z
  .string()
  .trim()
  .regex(/^(\d{1,3}(\.\d{1,2})?)?$/, VAT_MESSAGE)
  .refine((v) => !v || new Decimal(v).lte(100), VAT_MESSAGE)
  .nullable()
  .optional()
  .transform((v) => (v ? new Decimal(v).toFixed(2) : null));

export const documentLineSchema = z.object({
  description: requiredText(500, 'Enter a description'),
  quantity,
  unit: optionalText(20),
  rate: moneyString,
});
export type DocumentLineInput = z.input<typeof documentLineSchema>;

const documentFields = {
  type: z.enum(DOCUMENT_TYPES, 'Choose the type'),
  title: requiredText(150, 'Enter a title'),
  clientId: uuidOrNull,
  siteId: uuidOrNull,
  toBlock: optionalText(1000),
  issueDate: optionalDate,
  validUntil: optionalDate,
  dueDate: optionalDate,
  scope: optionalText(5000),
  lines: z.array(documentLineSchema).max(MAX_LINES, `Up to ${MAX_LINES} items`),
  discount: optionalMoney.transform((v) => v ?? '0.00'),
  vatPercent,
  notes: optionalText(2000),
  terms: optionalText(5000),
};

function documentRules(
  v: {
    type: (typeof DOCUMENT_TYPES)[number];
    clientId: string | null;
    toBlock: string | null;
    issueDate: string | null;
    validUntil: string | null;
    dueDate: string | null;
    lines: unknown[];
  },
  ctx: z.RefinementCtx,
) {
  if (!v.clientId && !v.toBlock)
    ctx.addIssue({ code: 'custom', path: ['toBlock'], message: 'Enter who it is for' });
  if (v.type !== 'PROPOSAL' && v.lines.length < 1)
    ctx.addIssue({ code: 'custom', path: ['lines'], message: 'Add at least one item' });
  const before = (field: 'validUntil' | 'dueDate') => {
    const d = v[field];
    if (d && v.issueDate && d < v.issueDate)
      ctx.addIssue({
        code: 'custom',
        path: [field],
        message: 'Cannot be before the issue date',
      });
  };
  before('validUntil');
  before('dueDate');
}

/** Valid-until belongs to proposals and quotations, the due date to invoices. */
const keepRelevantDates = <
  T extends { type: string; validUntil: string | null; dueDate: string | null },
>(
  v: T,
): T => ({
  ...v,
  validUntil: v.type === 'INVOICE' ? null : v.validUntil,
  dueDate: v.type === 'INVOICE' ? v.dueDate : null,
});

export const documentSchema = z
  .object(documentFields)
  .superRefine(documentRules)
  .transform(keepRelevantDates);
export const updateDocumentSchema = z
  .object({ ...documentFields, id: z.uuid() })
  .superRefine(documentRules)
  .transform(keepRelevantDates);
/** A new draft: only the types offered now (no proposals). */
export const newDocumentSchema = documentSchema.refine(
  (v) => (OFFERED_DOCUMENT_TYPES as readonly string[]).includes(v.type),
  { path: ['type'], message: 'Choose quotation or invoice' },
);
export type DocumentInput = z.input<typeof documentSchema>;
export type DocumentData = z.output<typeof documentSchema>;
export type UpdateDocumentInput = z.input<typeof updateDocumentSchema>;
export type UpdateDocumentData = z.output<typeof updateDocumentSchema>;

export const documentIdSchema = z.object({ id: z.uuid() });

export const voidDocumentSchema = z.object({
  id: z.uuid(),
  reason: z.string().trim().min(3, 'Enter a reason').max(300, 'Up to 300 characters'),
});

export const companyProfileSchema = z.object({
  name: requiredText(150, 'Enter the company name'),
  addressLine: optionalText(300),
  phones: z.array(phoneEntrySchema).max(6, 'Up to 6 numbers'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(150)
    .refine((v) => !v || z.email().safeParse(v).success, 'Enter a valid email')
    .nullable()
    .optional()
    .transform((v) => v || null),
  website: optionalText(150),
  vatNo: optionalText(40),
  bankDetails: optionalText(1000),
  defaultTerms: optionalText(5000),
  footer: optionalText(300),
  logoFileId: uuidOrNull,
});
export type CompanyProfileInput = z.input<typeof companyProfileSchema>;
export type CompanyProfileData = z.output<typeof companyProfileSchema>;
