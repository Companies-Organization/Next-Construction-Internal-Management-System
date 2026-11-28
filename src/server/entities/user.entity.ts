import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { ROLES, type Role } from '@/lib/auth/roles';
import { AuditedEntity } from './base.entity';
import { Client } from './client.entity';
import { Employee } from './employee.entity';

/**
 * A CLIENT user belongs to exactly one client; staff belong to none. Only a SITE_SUPERVISOR may be
 * linked to an employee (the site's `supervisorId`), and one employee has one live account.
 */
@Check('CHK_users_client', `("role" = 'CLIENT') = ("clientId" IS NOT NULL)`)
@Check('CHK_users_employee', `"employeeId" IS NULL OR "role" = 'SITE_SUPERVISOR'`)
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

  /** Portal users only: the client whose sites they may see. */
  @Index('IDX_users_client')
  @Column({ type: 'uuid', nullable: true })
  clientId: string | null;

  @ManyToOne(() => Client, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'clientId' })
  client: Relation<Client> | null;

  /** Site supervisors only: the employee this account is. */
  @Index('UQ_users_employee', {
    unique: true,
    where: '"employeeId" IS NOT NULL AND "deletedAt" IS NULL',
  })
  @Column({ type: 'uuid', nullable: true })
  employeeId: string | null;

  @ManyToOne(() => Employee, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'employeeId' })
  employee: Relation<Employee> | null;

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
