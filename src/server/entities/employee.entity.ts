import {
  Column,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import {
  EMPLOYEE_STATUSES,
  EMPLOYMENT_TYPES,
  GENDERS,
  SKILL_LEVELS,
  type EmployeeStatus,
  type EmploymentType,
  type Gender,
  type SkillLevel,
} from '@/lib/employees';
import { AuditedEntity } from './base.entity';
import { EmployeePhone } from './employee-phone.entity';
import { EmployeeType } from './employee-type.entity';

@Entity({ name: 'employees' })
@Index('IDX_employees_status', ['status'])
@Index('IDX_employees_location', ['province', 'district', 'city'])
export class Employee extends AuditedEntity {
  /** Business number, e.g. EMP-0001. From a DB sequence; never reused. */
  @Index('UQ_employees_employee_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  employeeNo: string;

  @Column({ type: 'varchar', length: 80 })
  firstName: string;

  @Column({ type: 'varchar', length: 80 })
  lastName: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  nameWithInitials: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  callingName: string | null;

  /** Normalised NIC (old 10-char or new 12-digit). */
  @Index('UQ_employees_nic', { unique: true, where: '"deletedAt" IS NULL' })
  @Column({ type: 'varchar', length: 12 })
  nic: string;

  /** YYYY-MM-DD */
  @Column({ type: 'date' })
  dateOfBirth: string;

  @Column({ type: 'enum', enum: GENDERS, enumName: 'gender' })
  gender: Gender;

  @Index('IDX_employees_primary_type')
  @Column({ type: 'uuid' })
  primaryTypeId: string;

  @ManyToOne(() => EmployeeType, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'primaryTypeId' })
  primaryType: Relation<EmployeeType>;

  /** Extra trades this person can also do. */
  @ManyToMany(() => EmployeeType)
  @JoinTable({
    name: 'employee_skills',
    joinColumn: { name: 'employeeId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'employeeTypeId', referencedColumnName: 'id' },
  })
  skills: Relation<EmployeeType>[];

  @Column({ type: 'enum', enum: SKILL_LEVELS, enumName: 'skill_level' })
  skillLevel: SkillLevel;

  @Column({ type: 'enum', enum: EMPLOYMENT_TYPES, enumName: 'employment_type' })
  employmentType: EmploymentType;

  /** Daily rate (daily wage) or monthly salary, in LKR. */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  payRate: string;

  /** Optional fixed OT rate per hour (LKR); otherwise calculated from the pay rate. */
  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  otHourlyRate: string | null;

  @Column({ type: 'date' })
  joinDate: string;

  @Column({ type: 'date', nullable: true })
  leftDate: string | null;

  @Column({ type: 'enum', enum: EMPLOYEE_STATUSES, enumName: 'employee_status', default: 'ACTIVE' })
  status: EmployeeStatus;

  @Column({ type: 'boolean', default: false })
  doNotRehire: boolean;

  @Column({ type: 'varchar', length: 500, nullable: true })
  doNotRehireReason: string | null;

  @Column({ type: 'varchar', length: 255 })
  addressLine: string;

  @Column({ type: 'varchar', length: 80 })
  city: string;

  @Column({ type: 'varchar', length: 40 })
  district: string;

  @Column({ type: 'varchar', length: 40 })
  province: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  emergencyContactName: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  emergencyContactPhone: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  emergencyContactRelationship: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  bankName: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  bankBranch: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  bankAccountNo: string | null;

  @Column({ type: 'uuid', nullable: true })
  photoFileId: string | null;

  @Column({ type: 'uuid', nullable: true })
  nicFrontFileId: string | null;

  @Column({ type: 'uuid', nullable: true })
  nicBackFileId: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @OneToMany(() => EmployeePhone, (p) => p.employee, { cascade: true })
  phones: Relation<EmployeePhone>[];
}
