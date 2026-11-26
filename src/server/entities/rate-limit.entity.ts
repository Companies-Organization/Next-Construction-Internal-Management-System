import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Fixed-window counters for limits that must survive restarts and work across servers. */
@Entity({ name: 'rate_limits' })
export class RateLimitCounter {
  /** e.g. "login:ip:203.0.113.5" */
  @PrimaryColumn({ type: 'varchar', length: 200 })
  key: string;

  @Column({ type: 'integer' })
  count: number;

  @Column({ type: 'timestamptz' })
  resetAt: Date;
}
