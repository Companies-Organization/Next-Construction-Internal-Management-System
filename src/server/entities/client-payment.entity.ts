import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type PaymentMethod,
  type PaymentStatus,
} from '@/lib/sites';
import { AuditedEntity } from './base.entity';
import { Client } from './client.entity';
import { Site } from './site.entity';
import { SitePaymentStage } from './site-payment-stage.entity';
import { SiteVariation } from './site-variation.entity';

/**
 * Money received from a client for a site. Never deleted: a wrong entry is VOIDED
 * with a reason and stops counting in totals. Receipt numbers are never reused.
 */
@Check('CHK_payment_amount', `"amount" > 0`)
@Check('CHK_payment_target', `"stageId" IS NULL OR "variationId" IS NULL`)
@Entity({ name: 'client_payments' })
@Index('IDX_client_payments_site', ['siteId', 'status'])
@Index('IDX_client_payments_client', ['clientId', 'status'])
export class ClientPayment extends AuditedEntity {
  @Index('UQ_client_payments_receipt_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  receiptNo: string;

  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site>;

  /** Copied from the site so client history does not depend on joins. */
  @Column({ type: 'uuid' })
  clientId: string;

  @ManyToOne(() => Client, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'clientId' })
  client: Relation<Client>;

  /** The plan stage this pays (optional). */
  @Index('IDX_client_payments_stage')
  @Column({ type: 'uuid', nullable: true })
  stageId: string | null;

  @ManyToOne(() => SitePaymentStage, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'stageId' })
  stage: Relation<SitePaymentStage> | null;

  /** The extra-work item this pays (optional). */
  @Index('IDX_client_payments_variation')
  @Column({ type: 'uuid', nullable: true })
  variationId: string | null;

  @ManyToOne(() => SiteVariation, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'variationId' })
  variation: Relation<SiteVariation> | null;

  @Column({ type: 'date' })
  paymentDate: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'enum', enum: PAYMENT_METHODS, enumName: 'payment_method' })
  method: PaymentMethod;

  /** Bank transfer reference. */
  @Column({ type: 'varchar', length: 60, nullable: true })
  referenceNo: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  chequeNo: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  chequeBank: string | null;

  @Column({ type: 'date', nullable: true })
  chequeDate: string | null;

  /** Photo/PDF of the bank slip or cheque. */
  @Column({ type: 'uuid', nullable: true })
  slipFileId: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'enum', enum: PAYMENT_STATUSES, enumName: 'payment_status', default: 'RECORDED' })
  status: PaymentStatus;

  @Column({ type: 'timestamptz', nullable: true })
  voidedAt: Date | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  voidedByName: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  voidReason: string | null;
}
