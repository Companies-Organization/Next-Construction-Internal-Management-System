import { Entity, Index } from 'typeorm';
import { LookupEntity } from './lookup.base';

/** Heavy machinery, Vehicle, Power tool… Editable list. */
@Entity({ name: 'machine_categories' })
@Index('UQ_machine_categories_name', ['name'], { unique: true, where: '"deletedAt" IS NULL' })
export class MachineCategory extends LookupEntity {}
