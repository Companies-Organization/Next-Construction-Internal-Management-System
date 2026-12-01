import Decimal from 'decimal.js';
import { money } from './site-money';

/** Supplier, delivery and supplier-payment constants shared by the UI and the server. */

export const SUPPLIER_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

/** Units a material can be bought in. "Cube" is the local 100 cu ft measure for sand / metal. */
export const MATERIAL_UNITS = [
  'CUBE',
  'BAG',
  'KG',
  'TON',
  'PCS',
  'LOAD',
  'LITRE',
  'M',
  'SQFT',
  'CUFT',
  'BUNDLE',
  'ROLL',
] as const;
export type MaterialUnit = (typeof MATERIAL_UNITS)[number];

/** Delivery bill status from what has been paid against it. Computed, never stored. */
export const BILL_PAY_STATUSES = ['UNPAID', 'PARTLY_PAID', 'PAID'] as const;
export type BillPayStatus = (typeof BILL_PAY_STATUSES)[number];

export const DEFAULT_SUPPLIER_TYPES = [
  'Hardware',
  'Sand',
  'Metal (aggregate)',
  'Bricks & blocks',
  'Cement',
  'Timber',
  'Steel',
  'Transport',
  'Machine hire',
];

export const DEFAULT_MATERIALS: { name: string; unit: MaterialUnit }[] = [
  { name: 'Sand', unit: 'CUBE' },
  { name: 'Metal 3/4"', unit: 'CUBE' },
  { name: 'Metal 1/2"', unit: 'CUBE' },
  { name: 'Quarry dust', unit: 'CUBE' },
  { name: 'Soil / gravel', unit: 'CUBE' },
  { name: 'Cement 50 kg', unit: 'BAG' },
  { name: 'Bricks', unit: 'PCS' },
  { name: 'Cement blocks 4"', unit: 'PCS' },
  { name: 'Cement blocks 6"', unit: 'PCS' },
  { name: 'Steel bars', unit: 'KG' },
  { name: 'Binding wire', unit: 'KG' },
  { name: 'Timber', unit: 'CUFT' },
];

export const SUPPLIER_NO_PREFIX = 'SUP';
export const formatSupplierNo = (n: number) =>
  `${SUPPLIER_NO_PREFIX}-${String(n).padStart(4, '0')}`;
export const formatDeliveryNo = (n: number) => `DEL-${String(n).padStart(5, '0')}`;
export const formatSupplierPaymentNo = (n: number) => `SPAY-${String(n).padStart(5, '0')}`;

const D = (v: string | number | null | undefined) => new Decimal(v || 0);

/** Line total: quantity × unit price, to the cent. */
export const lineAmount = (quantity: string, unitPrice: string): string =>
  money(D(quantity).times(D(unitPrice)));

export function billPayStatus(total: string, paid: string): BillPayStatus {
  if (D(paid).gte(D(total))) return 'PAID';
  return D(paid).gt(0) ? 'PARTLY_PAID' : 'UNPAID';
}

/**
 * Splits a payment across unpaid bills, oldest first. Bills must already be in date order.
 * Returns the amount for each bill (0 for bills it does not reach).
 */
export function allocateOldestFirst(amount: string, balances: string[]): string[] {
  let left = Decimal.max(0, D(amount));
  return balances.map((b) => {
    const take = Decimal.min(left, Decimal.max(0, D(b)));
    left = left.minus(take);
    return money(take);
  });
}

/** Quantities keep up to 3 decimals (e.g. 2.5 cubes, 12.375 kg) and drop trailing zeros. */
export function formatQty(q: string): string {
  return D(q).toDecimalPlaces(3).toString();
}

/** A supplier bill is a delivery or a machine hire. */
export type BillKind = 'DELIVERY' | 'HIRE';

/** Bills in the order a payment is split: by date (a hire's date is its start), then number. */
export function oldestBillsFirst<T extends { date: string; no: string }>(bills: T[]): T[] {
  return [...bills].sort((a, b) => a.date.localeCompare(b.date) || a.no.localeCompare(b.no));
}
