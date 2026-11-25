import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditedEntity } from './base.entity';
import { Supplier } from './supplier.entity';

/** A supplier's driver or contact who brings deliveries. Archived, never deleted once used. */
@Entity({ name: 'supplier_drivers' })
@Index('IDX_supplier_drivers_supplier', ['supplierId'])
export class SupplierDriver extends AuditedEntity {
  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Supplier, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'supplierId' })
  supplier: Relation<Supplier>;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  /** E.164 */
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  /** e.g. "LB-4521" */
  @Column({ type: 'varchar', length: 20, nullable: true })
  vehicleNo: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  notes: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
