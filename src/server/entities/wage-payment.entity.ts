import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type PaymentMethod,
  type PaymentStatus,
} from '@/lib/sites';
import { AuditedEntity } from './base.entity';
import { Employee } from './employee.entity';
import { PayRunLine } from './pay-run-line.entity';

/** Money paid to an employee against a pay run line. Never deleted, only voided. */
@Entity({ name: 'wage_payments' })
@Check('CHK_wage_payments_amount', `"amount" > 0`)
@Index('IDX_wage_payments_line', ['lineId', 'status'])
@Index('IDX_wage_payments_employee', ['employeeId', 'paymentDate'])
@Index('IDX_wage_payments_run', ['payRunId'])
export class WagePayment extends AuditedEntity {
  @Index('UQ_wage_payments_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  paymentNo: string;

  @Column({ type: 'uuid' })
  lineId: string;

  @ManyToOne(() => PayRunLine, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'lineId' })
  line: Relation<PayRunLine>;

  /** Copied from the line for quick lookups. */
  @Column({ type: 'uuid' })
  payRunId: string;

  @Column({ type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'employeeId' })
  employee: Relation<Employee>;

  @Column({ type: 'date' })
  paymentDate: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'enum', enum: PAYMENT_METHODS, enumName: 'payment_method' })
  method: PaymentMethod;

  /** Bank reference or cheque number. */
  @Column({ type: 'varchar', length: 60, nullable: true })
  referenceNo: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  notes: string | null;

  @Column({ type: 'enum', enum: PAYMENT_STATUSES, enumName: 'payment_status', default: 'RECORDED' })
  status: PaymentStatus;

  @Column({ type: 'timestamptz', nullable: true })
  voidedAt: Date | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  voidedByName: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  voidReason: string | null;
}
