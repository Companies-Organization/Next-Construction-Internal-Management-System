import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import {
  LOCATION_TYPES,
  MACHINE_STATUSES,
  METER_UNITS,
  type LocationType,
  type MachineStatus,
  type MeterUnit,
} from '@/lib/machines';
import { AuditedEntity } from './base.entity';
import { MachineCategory } from './machine-category.entity';
import { Site } from './site.entity';

/**
 * A machine, vehicle or tool we own. Location and status only change through
 * movements and status changes, so every change has a history row.
 */
@Entity({ name: 'machines' })
@Index('IDX_machines_status', ['status'])
@Index('IDX_machines_location', ['locationType', 'siteId'])
@Index('UQ_machines_serial', ['serialNo'], {
  unique: true,
  where: '"serialNo" IS NOT NULL AND "deletedAt" IS NULL',
})
@Index('UQ_machines_registration', ['registrationNo'], {
  unique: true,
  where: '"registrationNo" IS NOT NULL AND "deletedAt" IS NULL',
})
@Check('CHK_machines_location', `("locationType" = 'SITE') = ("siteId" IS NOT NULL)`)
@Check('CHK_machines_money', `"purchasePrice" IS NULL OR "purchasePrice" >= 0`)
@Check('CHK_machines_charge', `"chargeSiteId" IS NULL OR COALESCE("purchasePrice", 0) > 0`)
export class Machine extends AuditedEntity {
  @Index('UQ_machines_machine_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  machineNo: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Index('IDX_machines_category')
  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => MachineCategory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'categoryId' })
  category: Relation<MachineCategory>;

  @Column({ type: 'varchar', length: 60, nullable: true })
  brand: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  model: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  serialNo: string | null;

  /** Vehicle registration, stored upper-case without spaces, e.g. "CAB1234". */
  @Column({ type: 'varchar', length: 20, nullable: true })
  registrationNo: string | null;

  @Column({ type: 'date', nullable: true })
  purchaseDate: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  purchasePrice: string | null;

  /** The site that pays the full purchase price (Machine purchase in its costs); null: company asset. */
  @Index('IDX_machines_charge_site')
  @Column({ type: 'uuid', nullable: true })
  chargeSiteId: string | null;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'chargeSiteId' })
  chargeSite: Relation<Site> | null;

  /** Seller name (suppliers get their own module later). */
  @Column({ type: 'varchar', length: 120, nullable: true })
  purchasedFrom: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  purchaseLocation: string | null;

  @Column({ type: 'date', nullable: true })
  warrantyUntil: string | null;

  @Column({ type: 'enum', enum: METER_UNITS, enumName: 'meter_unit', default: 'NONE' })
  meterUnit: MeterUnit;

  /** Latest known hours / km. Never goes down. */
  @Column({ type: 'numeric', precision: 12, scale: 1, nullable: true })
  meterReading: string | null;

  @Column({ type: 'date', nullable: true })
  nextServiceDate: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 1, nullable: true })
  nextServiceMeter: string | null;

  @Column({ type: 'enum', enum: MACHINE_STATUSES, enumName: 'machine_status', default: 'WORKING' })
  status: MachineStatus;

  /** Where it is now (for Missing/Lost: where it was last seen). */
  @Column({ type: 'enum', enum: LOCATION_TYPES, enumName: 'location_type', default: 'STORE' })
  locationType: LocationType;

  @Column({ type: 'uuid', nullable: true })
  siteId: string | null;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site> | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  conditionNotes: string | null;

  @Column({ type: 'uuid', array: true, default: () => "'{}'" })
  photoFileIds: string[];

  @Column({ type: 'text', nullable: true })
  notes: string | null;
}
