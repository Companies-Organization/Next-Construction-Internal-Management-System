import { describe, expect, it } from 'vitest';
import {
  allocateOldestFirst,
  billPayStatus,
  formatDeliveryNo,
  formatQty,
  formatSupplierNo,
  formatSupplierPaymentNo,
  lineAmount,
} from './suppliers';

describe('supplier maths', () => {
  it('works out line totals to the cent', () => {
    expect(lineAmount('3', '18000.00')).toBe('54000.00');
    expect(lineAmount('2.5', '18500.50')).toBe('46251.25');
    expect(lineAmount('12.375', '310.00')).toBe('3836.25');
  });

  it('splits a payment over bills, oldest first', () => {
    expect(allocateOldestFirst('50000.00', ['30000.00', '40000.00', '10000.00'])).toEqual([
      '30000.00',
      '20000.00',
      '0.00',
    ]);
    expect(allocateOldestFirst('100.00', ['0.00', '50.00'])).toEqual(['0.00', '50.00']);
    expect(allocateOldestFirst('0', ['10.00'])).toEqual(['0.00']);
  });

  it('reports bill status', () => {
    expect(billPayStatus('100.00', '0')).toBe('UNPAID');
    expect(billPayStatus('100.00', '40.00')).toBe('PARTLY_PAID');
    expect(billPayStatus('100.00', '100.00')).toBe('PAID');
  });

  it('formats numbers and quantities', () => {
    expect(formatSupplierNo(3)).toBe('SUP-0003');
    expect(formatDeliveryNo(12)).toBe('DEL-00012');
    expect(formatSupplierPaymentNo(7)).toBe('SPAY-00007');
    expect(formatQty('2.500')).toBe('2.5');
    expect(formatQty('3.000')).toBe('3');
  });
});
