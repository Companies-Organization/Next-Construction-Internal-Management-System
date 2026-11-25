import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditedEntity } from './base.entity';
import { PayRunLine } from './pay-run-line.entity';
import { Site } from './site.entity';

/** The part of a pay run line earned on one site: labour cost per site. */
@Entity({ name: 'pay_run_line_sites' })
@Index('UQ_pay_run_line_sites_line_site', ['lineId', 'siteId'], { unique: true })
@Index('IDX_pay_run_line_sites_site', ['siteId'])
export class PayRunLineSite extends AuditedEntity {
  @Column({ type: 'uuid' })
  lineId: string;

  @ManyToOne(() => PayRunLine, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'lineId' })
  line: Relation<PayRunLine>;

  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site>;

  @Column({ type: 'numeric', precision: 6, scale: 2 })
  paidDays: string;

  @Column({ type: 'integer' })
  workedMinutes: number;

  @Column({ type: 'integer' })
  otMinutes: number;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  basicPay: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  otPay: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;
}
