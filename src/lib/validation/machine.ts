import Decimal from 'decimal.js';
import { z } from 'zod';
import { LOCATION_TYPES, MACHINE_STATUSES, MAINTENANCE_TYPES, METER_UNITS } from '@/lib/machines';
import {
  dateString,
  moneyString,
  optionalDate,
  optionalMoney,
  optionalText,
  requiredText,
  uuidOrNull,
} from './common';

const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

/** Meter reading: whole or one decimal, e.g. 1250 or 1250.5 (hours or km). */
const meterRe = /^\d{1,10}(\.\d)?$/;
export const optionalMeter = z
  .union([z.literal(''), z.string().trim().regex(meterRe, 'Enter a reading like 1250 or 1250.5')])
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

/** "cab-1234", "CAB 1234", "WP CAB-1234" → "WPCAB1234"; letters/digits only. */
export const normalizeRegistration = (v: string): string => v.replace(/[\s-]+/g, '').toUpperCase();

const machineFields = {
  name: requiredText(120, 'Enter the machine name'),
  categoryId: z.uuid('Choose a category'),
  brand: optionalText(60),
  model: optionalText(60),
  serialNo: optionalText(60),
  registrationNo: optionalText(20)
    .transform((v) => (v ? normalizeRegistration(v) : null))
    .refine((v) => !v || /^[A-Z0-9]{3,12}$/.test(v), 'Letters and numbers only, e.g. CAB-1234'),

  purchaseDate: optionalDate,
  purchasePrice: optionalMoney,
  /** Charge the full purchase price to a site (shows as Machine purchase in its costs). */
  chargeToSite: z.boolean().default(false),
  chargeSiteId: uuidOrNull,
  purchasedFrom: optionalText(120),
  purchaseLocation: optionalText(120),
  warrantyUntil: optionalDate,

  meterUnit: z.enum(METER_UNITS),
  meterReading: optionalMeter,

  conditionNotes: optionalText(500),
  photoFileIds: z.array(z.uuid()).max(20, 'Up to 20 photos').default([]),
  notes: optionalText(2000),
};

type Fields = z.infer<z.ZodObject<typeof machineFields>>;

function rules(v: Fields, ctx: z.RefinementCtx): void {
  const add = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });
  if (v.purchaseDate && v.purchaseDate > todayIso()) add('purchaseDate', 'Cannot be in the future');
  if (v.purchaseDate && v.warrantyUntil && v.warrantyUntil < v.purchaseDate)
    add('warrantyUntil', 'Cannot be before the purchase date');
  if (v.meterUnit === 'NONE' && v.meterReading) add('meterReading', 'Choose hours or km first');
  if (v.chargeToSite) {
    if (!v.chargeSiteId) add('chargeSiteId', 'Choose the site');
    if (!v.purchasePrice || !new Decimal(v.purchasePrice).gt(0))
      add('purchasePrice', 'Enter the price to charge it to a site');
  }
}

const cleanUp = <T extends Fields>(v: T): T => ({
  ...v,
  meterReading: v.meterUnit === 'NONE' ? null : v.meterReading,
  chargeSiteId: v.chargeToSite ? v.chargeSiteId : null,
});

/** New machine: also where it starts and its status. */
export const createMachineSchema = z
  .object({
    ...machineFields,
    status: z.enum(['WORKING', 'UNDER_REPAIR', 'BROKEN'] as const),
    locationType: z.enum(LOCATION_TYPES),
    siteId: uuidOrNull,
    /** The day it arrived at its starting place (default: today). */
    startDate: dateString,
  })
  .superRefine((v, ctx) => {
    rules(v, ctx);
    if (v.locationType === 'SITE' && !v.siteId)
      ctx.addIssue({ code: 'custom', path: ['siteId'], message: 'Choose the site' });
    if (v.startDate > todayIso())
      ctx.addIssue({ code: 'custom', path: ['startDate'], message: 'Cannot be in the future' });
  })
  .transform((v) => ({
    ...cleanUp(v),
    siteId: v.locationType === 'SITE' ? v.siteId : null,
  }));
export type CreateMachineInput = z.input<typeof createMachineSchema>;
export type CreateMachineData = z.output<typeof createMachineSchema>;

/** Edit details only: location and status change through Move / Change status. */
export const updateMachineSchema = z
  .object({ id: z.uuid(), ...machineFields })
  .superRefine(rules)
  .transform(cleanUp);
export type UpdateMachineInput = z.input<typeof updateMachineSchema>;
export type UpdateMachineData = z.output<typeof updateMachineSchema>;

export const moveMachineSchema = z
  .object({
    machineId: z.uuid(),
    toType: z.enum(LOCATION_TYPES),
    toSiteId: uuidOrNull,
    movedOn: dateString,
    movedByEmployeeId: uuidOrNull,
    reason: optionalText(300),
  })
  .superRefine((v, ctx) => {
    if (v.toType === 'SITE' && !v.toSiteId)
      ctx.addIssue({ code: 'custom', path: ['toSiteId'], message: 'Choose the site' });
    if (v.movedOn > todayIso())
      ctx.addIssue({ code: 'custom', path: ['movedOn'], message: 'Cannot be in the future' });
  })
  .transform((v) => ({ ...v, toSiteId: v.toType === 'SITE' ? v.toSiteId : null }));
export type MoveMachineInput = z.input<typeof moveMachineSchema>;
export type MoveMachineData = z.output<typeof moveMachineSchema>;

export const maintenanceSchema = z
  .object({
    machineId: z.uuid(),
    date: dateString,
    type: z.enum(MAINTENANCE_TYPES),
    description: requiredText(500, 'Describe what was done'),
    cost: z.union([z.literal(''), moneyString]).transform((v) => (v ? v : '0.00')),
    vendor: optionalText(120),
    meterReading: optionalMeter,
    nextServiceDate: optionalDate,
    nextServiceMeter: optionalMeter,
    billFileId: uuidOrNull,
    /** The site that pays for this work; empty: no site (e.g. done in the store). */
    siteId: uuidOrNull,
    /** After a repair: the machine works again. */
    markWorking: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (v.date > todayIso()) add('date', 'Cannot be in the future');
    if (v.nextServiceDate && v.nextServiceDate <= v.date)
      add('nextServiceDate', 'Must be after the service date');
    if (
      v.nextServiceMeter &&
      v.meterReading &&
      Number(v.nextServiceMeter) <= Number(v.meterReading)
    ) {
      add('nextServiceMeter', 'Must be more than the current reading');
    }
  });
export type MaintenanceInput = z.input<typeof maintenanceSchema>;
export type MaintenanceData = z.output<typeof maintenanceSchema>;

export const statusChangeSchema = z
  .object({
    machineId: z.uuid(),
    toStatus: z.enum(MACHINE_STATUSES),
    date: dateString,
    reason: optionalText(500),
    /** Missing: where/when last seen. */
    lastSeen: optionalText(200),
    /** Found: where it is now. */
    foundType: z.enum(LOCATION_TYPES).optional(),
    foundSiteId: uuidOrNull,
    /** Disposed: amount received if sold. */
    disposalValue: optionalMoney,
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (v.date > todayIso()) add('date', 'Cannot be in the future');
    const needsReason =
      v.toStatus === 'BROKEN' ||
      v.toStatus === 'MISSING' ||
      v.toStatus === 'LOST' ||
      v.toStatus === 'DISPOSED';
    if (needsReason && !v.reason) add('reason', 'Give a reason');
    if (v.toStatus === 'MISSING' && !v.lastSeen)
      add('lastSeen', 'Where and when was it last seen?');
    if (v.foundType === 'SITE' && !v.foundSiteId) add('foundSiteId', 'Choose the site');
  });
export type StatusChangeInput = z.input<typeof statusChangeSchema>;
export type StatusChangeData = z.output<typeof statusChangeSchema>;
