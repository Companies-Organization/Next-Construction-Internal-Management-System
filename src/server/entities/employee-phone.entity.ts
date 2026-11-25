import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { PHONE_LABELS, type PhoneLabel } from '@/lib/phone';
import { Employee } from './employee.entity';

@Entity({ name: 'employee_phones' })
export class EmployeePhone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_employee_phones_employee')
  @Column({ type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, (e) => e.phones, { onDelete: 'CASCADE', orphanedRowAction: 'delete' })
  @JoinColumn({ name: 'employeeId' })
  employee: Relation<Employee>;

  /** E.164, e.g. +94771234567 */
  @Index('IDX_employee_phones_number')
  @Column({ type: 'varchar', length: 20 })
  number: string;

  @Column({ type: 'enum', enum: PHONE_LABELS, enumName: 'phone_label' })
  label: PhoneLabel;

  @Column({ type: 'boolean', default: false })
  isPrimary: boolean;

  @Column({ type: 'integer', default: 0 })
  sortOrder: number;
}
