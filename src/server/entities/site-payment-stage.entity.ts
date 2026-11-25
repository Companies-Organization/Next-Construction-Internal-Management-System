import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { STAGE_BASES, type StageBasis } from '@/lib/sites';
import { Site } from './site.entity';

/**
 * One instalment of a site's payment plan (e.g. "Advance 30%").
 * `amount` is the resolved LKR amount; for PERCENT stages it is recalculated whenever
 * the plan or the contract value changes. All stages together equal the contract value.
 */
@Check('CHK_stage_amount', `"amount" >= 0`)
@Entity({ name: 'site_payment_stages' })
export class SitePaymentStage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_site_payment_stages_site')
  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, (s) => s.stages, { onDelete: 'CASCADE', orphanedRowAction: 'delete' })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site>;

  @Column({ type: 'integer' })
  sortOrder: number;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'enum', enum: STAGE_BASES, enumName: 'stage_basis' })
  basis: StageBasis;

  /** For PERCENT stages, e.g. 30.000. */
  @Column({ type: 'numeric', precision: 6, scale: 3, nullable: true })
  percent: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  /** What must be done before this is due, e.g. "Slab cast". */
  @Column({ type: 'varchar', length: 200, nullable: true })
  milestone: string | null;
}
