import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type PaymentMethod,
  type PaymentStatus,
} from '@/lib/sites';
import { AuditedEntity } from './base.entity';
import { Employee } from './employee.entity';

/**
 * Money given to an employee ahead of wages. It is taken back in full from the next pay run
 * (up to that run's gross pay). Never deleted, only voided while not yet recovered.
 */
@Entity({ name: 'employee_advances' })
@Check('CHK_employee_advances_amount', `"amount" > 0`)
@Index('IDX_employee_advances_employee', ['employeeId', 'date'])
export class EmployeeAdvance extends AuditedEntity {
  @Index('UQ_employee_advances_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  advanceNo: string;

  @Column({ type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'employeeId' })
  employee: Relation<Employee>;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'enum', enum: PAYMENT_METHODS, enumName: 'payment_method' })
  method: PaymentMethod;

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
