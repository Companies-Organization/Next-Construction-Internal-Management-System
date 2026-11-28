import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { PAYMENT_REQUEST_STATUSES, type PaymentRequestStatus } from '@/lib/payment-requests';
import { PAYMENT_METHODS, type PaymentMethod } from '@/lib/sites';
import { AuditedEntity } from './base.entity';
import { ClientPayment } from './client-payment.entity';
import { Client } from './client.entity';
import { Site } from './site.entity';
import { SitePaymentStage } from './site-payment-stage.entity';
import { SiteVariation } from './site-variation.entity';

/**
 * "I paid, here is the slip", sent by a client from the portal. Nothing counts as money
 * received until the admin approves it: approval creates one normal `ClientPayment` (RCPT-)
 * and links it in `paymentId`. Rejected requests keep their reason; the client may send a new one.
 */
@Check('CHK_payment_requests_amount', `"amount" > 0`)
@Check(
  'CHK_payment_requests_cheque',
  `"method" <> 'CHEQUE' OR ("chequeNo" IS NOT NULL AND "chequeBank" IS NOT NULL AND "chequeDate" IS NOT NULL)`,
)
@Check('CHK_payment_requests_target', `"stageId" IS NULL OR "variationId" IS NULL`)
@Check('CHK_payment_requests_approved', `("status" = 'APPROVED') = ("paymentId" IS NOT NULL)`)
@Check(
  'CHK_payment_requests_rejected',
  `"status" <> 'REJECTED' OR ("rejectReason" IS NOT NULL AND "reviewedAt" IS NOT NULL)`,
)
@Entity({ name: 'client_payment_requests' })
@Index('IDX_payment_requests_site', ['siteId', 'status'])
@Index('IDX_payment_requests_client', ['clientId', 'status'])
export class ClientPaymentRequest extends AuditedEntity {
  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'siteId' })
  site: Relation<Site>;

  @Column({ type: 'uuid' })
  clientId: string;

  @ManyToOne(() => Client, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'clientId' })
  client: Relation<Client>;

  /** What the client says it pays (optional); the admin confirms or changes it on approval. */
  @Column({ type: 'uuid', nullable: true })
  stageId: string | null;

  @ManyToOne(() => SitePaymentStage, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'stageId' })
  stage: Relation<SitePaymentStage> | null;

  @Column({ type: 'uuid', nullable: true })
  variationId: string | null;

  @ManyToOne(() => SiteVariation, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'variationId' })
  variation: Relation<SiteVariation> | null;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'date' })
  paymentDate: string;

  @Column({ type: 'enum', enum: PAYMENT_METHODS, enumName: 'payment_method' })
  method: PaymentMethod;

  @Column({ type: 'varchar', length: 60, nullable: true })
  referenceNo: string | null;

  /** Cheque details, required when the method is CHEQUE (same as a staff-recorded payment). */
  @Column({ type: 'varchar', length: 30, nullable: true })
  chequeNo: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  chequeBank: string | null;

  @Column({ type: 'date', nullable: true })
  chequeDate: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note: string | null;

  /** The uploaded slip (required). One slip, one request: unique. */
  @Index('UQ_payment_requests_slip', { unique: true })
  @Column({ type: 'uuid' })
  slipFileId: string;

  @Column({
    type: 'enum',
    enum: PAYMENT_REQUEST_STATUSES,
    enumName: 'payment_request_status',
    default: 'SUBMITTED',
  })
  status: PaymentRequestStatus;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  reviewedByName: string | null;

  /** Shown to the client. */
  @Column({ type: 'varchar', length: 300, nullable: true })
  rejectReason: string | null;

  /** The receipt this became. One request, one payment: unique. */
  @Index('UQ_payment_requests_payment', { unique: true, where: '"paymentId" IS NOT NULL' })
  @Column({ type: 'uuid', nullable: true })
  paymentId: string | null;

  @ManyToOne(() => ClientPayment, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'paymentId' })
  payment: Relation<ClientPayment> | null;
}
