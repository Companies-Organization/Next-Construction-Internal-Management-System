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
import { SupplierPayment } from './supplier-payment.entity';

/** The part of a supplier payment that pays one delivery bill. */
@Entity({ name: 'supplier_payment_allocations' })
@Check('CHK_supplier_payment_allocations_amount', `"amount" > 0`)
@Index('UQ_supplier_payment_allocations', ['paymentId', 'deliveryId'], { unique: true })
export class SupplierPaymentAllocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  paymentId: string;

  @ManyToOne(() => SupplierPayment, (p) => p.allocations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'paymentId' })
  payment: Relation<SupplierPayment>;

  @Index('IDX_supplier_payment_allocations_delivery')
  @Column({ type: 'uuid' })
  deliveryId: string;

  @ManyToOne(() => Delivery, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'deliveryId' })
  delivery: Relation<Delivery>;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;
}
