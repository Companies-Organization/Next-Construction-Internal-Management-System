import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, type Relation } from 'typeorm';
import { SUPPLIER_STATUSES, type SupplierStatus } from '@/lib/suppliers';
import { AuditedEntity } from './base.entity';
import { SupplierPhone } from './supplier-phone.entity';
import { SupplierType } from './supplier-type.entity';

/** A hardware shop, sand / metal supplier, transporter… that we buy materials from. */
@Entity({ name: 'suppliers' })
@Index('IDX_suppliers_location', ['province', 'district', 'city'])
export class Supplier extends AuditedEntity {
  @Index('UQ_suppliers_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  supplierNo: string;

  @Index('IDX_suppliers_name')
  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'uuid' })
  typeId: string;

  @ManyToOne(() => SupplierType, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'typeId' })
  type: Relation<SupplierType>;

  @Column({ type: 'varchar', length: 150 })
  ownerName: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  addressLine: string | null;

  @Column({ type: 'varchar', length: 80 })
  city: string;

  @Column({ type: 'varchar', length: 40 })
  district: string;

  @Column({ type: 'varchar', length: 40 })
  province: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  bankName: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  bankBranch: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  bankAccountName: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  bankAccountNo: string | null;

  @Column({ type: 'enum', enum: SUPPLIER_STATUSES, enumName: 'supplier_status', default: 'ACTIVE' })
  status: SupplierStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @OneToMany(() => SupplierPhone, (p) => p.supplier, { cascade: true })
  phones: Relation<SupplierPhone>[];
}
