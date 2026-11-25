import {
  Check,
  Column,
  Entity,
  Exclusion,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { AuditedEntity } from './base.entity';
import { Employee } from './employee.entity';
import { Site } from './site.entity';

/**
 * An employee working on a site for a period. An open end date means "until further notice".
 * The database refuses overlapping periods for the same employee, so nobody can be on two
 * sites on the same day.
 */
@Entity({ name: 'site_assignments' })
@Index('IDX_site_assignments_site', ['siteId', 'startDate'])
@Index('IDX_site_assignments_employee', ['employeeId', 'startDate'])
@Check('CHK_site_assignments_dates', `"endDate" IS NULL OR "endDate" >= "startDate"`)
@Exclusion(
  'EXCL_site_assignments_no_overlap',
  `USING gist ("employeeId" WITH =, daterange("startDate", "endDate", '[]') WITH &&) WHERE ("deletedAt" IS NULL)`,
)
export class SiteAssignment extends AuditedEntity {
  @Column({ type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'employeeId' })
  employee: Relation<Employee>;

  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site>;

  @Column({ type: 'date' })
  startDate: string;

  /** Last working day on the site; null = still there. */
  @Column({ type: 'date', nullable: true })
  endDate: string | null;

  /** e.g. "Mason", "Foreman" (defaults to the employee's type). */
  @Column({ type: 'varchar', length: 60, nullable: true })
  roleOnSite: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  notes: string | null;
}
