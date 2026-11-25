import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { MACHINE_STATUSES, type MachineStatus } from '@/lib/machines';
import { AuditedEntity } from './base.entity';
import { Machine } from './machine.entity';

/** Every status change (broken, repaired, missing, found, lost, disposed) with who, when and why. */
@Entity({ name: 'machine_status_events' })
@Index('IDX_machine_status_events_machine', ['machineId', 'date'])
export class MachineStatusEvent extends AuditedEntity {
  @Column({ type: 'uuid' })
  machineId: string;

  @ManyToOne(() => Machine, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'machineId' })
  machine: Relation<Machine>;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'enum', enum: MACHINE_STATUSES, enumName: 'machine_status', nullable: true })
  fromStatus: MachineStatus | null;

  @Column({ type: 'enum', enum: MACHINE_STATUSES, enumName: 'machine_status' })
  toStatus: MachineStatus;

  @Column({ type: 'varchar', length: 500, nullable: true })
  reason: string | null;

  /** For Missing: where and when it was last seen, e.g. "SITE-0003 on 12/11/2026". */
  @Column({ type: 'varchar', length: 200, nullable: true })
  lastSeen: string | null;

  /** For Disposed: amount received if sold (LKR). */
  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  disposalValue: string | null;
}
