import { Column, Entity, Index } from 'typeorm';
import { LookupEntity } from './lookup.base';

/** How a site is contracted, e.g. "Labour only". Editable list. */
@Entity({ name: 'contract_types' })
@Index('UQ_contract_types_name', ['name'], { unique: true, where: '"deletedAt" IS NULL' })
export class ContractType extends LookupEntity {
  /**
   * True when we buy and supply the materials (full project). Later modules use this
   * to decide whether material purchases are tracked against the site.
   */
  @Column({ type: 'boolean', default: false })
  includesMaterials: boolean;
}
