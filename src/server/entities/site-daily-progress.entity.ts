import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditedEntity } from './base.entity';
import { Site } from './site.entity';

/**
 * What was done on a site on one day: a short text, how many labourers worked, and photos.
 * One live record per site per day. The client sees these three things only, never who worked.
 */
@Entity({ name: 'site_daily_progress' })
@Index('UQ_site_daily_progress_day', ['siteId', 'workDate'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
@Check('CHK_site_daily_progress_count', `"labourerCount" BETWEEN 0 AND 999`)
@Check('CHK_site_daily_progress_photos', `cardinality("photoFileIds") <= 10`)
export class SiteDailyProgress extends AuditedEntity {
  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site>;

  @Column({ type: 'date' })
  workDate: string;

  @Column({ type: 'varchar', length: 1000 })
  description: string;

  @Column({ type: 'smallint' })
  labourerCount: number;

  /** Who saved it last, as text, so it survives a renamed or removed user. Staff screens only. */
  @Column({ type: 'varchar', length: 150 })
  savedByName: string;

  /** `PROGRESS_PHOTO` files, in the order shown. */
  @Column({ type: 'uuid', array: true, default: () => "'{}'" })
  photoFileIds: string[];
}
