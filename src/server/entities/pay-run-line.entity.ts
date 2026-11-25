import {
  Check,
  Column,
  Entity,
  Exclusion,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { EMPLOYMENT_TYPES, type EmploymentType } from '@/lib/employees';
import { AuditedEntity } from './base.entity';
import { Employee } from './employee.entity';
import { PayRun } from './pay-run.entity';

/**
 * One employee's wages in a pay run. Rates are copied at creation so later pay-rate
 * changes never alter a past run. The database refuses two live lines for the same
 * employee over overlapping dates, so nobody is paid twice for a day.
 */
@Entity({ name: 'pay_run_lines' })
@Index('UQ_pay_run_lines_run_employee', ['payRunId', 'employeeId'], { unique: true })
@Index('IDX_pay_run_lines_employee', ['employeeId', 'periodFrom'])
@Check(
  'CHK_pay_run_lines_amounts',
  `"grossPay" >= 0 AND "advanceDeduction" >= 0 AND "advanceDeduction" <= "grossPay" AND "netPay" = "grossPay" - "advanceDeduction"`,
)
@Exclusion(
  'EXCL_pay_run_lines_no_overlap',
  `USING gist ("employeeId" WITH =, daterange("periodFrom", "periodTo", '[]') WITH &&) WHERE ("cancelled" = false AND "deletedAt" IS NULL)`,
)
export class PayRunLine extends AuditedEntity {
  @Column({ type: 'uuid' })
  payRunId: string;

  @ManyToOne(() => PayRun, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'payRunId' })
  payRun: Relation<PayRun>;

  @Column({ type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'employeeId' })
  employee: Relation<Employee>;

  /** Copied from the pay run for the no-overlap rule. */
  @Column({ type: 'date' })
  periodFrom: string;

  @Column({ type: 'date' })
  periodTo: string;

  /** True when the pay run was cancelled; the line then stops counting anywhere. */
  @Column({ type: 'boolean', default: false })
  cancelled: boolean;

  @Column({ type: 'enum', enum: EMPLOYMENT_TYPES, enumName: 'employment_type' })
  employmentType: EmploymentType;

  /** Daily rate or monthly salary at the time of the run. */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  payRate: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  otRate: string;

  @Column({ type: 'numeric', precision: 6, scale: 2 })
  paidDays: string;

  @Column({ type: 'integer' })
  workedMinutes: number;

  @Column({ type: 'integer' })
  otMinutes: number;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  basicPay: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  otPay: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  grossPay: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  advanceDeduction: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  netPay: string;
}
