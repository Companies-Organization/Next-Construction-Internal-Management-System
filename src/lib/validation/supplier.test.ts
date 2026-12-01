import { describe, expect, it } from 'vitest';
import { supplierPaymentSchema } from './supplier';

const bill = (n: number) => `${`${n}`.repeat(8)}-1111-4111-8111-111111111111`;

const payment = (amount: string, typed: string[]) => ({
  supplierId: bill(9),
  paymentDate: '2026-01-05',
  amount,
  method: 'CASH',
  referenceNo: '',
  notes: '',
  allocations: typed.map((a, i) => ({ deliveryId: bill(i + 1), amount: a })),
});

describe('supplier payment rows', () => {
  it('keeps the row each amount was typed in', () => {
    const out = supplierPaymentSchema.parse(payment('700', ['', '500', '0', '200']));
    expect(out.allocations).toEqual([
      { deliveryId: bill(2), amount: '500.00', row: 1 },
      { deliveryId: bill(4), amount: '200.00', row: 3 },
    ]);
  });

  it('drops blank and zero rows', () => {
    const out = supplierPaymentSchema.parse(payment('500', ['', '500', '0.00']));
    expect(out.allocations.map((a) => a.amount)).toEqual(['500.00']);
  });

  it('takes the row from the position, not from what was sent', () => {
    const input = payment('500', ['', '500']);
    const out = supplierPaymentSchema.parse({
      ...input,
      allocations: input.allocations.map((a) => ({ ...a, row: 99 })),
    });
    expect(out.allocations.map((a) => a.row)).toEqual([1]);
  });
});

describe('supplier payment rows for machine hires', () => {
  it('keeps a hire row with its row; refuses both or neither id', () => {
    const input = payment('700', ['', '500']);
    const hire = {
      hireId: bill(7),
      amount: '200',
    };
    const out = supplierPaymentSchema.parse({
      ...input,
      allocations: [...input.allocations, hire],
    });
    expect(out.allocations).toEqual([
      { deliveryId: bill(2), amount: '500.00', row: 1 },
      { hireId: bill(7), amount: '200.00', row: 2 },
    ]);
    const both = supplierPaymentSchema.safeParse({
      ...input,
      allocations: [{ deliveryId: bill(1), hireId: bill(7), amount: '700' }],
    });
    expect(both.success).toBe(false);
    const neither = supplierPaymentSchema.safeParse({
      ...input,
      allocations: [{ amount: '700' }],
    });
    expect(neither.success).toBe(false);
  });
});
