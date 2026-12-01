import { Entity, Index } from 'typeorm';
import { LookupEntity } from './lookup.base';

/** What a site expense was for, e.g. "Fuel" or "Food & tea". Editable list. */
@Entity({ name: 'expense_types' })
@Index('UQ_expense_types_name', ['name'], { unique: true, where: '"deletedAt" IS NULL' })
export class ExpenseType extends LookupEntity {}
