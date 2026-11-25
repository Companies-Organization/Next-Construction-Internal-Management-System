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
import { PAYMENT_STATUSES, type PaymentStatus } from '@/lib/sites';
import { AuditedEntity } from './base.entity';
import { DeliveryItem } from './delivery-item.entity';
import { Site } from './site.entity';
import { SupplierDriver } from './supplier-driver.entity';
import { Supplier } from './supplier.entity';

/**
 * Materials a supplier brought to a site: one supplier bill. Never deleted; a wrong entry is
 * VOIDED with a reason (only while nothing is paid against it) and stops counting.
 */
@Entity({ name: 'deliveries' })
@Check(
  'CHK_deliveries_amounts',
  `"itemsTotal" >= 0 AND "transportCharge" >= 0 AND "total" = "itemsTotal" + "transportCharge" AND "total" > 0`,
)
@Index('IDX_deliveries_supplier', ['supplierId', 'deliveryDate'])
@Index('IDX_deliveries_site', ['siteId', 'deliveryDate'])
export class Delivery extends AuditedEntity {
  @Index('UQ_deliveries_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  deliveryNo: string;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Supplier, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'supplierId' })
  supplier: Relation<Supplier>;

  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site>;

  @Column({ type: 'uuid', nullable: true })
  driverId: string | null;

  @ManyToOne(() => SupplierDriver, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'driverId' })
  driver: Relation<SupplierDriver> | null;

  @Column({ type: 'date' })
  deliveryDate: string;

  /** The supplier's own bill / invoice number. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  billNo: string | null;

  @Column({ type: 'uuid', nullable: true })
  billFileId: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  itemsTotal: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  transportCharge: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  total: string;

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

  @OneToMany(() => DeliveryItem, (i) => i.delivery, { cascade: true })
  items: Relation<DeliveryItem>[];
}
