import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Delivery } from './delivery.entity';
import { MachineHire } from './machine-hire.entity';
import { SupplierPayment } from './supplier-payment.entity';

/** The part of a supplier payment that pays one bill: a delivery or a machine hire. */
@Entity({ name: 'supplier_payment_allocations' })
@Check('CHK_supplier_payment_allocations_amount', `"amount" > 0`)
@Check('CHK_supplier_payment_allocations_bill', `("deliveryId" IS NULL) <> ("hireId" IS NULL)`)
@Index('UQ_supplier_payment_allocations', ['paymentId', 'deliveryId'], { unique: true })
@Index('UQ_supplier_payment_allocations_hire', ['paymentId', 'hireId'], { unique: true })
export class SupplierPaymentAllocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  paymentId: string;

  @ManyToOne(() => SupplierPayment, (p) => p.allocations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'paymentId' })
  payment: Relation<SupplierPayment>;

  @Index('IDX_supplier_payment_allocations_delivery')
  @Column({ type: 'uuid', nullable: true })
  deliveryId: string | null;

  @ManyToOne(() => Delivery, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'deliveryId' })
  delivery: Relation<Delivery> | null;

  @Index('IDX_supplier_payment_allocations_hire')
  @Column({ type: 'uuid', nullable: true })
  hireId: string | null;

  @ManyToOne(() => MachineHire, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'hireId' })
  hire: Relation<MachineHire> | null;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;
}
