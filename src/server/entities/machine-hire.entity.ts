import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { HIRE_RATE_TYPES, type HireRateType } from '@/lib/machine-hire';
import { PAYMENT_STATUSES, type PaymentStatus } from '@/lib/sites';
import { AuditedEntity } from './base.entity';
import { Machine } from './machine.entity';
import { Site } from './site.entity';
import { Supplier } from './supplier.entity';

/**
 * A machine rented from a supplier for a site: a supplier bill that grows (per day used, per month)
 * or is fixed. No total is stored; the charge is always worked out (`src/lib/machine-hire.ts`).
 * Never deleted: a wrong entry is VOIDED with a reason, only while nothing is paid against it.
 */
@Entity({ name: 'machine_hires' })
@Check('CHK_machine_hires_rate', `"rate" > 0`)
@Check(
  'CHK_machine_hires_override',
  `"totalOverride" IS NULL OR ("rateType" = 'PER_MONTH' AND "totalOverride" > 0)`,
)
@Check('CHK_machine_hires_returned', `"returnedOn" IS NULL OR "returnedOn" >= "fromDate"`)
@Index('IDX_machine_hires_supplier', ['supplierId', 'fromDate'])
@Index('IDX_machine_hires_site', ['siteId', 'fromDate'])
@Index('IDX_machine_hires_replaces', ['replacesMachineId'])
@Index('IDX_machine_hires_status', ['status'])
export class MachineHire extends AuditedEntity {
  @Index('UQ_machine_hires_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  hireNo: string;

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

  /** One of our own machines this hire stands in for (for example a broken one). */
  @Column({ type: 'uuid', nullable: true })
  replacesMachineId: string | null;

  @ManyToOne(() => Machine, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'replacesMachineId' })
  replacesMachine: Relation<Machine> | null;

  @Column({ type: 'varchar', length: 150 })
  machineDescription: string;

  /** The day it arrived. May be in the future. */
  @Column({ type: 'date' })
  fromDate: string;

  /** The last day it was on site; null while it is still there. */
  @Column({ type: 'date', nullable: true })
  returnedOn: string | null;

  @Column({ type: 'enum', enum: HIRE_RATE_TYPES, enumName: 'hire_rate_type' })
  rateType: HireRateType;

  /** The daily rate, the monthly rate, or the fixed amount. */
  @Column({ type: 'numeric', precision: 14, scale: 2 })
  rate: string;

  /** Per month only: the actual total, instead of days ÷ 30 × rate. */
  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  totalOverride: string | null;

  /** The supplier's own bill number. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  billNo: string | null;

  @Column({ type: 'uuid', nullable: true })
  billFileId: string | null;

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
