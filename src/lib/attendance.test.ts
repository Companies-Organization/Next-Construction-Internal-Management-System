import { describe, expect, it } from 'vitest';
import { checkDay, computeDay, formatMinutes, todayStatus } from './attendance';

const day = (o: Partial<Parameters<typeof computeDay>[0]>) => ({
  status: 'PRESENT' as const,
  checkIn: '08:00',
  checkOut: '17:00',
  breakMinutes: 60,
  ...o,
});

describe('computeDay', () => {
  it('8:00–17:00 with 1h lunch is exactly 8 hours, no OT', () => {
    expect(computeDay(day({}))).toEqual({ workedMinutes: 480, otMinutes: 0, dayFraction: '1.00' });
  });
  it('counts minutes beyond 8 hours as OT', () => {
    expect(computeDay(day({ checkOut: '19:30' }))).toEqual({
      workedMinutes: 630,
      otMinutes: 150,
      dayFraction: '1.00',
    });
  });
  it('a short full day has no OT and still counts as a full day', () => {
    expect(computeDay(day({ checkIn: '09:00' }))).toEqual({
      workedMinutes: 420,
      otMinutes: 0,
      dayFraction: '1.00',
    });
  });
  it('half day is half pay with no OT, even if long', () => {
    expect(computeDay(day({ status: 'HALF_DAY', checkOut: '19:00' }))).toMatchObject({
      otMinutes: 0,
      dayFraction: '0.50',
    });
    expect(computeDay(day({ status: 'HALF_DAY', checkIn: null, checkOut: null }))).toEqual({
      workedMinutes: null,
      otMinutes: 0,
      dayFraction: '0.50',
    });
  });
  it('absent and leave are unpaid days', () => {
    expect(computeDay(day({ status: 'ABSENT' }))).toEqual({
      workedMinutes: 0,
      otMinutes: 0,
      dayFraction: '0.00',
    });
    expect(computeDay(day({ status: 'LEAVE' }))).toEqual({
      workedMinutes: 0,
      otMinutes: 0,
      dayFraction: '0.00',
    });
  });
  it('still checked in: hours unknown yet', () => {
    expect(computeDay(day({ checkOut: null }))).toEqual({
      workedMinutes: null,
      otMinutes: 0,
      dayFraction: '1.00',
    });
  });
});

describe('checkDay', () => {
  it('needs check-in, and check-out for past days', () => {
    expect(checkDay(day({ checkIn: null, checkOut: null }), false)).toHaveProperty('checkIn');
    expect(checkDay(day({ checkOut: null }), false)).toEqual({});
    expect(checkDay(day({ checkOut: null }), true)).toHaveProperty('checkOut');
  });
  it('rejects out-before-in, overlong breaks and bad times', () => {
    expect(checkDay(day({ checkOut: '07:00' }), false).checkOut).toMatch(/after check-in/);
    expect(checkDay(day({ checkOut: '08:30' }), false).breakMinutes).toMatch(/longer/);
    expect(checkDay(day({ checkIn: '8am' }), false).checkIn).toMatch(/HH:MM/);
  });
  it('ignores times for absent/leave', () => {
    expect(checkDay(day({ status: 'ABSENT', checkIn: 'x' }), true)).toEqual({});
  });
});

describe('todayStatus', () => {
  it('covers each state', () => {
    expect(
      todayStatus({
        assignedToday: true,
        attendance: { status: 'PRESENT', checkIn: '07:30', checkOut: null },
      }),
    ).toBe('WORKING');
    expect(
      todayStatus({
        assignedToday: true,
        attendance: { status: 'PRESENT', checkIn: '07:30', checkOut: '17:00' },
      }),
    ).toBe('DONE_FOR_DAY');
    expect(
      todayStatus({
        assignedToday: true,
        attendance: { status: 'ABSENT', checkIn: null, checkOut: null },
      }),
    ).toBe('NOT_WORKING');
    expect(todayStatus({ assignedToday: true, attendance: null })).toBe('ASSIGNED_NOT_IN');
    expect(todayStatus({ assignedToday: false, attendance: null })).toBe('AVAILABLE');
  });
});

describe('formatMinutes', () => {
  it('formats hours and minutes', () => {
    expect([formatMinutes(480), formatMinutes(510), formatMinutes(0)]).toEqual([
      '8h',
      '8h 30m',
      '0h',
    ]);
  });
});
