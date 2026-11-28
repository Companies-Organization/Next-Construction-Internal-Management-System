import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditedEntity } from './base.entity';
import { Site } from './site.entity';

/**
 * One task in a site's work plan. A one-day task has the same start and end date. The admin
 * writes the plan; the admin or the site's supervisor marks a task done (`doneAt`, who in
 * `doneByName`, kept as text so it survives a renamed user).
 */
@Entity({ name: 'site_plan_tasks' })
@Index('IDX_site_plan_tasks_site', ['siteId', 'startDate'])
@Check('CHK_site_plan_tasks_dates', `"endDate" >= "startDate"`)
@Check('CHK_site_plan_tasks_done', `("doneAt" IS NULL) = ("doneByName" IS NULL)`)
export class SitePlanTask extends AuditedEntity {
  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site>;

  @Column({ type: 'varchar', length: 150 })
  title: string;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  details: string | null;

  @Column({ type: 'date' })
  startDate: string;

  @Column({ type: 'date' })
  endDate: string;

  /** Lower first on the same day. */
  @Column({ type: 'integer', default: 0 })
  sortOrder: number;

  @Column({ type: 'timestamptz', nullable: true })
  doneAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  doneBy: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  doneByName: string | null;
}
