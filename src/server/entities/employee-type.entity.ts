import { Entity, Index } from 'typeorm';
import { LookupEntity } from './lookup.base';

/** Trade / job type, e.g. Mason, Tile Layer. Editable list. */
@Entity({ name: 'employee_types' })
@Index('UQ_employee_types_name', ['name'], { unique: true, where: '"deletedAt" IS NULL' })
export class EmployeeType extends LookupEntity {}
