import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditedEntity } from './base.entity';
import { Site } from './site.entity';

/** Extra work agreed after the contract. Adds to what the client owes for the site. */
@Check('CHK_variation_amount', `"amount" > 0`)
@Entity({ name: 'site_variations' })
export class SiteVariation extends AuditedEntity {
  @Index('IDX_site_variations_site')
  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site>;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'varchar', length: 300 })
  description: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;
}
