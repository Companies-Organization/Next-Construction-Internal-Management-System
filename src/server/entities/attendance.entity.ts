import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { ATTENDANCE_STATUSES, type AttendanceStatus } from '@/lib/attendance';
import { AuditedEntity } from './base.entity';
import { Employee } from './employee.entity';
import { SiteAssignment } from './site-assignment.entity';
import { Site } from './site.entity';

/** One employee's day. At most one row per employee per date (so one site per day). */
@Entity({ name: 'attendance' })
@Index('UQ_attendance_employee_date', ['employeeId', 'date'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
@Index('IDX_attendance_site_date', ['siteId', 'date'])
@Check(
  'CHK_attendance_times',
  `"checkOut" IS NULL OR ("checkIn" IS NOT NULL AND "checkOut" > "checkIn")`,
)
@Check(
  'CHK_attendance_minutes',
  `"otMinutes" >= 0 AND ("workedMinutes" IS NULL OR "workedMinutes" >= 0) AND "breakMinutes" >= 0`,
)
export class Attendance extends AuditedEntity {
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

  /** The assignment that covers this day. */
  @Index('IDX_attendance_assignment')
  @Column({ type: 'uuid' })
  assignmentId: string;

  @ManyToOne(() => SiteAssignment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'assignmentId' })
  assignment: Relation<SiteAssignment>;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'enum', enum: ATTENDANCE_STATUSES, enumName: 'attendance_status' })
  status: AttendanceStatus;

  @Column({ type: 'time', nullable: true })
  checkIn: string | null;

  @Column({ type: 'time', nullable: true })
  checkOut: string | null;

  @Column({ type: 'smallint', default: 60 })
  breakMinutes: number;

  /** Paid minutes after the break; null while still checked in. */
  @Column({ type: 'smallint', nullable: true })
  workedMinutes: number | null;

  @Column({ type: 'smallint', default: 0 })
  otMinutes: number;

  /** Share of a day's pay: 1.00, 0.50 or 0.00. */
  @Column({ type: 'numeric', precision: 3, scale: 2 })
  dayFraction: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  notes: string | null;
}
