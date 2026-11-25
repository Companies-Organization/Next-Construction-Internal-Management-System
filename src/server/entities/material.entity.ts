import { Column, Entity, Index } from 'typeorm';
import type { MaterialUnit } from '@/lib/suppliers';
import { LookupEntity } from './lookup.base';

/** A material we buy, e.g. "Sand", with the unit it is usually bought in. Editable list. */
@Entity({ name: 'materials' })
@Index('UQ_materials_name', ['name'], { unique: true, where: '"deletedAt" IS NULL' })
export class Material extends LookupEntity {
  @Column({ type: 'varchar', length: 12 })
  unit: MaterialUnit;
}
