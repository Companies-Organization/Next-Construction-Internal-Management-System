import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditedEntity } from './base.entity';
import { MachineHire } from './machine-hire.entity';

/** A day a rented machine worked. One row per hire per day; unticking soft-deletes it. */
@Entity({ name: 'machine_hire_days' })
@Index('UQ_machine_hire_days_hire_date', ['hireId', 'date'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
@Check('CHK_machine_hire_days_hours', `"hours" IS NULL OR ("hours" > 0 AND "hours" <= 24)`)
export class MachineHireDay extends AuditedEntity {
  @Column({ type: 'uuid' })
  hireId: string;

  @ManyToOne(() => MachineHire, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'hireId' })
  hire: Relation<MachineHire>;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'numeric', precision: 4, scale: 1, nullable: true })
  hours: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  note: string | null;
}
