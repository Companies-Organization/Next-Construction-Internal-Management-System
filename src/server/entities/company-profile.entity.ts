import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditedEntity } from './base.entity';
import { StoredFile } from './stored-file.entity';

/**
 * The company letterhead printed on proposals, quotations and invoices. Exactly one row: the
 * `singleton` column is always true and unique.
 */
@Entity({ name: 'company_profile' })
@Index('UQ_company_profile_singleton', ['singleton'], { unique: true })
@Check('CHK_company_profile_singleton', `"singleton" = true`)
export class CompanyProfile extends AuditedEntity {
  @Column({ type: 'boolean', default: true })
  singleton: boolean;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  addressLine: string | null;

  @Column({ type: 'varchar', array: true, default: () => "'{}'" })
  phones: string[];

  @Column({ type: 'varchar', length: 150, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  website: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  vatNo: string | null;

  @Column({ type: 'text', nullable: true })
  bankDetails: string | null;

  /** Copied into every new draft. */
  @Column({ type: 'text', nullable: true })
  defaultTerms: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  footer: string | null;

  @Column({ type: 'uuid', nullable: true })
  logoFileId: string | null;

  @ManyToOne(() => StoredFile, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'logoFileId' })
  logoFile: Relation<StoredFile> | null;
}
