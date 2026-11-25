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
import type { MaterialUnit } from '@/lib/suppliers';
import { Delivery } from './delivery.entity';
import { Material } from './material.entity';

/** One line of a delivery bill: material × quantity at a unit price. */
@Entity({ name: 'delivery_items' })
@Check('CHK_delivery_items_values', `"quantity" > 0 AND "unitPrice" >= 0 AND "amount" >= 0`)
export class DeliveryItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_delivery_items_delivery')
  @Column({ type: 'uuid' })
  deliveryId: string;

  @ManyToOne(() => Delivery, (d) => d.items, { onDelete: 'CASCADE', orphanedRowAction: 'delete' })
  @JoinColumn({ name: 'deliveryId' })
  delivery: Relation<Delivery>;

  @Index('IDX_delivery_items_material')
  @Column({ type: 'uuid' })
  materialId: string;

  @ManyToOne(() => Material, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'materialId' })
  material: Relation<Material>;

  @Column({ type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  /** Copied from the material when the bill is saved. */
  @Column({ type: 'varchar', length: 12 })
  unit: MaterialUnit;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  unitPrice: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'integer', default: 0 })
  sortOrder: number;
}
