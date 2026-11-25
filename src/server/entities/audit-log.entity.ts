import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Append-only. Never soft-deleted or updated. */
@Entity({ name: 'audit_logs' })
@Index('IDX_audit_logs_entity', ['entityType', 'entityId'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_audit_logs_created_at')
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  /** Acting user; null for system jobs. */
  @Index('IDX_audit_logs_user')
  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  /** Denormalised so the log stays readable if the user is later removed. */
  @Column({ type: 'varchar', length: 150, nullable: true })
  userName: string | null;

  @Column({ type: 'varchar', length: 60 })
  entityType: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  entityId: string | null;

  /** e.g. CREATE, UPDATE, DELETE, LOGIN, LOGIN_FAILED, PASSWORD_RESET */
  @Column({ type: 'varchar', length: 40 })
  action: string;

  @Column({ type: 'jsonb', nullable: true })
  oldValue: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  newValue: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;
}
