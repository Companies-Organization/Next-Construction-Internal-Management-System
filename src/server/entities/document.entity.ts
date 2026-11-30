import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import {
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  type DocumentStatus,
  type DocumentType,
  type Letterhead,
} from '@/lib/documents';
import { AuditedEntity } from './base.entity';
import { Client } from './client.entity';
import { Site } from './site.entity';
import { StoredFile } from './stored-file.entity';

/**
 * A proposal, quotation or invoice, one revision per row. The number is taken when revision 1 is
 * issued and shared by its later revisions. Issued rows never change; a mistake is revised or
 * VOIDED. Only drafts are soft-deleted. (Named SalesDocument: `Document` clashes with the DOM.)
 */
@Entity({ name: 'documents' })
@Check(
  'CHK_documents_money',
  `"subtotal" >= 0 AND "discount" >= 0 AND "vatAmount" >= 0 AND "total" >= 0 AND "discount" <= "subtotal"`,
)
@Check('CHK_documents_vat', `"vatPercent" IS NULL OR "vatPercent" BETWEEN 0 AND 100`)
@Check('CHK_documents_revision', `"revision" >= 1`)
@Check('CHK_documents_number', `"number" IS NOT NULL OR ("status" = 'DRAFT' AND "revision" = 1)`)
@Check(
  'CHK_documents_issued',
  `"status" = 'DRAFT' OR ("issuedAt" IS NOT NULL AND "issueDate" IS NOT NULL AND "number" IS NOT NULL)`,
)
@Check(
  'CHK_documents_void',
  `("status" = 'VOIDED') = ("voidedAt" IS NOT NULL) AND ("status" <> 'VOIDED' OR "voidReason" IS NOT NULL)`,
)
@Index('UQ_documents_number_rev', ['type', 'number', 'revision'], {
  unique: true,
  where: `"number" IS NOT NULL AND "deletedAt" IS NULL`,
})
@Index('UQ_documents_one_issued', ['type', 'number'], {
  unique: true,
  where: `"status" = 'ISSUED'`,
})
@Index('UQ_documents_open_revision', ['type', 'number'], {
  unique: true,
  where: `"status" = 'DRAFT' AND "number" IS NOT NULL AND "deletedAt" IS NULL`,
})
@Index('UQ_documents_source', ['sourceDocumentId'], {
  unique: true,
  where: `"sourceDocumentId" IS NOT NULL AND "previousRevisionId" IS NULL AND "status" IN ('DRAFT', 'ISSUED') AND "deletedAt" IS NULL`,
})
@Index('IDX_documents_status_type', ['status', 'type'])
@Index('IDX_documents_client', ['clientId'])
@Index('IDX_documents_site', ['siteId'])
export class SalesDocument extends AuditedEntity {
  @Column({ type: 'enum', enum: DOCUMENT_TYPES, enumName: 'document_type' })
  type: DocumentType;

  @Column({ type: 'enum', enum: DOCUMENT_STATUSES, enumName: 'document_status', default: 'DRAFT' })
  status: DocumentStatus;

  /** PRO-0001, QUO-0001, INV-0001. Null until revision 1 is issued. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  number: string | null;

  @Column({ type: 'integer', default: 1 })
  revision: number;

  @Column({ type: 'uuid', nullable: true })
  clientId: string | null;

  @ManyToOne(() => Client, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'clientId' })
  client: Relation<Client> | null;

  @Column({ type: 'uuid', nullable: true })
  siteId: string | null;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site> | null;

  /** What prints under "To". Filled from the client when picked, then editable. */
  @Column({ type: 'text' })
  toBlock: string;

  @Column({ type: 'varchar', length: 150 })
  title: string;

  @Column({ type: 'date', nullable: true })
  issueDate: string | null;

  @Column({ type: 'date', nullable: true })
  validUntil: string | null;

  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  @Column({ type: 'text', nullable: true })
  scope: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  subtotal: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  discount: string;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  vatPercent: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  vatAmount: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'text', nullable: true })
  terms: string | null;

  /** The quotation an invoice was made from. */
  @Column({ type: 'uuid', nullable: true })
  sourceDocumentId: string | null;

  @ManyToOne(() => SalesDocument, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'sourceDocumentId' })
  sourceDocument: Relation<SalesDocument> | null;

  @Column({ type: 'uuid', nullable: true })
  previousRevisionId: string | null;

  @ManyToOne(() => SalesDocument, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'previousRevisionId' })
  previousRevision: Relation<SalesDocument> | null;

  /** The letterhead as it was when this document was issued. */
  @Column({ type: 'jsonb', nullable: true })
  letterhead: Letterhead | null;

  @Column({ type: 'uuid', nullable: true })
  logoFileId: string | null;

  @ManyToOne(() => StoredFile, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'logoFileId' })
  logoFile: Relation<StoredFile> | null;

  @Column({ type: 'timestamptz', nullable: true })
  issuedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  issuedBy: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  issuedByName: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  voidedAt: Date | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  voidedByName: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  voidReason: string | null;
}
