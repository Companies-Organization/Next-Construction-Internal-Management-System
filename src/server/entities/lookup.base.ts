import { Column } from 'typeorm';
import { AuditedEntity } from './base.entity';

/**
 * An editable list value (employee type, site work type, contract type…).
 * Subclasses add a class-level unique index on `name`.
 */
export abstract class LookupEntity extends AuditedEntity {
  @Column({ type: 'varchar', length: 60 })
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string | null;

  /** Archived values stay on old records but cannot be chosen for new ones. */
  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'integer', default: 0 })
  sortOrder: number;
}
