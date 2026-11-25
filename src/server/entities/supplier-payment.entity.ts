import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type PaymentMethod,
  type PaymentStatus,
} from '@/lib/sites';
import { AuditedEntity } from './base.entity';
import { SupplierPaymentAllocation } from './supplier-payment-allocation.entity';
import { Supplier } from './supplier.entity';

/** Money paid to a supplier, split over their bills. Never deleted, only voided. */
@Entity({ name: 'supplier_payments' })
@Check('CHK_supplier_payments_amount', `"amount" > 0`)
@Index('IDX_supplier_payments_supplier', ['supplierId', 'paymentDate'])
export class SupplierPayment extends AuditedEntity {
  @Index('UQ_supplier_payments_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  paymentNo: string;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Supplier, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'supplierId' })
  supplier: Relation<Supplier>;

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

  @OneToMany(() => SupplierPaymentAllocation, (a) => a.payment, { cascade: true })
  allocations: Relation<SupplierPaymentAllocation>[];
}
