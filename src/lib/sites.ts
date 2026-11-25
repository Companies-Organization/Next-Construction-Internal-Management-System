/** Site / payment enums and labels shared by the UI and the server. */
export const SITE_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'ON_HOLD',
  'COMPLETED',
  'CANCELLED',
] as const;
export type SiteStatus = (typeof SITE_STATUSES)[number];

export const STAGE_BASES = ['PERCENT', 'FIXED'] as const;
export type StageBasis = (typeof STAGE_BASES)[number];

export const PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER', 'CHEQUE'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['RECORDED', 'VOIDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Computed, never stored. */
export type StageStatus = 'PENDING' | 'PARTLY_PAID' | 'PAID' | 'OVERDUE';

export const SITE_NO_PREFIX = 'SITE';
export const RECEIPT_NO_PREFIX = 'RCPT';
export const formatSiteNo = (n: number): string =>
  `${SITE_NO_PREFIX}-${String(n).padStart(4, '0')}`;
export const formatReceiptNo = (n: number): string =>
  `${RECEIPT_NO_PREFIX}-${String(n).padStart(5, '0')}`;

export const DEFAULT_SITE_WORK_TYPES = [
  'New construction',
  'Extension',
  'Renovation',
  'Repair & maintenance',
] as const;

export const DEFAULT_CONTRACT_TYPES = [
  {
    name: 'Labour only',
    description: 'The client supplies the materials; we provide labour.',
    includesMaterials: false,
  },
  {
    name: 'Labour + materials',
    description: 'Full project: we supply labour and all materials.',
    includesMaterials: true,
  },
] as const;
