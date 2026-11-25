import { Column, Entity, Index } from 'typeorm';
import { ROLES, type Role } from '@/lib/auth/roles';
import { AuditedEntity } from './base.entity';

@Entity({ name: 'users' })
export class User extends AuditedEntity {
  /** Stored lower-case. */
  @Index('UQ_users_username', { unique: true, where: '"deletedAt" IS NULL' })
  @Column({ type: 'varchar', length: 50 })
  username: string;

  /** Optional: some site supervisors may not have email. Stored lower-case. */
  @Index('UQ_users_email', { unique: true, where: '"email" IS NOT NULL AND "deletedAt" IS NULL' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 150 })
  fullName: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 255, select: false })
  passwordHash: string;

  @Column({ type: 'enum', enum: ROLES, enumName: 'user_role' })
  role: Role;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'boolean', default: false })
  mustChangePassword: boolean;

  /** Bumped on password change/reset/disable so existing session tokens stop working. */
  @Column({ type: 'integer', default: 0 })
  tokenVersion: number;

  @Column({ type: 'integer', default: 0 })
  failedLoginCount: number;

  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;
}
