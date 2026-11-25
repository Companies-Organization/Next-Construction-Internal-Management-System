import { Check, Column, Entity, Index } from 'typeorm';
import { PAY_RUN_STATUSES, type PayRunStatus } from '@/lib/payroll';
import { AuditedEntity } from './base.entity';

/**
 * Wages for a date range. Creating it fixes the amounts and locks the attendance it covers.
 * A mistake is fixed by cancelling it (only while nothing is paid) and creating it again.
 */
@Entity({ name: 'pay_runs' })
@Check('CHK_pay_runs_period', `"periodTo" >= "periodFrom"`)
@Index('IDX_pay_runs_period', ['periodFrom', 'periodTo'])
export class PayRun extends AuditedEntity {
  @Index('UQ_pay_runs_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  payRunNo: string;

  @Column({ type: 'date' })
  periodFrom: string;

  @Column({ type: 'date' })
  periodTo: string;

  @Column({ type: 'enum', enum: PAY_RUN_STATUSES, enumName: 'pay_run_status', default: 'ACTIVE' })
  status: PayRunStatus;

  @Column({ type: 'varchar', length: 300, nullable: true })
  notes: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  cancelledByName: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  cancelReason: string | null;
}
