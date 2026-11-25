import { Entity, Index } from 'typeorm';
import { LookupEntity } from './lookup.base';

/** What a supplier sells, e.g. "Sand" or "Hardware". Editable list. */
@Entity({ name: 'supplier_types' })
@Index('UQ_supplier_types_name', ['name'], { unique: true, where: '"deletedAt" IS NULL' })
export class SupplierType extends LookupEntity {}
