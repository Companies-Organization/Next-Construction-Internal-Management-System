import Decimal from 'decimal.js';
import { z } from 'zod';
import { PAYMENT_METHODS } from '@/lib/sites';
import { DISTRICTS, isDistrictInProvince, PROVINCES } from '@/lib/sri-lanka';
import { SUPPLIER_STATUSES } from '@/lib/suppliers';
import {
  dateString,
  moneyString,
  NAME_RE,
  optionalMoney,
  optionalPhone,
  optionalText,
  phoneListSchema,
  requiredText,
  uuidOrNull,
} from './common';

const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
const FUTURE = 'Cannot be a future date';

// ---------- Supplier ----------

const supplierFields = {
  name: requiredText(150, 'Enter the business name'),
  typeId: z.uuid('Choose what they supply'),
  ownerName: requiredText(150, 'Enter the owner’s name'),
  phones: phoneListSchema,
  addressLine: optionalText(255),
  province: z.enum(PROVINCES, 'Choose the province'),
  district: z.enum(DISTRICTS, 'Choose the district'),
  city: requiredText(80, 'Enter the city').regex(NAME_RE, 'Use letters only'),
  bankName: optionalText(80),
  bankBranch: optionalText(80),
  bankAccountName: optionalText(150),
  bankAccountNo: optionalText(40).refine(
    (v) => !v || /^[0-9 -]{4,40}$/.test(v),
    'Numbers only (spaces and dashes allowed)',
  ),
  status: z.enum(SUPPLIER_STATUSES),
  notes: optionalText(2000),
};

function supplierRules(
  v: { province: string; district: string; bankAccountNo: string | null; bankName: string | null },
  ctx: z.RefinementCtx,
) {
  if (!isDistrictInProvince(v.district, v.province))
    ctx.addIssue({
      code: 'custom',
      path: ['district'],
      message: `${v.district} is not in ${v.province} Province`,
    });
  if (v.bankAccountNo && !v.bankName)
    ctx.addIssue({ code: 'custom', path: ['bankName'], message: 'Enter the bank' });
}

export const supplierSchema = z.object(supplierFields).superRefine(supplierRules);
export const updateSupplierSchema = z
  .object({ ...supplierFields, id: z.uuid() })
  .superRefine(supplierRules);
export type SupplierInput = z.input<typeof supplierSchema>;
export type SupplierData = z.output<typeof supplierSchema>;
export type UpdateSupplierInput = z.input<typeof updateSupplierSchema>;

// ---------- Driver ----------

const driverFields = {
  name: requiredText(120, 'Enter the driver’s name'),
  phone: optionalPhone,
  vehicleNo: optionalText(20).transform((v) => (v ? v.toUpperCase().replace(/\s+/g, ' ') : null)),
  notes: optionalText(300),
};
export const driverSchema = z.object({ ...driverFields, supplierId: z.uuid() });
export const updateDriverSchema = z.object({
  ...driverFields,
  id: z.uuid(),
  isActive: z.boolean(),
});
export type DriverInput = z.input<typeof driverSchema>;
export type UpdateDriverInput = z.input<typeof updateDriverSchema>;

// ---------- Money fields shared by deliveries and payments ----------

const method = z.enum(PAYMENT_METHODS, 'Choose how it was paid');

function needReference(
  m: (typeof PAYMENT_METHODS)[number],
  ref: string | null,
  path: string,
  ctx: z.RefinementCtx,
) {
  if (m !== 'CASH' && !ref)
    ctx.addIssue({
      code: 'custom',
      path: [path],
      message: m === 'CHEQUE' ? 'Enter the cheque number' : 'Enter the bank reference',
    });
}

/** Quantity: up to 9 whole digits and 3 decimals, more than zero. */
const quantity = z
  .string()
  .trim()
  .regex(/^\d{1,9}(\.\d{1,3})?$/, 'Enter a quantity like 3 or 2.5')
  .refine((v) => new Decimal(v).gt(0), 'Must be more than 0');

// ---------- Delivery ----------

export const deliveryItemSchema = z.object({
  materialId: z.uuid('Choose the material'),
  quantity,
  unitPrice: moneyString,
});

export const deliverySchema = z
  .object({
    supplierId: z.uuid('Choose the supplier'),
    siteId: z.uuid('Choose the site'),
    driverId: uuidOrNull,
    deliveryDate: dateString,
    billNo: optionalText(40),
    billFileId: uuidOrNull,
    transportCharge: optionalMoney.transform((v) => v ?? '0.00'),
    notes: optionalText(300),
    items: z.array(deliveryItemSchema).min(1, 'Add at least one item').max(50),
    /** Paid on the spot (cash to the driver, for example). */
    paidNow: z.boolean().default(false),
    paidAmount: optionalMoney,
    paidMethod: method.default('CASH'),
    paidReference: optionalText(60),
  })
  .superRefine((v, ctx) => {
    if (v.deliveryDate > todayIso())
      ctx.addIssue({ code: 'custom', path: ['deliveryDate'], message: FUTURE });
    const seen = new Set<string>();
    v.items.forEach((it, i) => {
      if (seen.has(it.materialId))
        ctx.addIssue({
          code: 'custom',
          path: ['items', i, 'materialId'],
          message: 'Already on this bill — change the quantity instead',
        });
      seen.add(it.materialId);
    });
    if (v.paidNow) {
      if (!v.paidAmount || v.paidAmount === '0.00')
        ctx.addIssue({ code: 'custom', path: ['paidAmount'], message: 'Enter the amount paid' });
      needReference(v.paidMethod, v.paidReference, 'paidReference', ctx);
    }
  })
  .transform((v) => ({
    ...v,
    paidAmount: v.paidNow ? v.paidAmount : null,
    paidReference: v.paidNow && v.paidMethod !== 'CASH' ? v.paidReference : null,
  }));
export type DeliveryInput = z.input<typeof deliverySchema>;
export type DeliveryData = z.output<typeof deliverySchema>;

// ---------- Supplier payment ----------

export const supplierPaymentSchema = z
  .object({
    supplierId: z.uuid(),
    paymentDate: dateString,
    amount: moneyString.refine((v) => v !== '0.00', 'Enter an amount'),
    method,
    referenceNo: optionalText(60),
    notes: optionalText(300),
    allocations: z
      .array(
        z
          .object({
            deliveryId: z.uuid().optional(),
            hireId: z.uuid().optional(),
            amount: optionalMoney.transform((v) => v ?? '0.00'),
          })
          .refine((a) => (a.deliveryId === undefined) !== (a.hireId === undefined), {
            message: 'Choose a delivery or a machine hire',
          }),
      )
      .max(200),
  })
  .superRefine((v, ctx) => {
    if (v.paymentDate > todayIso())
      ctx.addIssue({ code: 'custom', path: ['paymentDate'], message: FUTURE });
    needReference(v.method, v.referenceNo, 'referenceNo', ctx);
    const used = v.allocations.filter((a) => a.amount !== '0.00');
    if (!used.length) {
      ctx.addIssue({ code: 'custom', path: ['allocations'], message: 'Choose the bills it pays' });
      return;
    }
    const sum = used.reduce((a, x) => a.plus(x.amount), new Decimal(0));
    if (!sum.equals(new Decimal(v.amount)))
      ctx.addIssue({
        code: 'custom',
        path: ['allocations'],
        message: `The bills add up to Rs ${sum.toFixed(2)}, but the payment is Rs ${v.amount}`,
      });
  })
  .transform((v) => ({
    ...v,
    referenceNo: v.method === 'CASH' ? null : v.referenceNo,
    // `row` is the bill's place on screen, so errors still land on it after blank rows go.
    allocations: v.allocations.flatMap((a, row) => (a.amount === '0.00' ? [] : [{ ...a, row }])),
  }));
export type SupplierPaymentInput = z.input<typeof supplierPaymentSchema>;
export type SupplierPaymentData = z.output<typeof supplierPaymentSchema>;
