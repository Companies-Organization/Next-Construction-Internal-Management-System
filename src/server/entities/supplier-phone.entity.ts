import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { PHONE_LABELS, type PhoneLabel } from '@/lib/phone';
import { Supplier } from './supplier.entity';

@Entity({ name: 'supplier_phones' })
export class SupplierPhone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_supplier_phones_supplier')
  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Supplier, (s) => s.phones, { onDelete: 'CASCADE', orphanedRowAction: 'delete' })
  @JoinColumn({ name: 'supplierId' })
  supplier: Relation<Supplier>;

  /** E.164, e.g. +94771234567 */
  @Index('IDX_supplier_phones_number')
  @Column({ type: 'varchar', length: 20 })
  number: string;

  @Column({ type: 'enum', enum: PHONE_LABELS, enumName: 'phone_label' })
  label: PhoneLabel;

  @Column({ type: 'boolean', default: false })
  isPrimary: boolean;

  @Column({ type: 'integer', default: 0 })
  sortOrder: number;
}
