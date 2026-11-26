import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { User } from './user.entity';

/**
 * One refresh token. Only a SHA-256 hash of the token is stored. Tokens of one sign-in
 * share a `sessionId` (a "family"); each refresh retires the token and issues the next.
 * Re-using a retired token means it was copied, so the whole family is revoked.
 */
@Entity({ name: 'refresh_tokens' })
@Index('IDX_refresh_tokens_session', ['sessionId'])
@Index('IDX_refresh_tokens_user', ['userId', 'revokedAt'])
export class RefreshToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;

  /** Same for every token of one sign-in. */
  @Column({ type: 'uuid' })
  sessionId: string;

  @Index('UQ_refresh_tokens_hash', { unique: true })
  @Column({ type: 'char', length: 64 })
  tokenHash: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  /** When this sign-in started (copied along the family). */
  @Column({ type: 'timestamptz' })
  sessionStartedAt: Date;

  /** Sliding expiry of this token. */
  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  /** Hard end of the whole sign-in. */
  @Column({ type: 'timestamptz' })
  sessionExpiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  /** ROTATED, LOGOUT, LOGOUT_ALL, REUSE_DETECTED, PASSWORD_CHANGED, USER_DISABLED, ADMIN… */
  @Column({ type: 'varchar', length: 30, nullable: true })
  revokedReason: string | null;

  /** The token that replaced this one when it was rotated. */
  @Column({ type: 'uuid', nullable: true })
  replacedById: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  userAgent: string | null;
}
