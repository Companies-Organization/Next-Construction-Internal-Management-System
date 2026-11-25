import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { LOCATION_TYPES, type LocationType } from '@/lib/machines';
import { AuditedEntity } from './base.entity';
import { Employee } from './employee.entity';
import { Machine } from './machine.entity';
import { Site } from './site.entity';

/** One move of a machine from one place to another. The first row is where it started. */
@Entity({ name: 'machine_movements' })
@Index('IDX_machine_movements_machine', ['machineId', 'movedOn'])
@Check(
  'CHK_movement_from',
  `("fromType" IS NULL AND "fromSiteId" IS NULL) OR ("fromType" = 'SITE') = ("fromSiteId" IS NOT NULL)`,
)
@Check('CHK_movement_to', `("toType" = 'SITE') = ("toSiteId" IS NOT NULL)`)
export class MachineMovement extends AuditedEntity {
  @Column({ type: 'uuid' })
  machineId: string;

  @ManyToOne(() => Machine, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'machineId' })
  machine: Relation<Machine>;

  @Column({ type: 'date' })
  movedOn: string;

  /** Null for the first row (the machine's starting place). */
  @Column({ type: 'enum', enum: LOCATION_TYPES, enumName: 'location_type', nullable: true })
  fromType: LocationType | null;

  @Index('IDX_machine_movements_from_site')
  @Column({ type: 'uuid', nullable: true })
  fromSiteId: string | null;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'fromSiteId' })
  fromSite: Relation<Site> | null;

  @Column({ type: 'enum', enum: LOCATION_TYPES, enumName: 'location_type' })
  toType: LocationType;

  @Index('IDX_machine_movements_to_site')
  @Column({ type: 'uuid', nullable: true })
  toSiteId: string | null;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'toSiteId' })
  toSite: Relation<Site> | null;

  /** Driver / operator who moved it (optional). */
  @Index('IDX_machine_movements_mover')
  @Column({ type: 'uuid', nullable: true })
  movedByEmployeeId: string | null;

  @ManyToOne(() => Employee, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'movedByEmployeeId' })
  movedByEmployee: Relation<Employee> | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  reason: string | null;
}
