import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type PaymentMethod,
  type PaymentStatus,
} from '@/lib/sites';
import { AuditedEntity } from './base.entity';
import { ExpenseType } from './expense-type.entity';
import { Site } from './site.entity';

/**
 * A small cost paid out at once for a site (fuel, food, permits...). It counts as a site cost and
 * as cash out. Never deleted: a wrong entry is VOIDED with a reason and stops counting.
 */
@Entity({ name: 'site_expenses' })
@Check('CHK_site_expenses_amount', `"amount" > 0`)
@Index('IDX_site_expenses_site', ['siteId', 'date'])
@Index('IDX_site_expenses_type', ['typeId'])
@Index('IDX_site_expenses_status', ['status'])
export class SiteExpense extends AuditedEntity {
  @Index('UQ_site_expenses_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  expenseNo: string;

  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site>;

  @Column({ type: 'uuid' })
  typeId: string;

  @ManyToOne(() => ExpenseType, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'typeId' })
  type: Relation<ExpenseType>;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'enum', enum: PAYMENT_METHODS, enumName: 'payment_method' })
  method: PaymentMethod;

  /** Bank reference or cheque number. */
  @Column({ type: 'varchar', length: 60, nullable: true })
  referenceNo: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  notes: string | null;

  /** Photo or PDF of the bill. */
  @Column({ type: 'uuid', nullable: true })
  billFileId: string | null;

  @Column({ type: 'enum', enum: PAYMENT_STATUSES, enumName: 'payment_status', default: 'RECORDED' })
  status: PaymentStatus;

  @Column({ type: 'timestamptz', nullable: true })
  voidedAt: Date | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  voidedByName: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  voidReason: string | null;
}
