import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { MAINTENANCE_TYPES, type MaintenanceType } from '@/lib/machines';
import { AuditedEntity } from './base.entity';
import { Machine } from './machine.entity';
import { Site } from './site.entity';

/** A service, repair or inspection, with its cost. */
@Entity({ name: 'machine_maintenance' })
@Index('IDX_machine_maintenance_machine', ['machineId', 'date'])
@Check('CHK_maintenance_cost', `"cost" >= 0`)
export class MachineMaintenance extends AuditedEntity {
  @Column({ type: 'uuid' })
  machineId: string;

  @ManyToOne(() => Machine, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'machineId' })
  machine: Relation<Machine>;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'enum', enum: MAINTENANCE_TYPES, enumName: 'maintenance_type' })
  type: MaintenanceType;

  @Column({ type: 'varchar', length: 500 })
  description: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  cost: string;

  /** Repair shop / mechanic. */
  @Column({ type: 'varchar', length: 120, nullable: true })
  vendor: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 1, nullable: true })
  meterReading: string | null;

  @Column({ type: 'date', nullable: true })
  nextServiceDate: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 1, nullable: true })
  nextServiceMeter: string | null;

  /** Photo/PDF of the bill. */
  @Column({ type: 'uuid', nullable: true })
  billFileId: string | null;

  /** The site that pays for this work, chosen when it is recorded. Null: no site. */
  @Index('IDX_machine_maintenance_site')
  @Column({ type: 'uuid', nullable: true })
  siteId: string | null;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site> | null;
}
