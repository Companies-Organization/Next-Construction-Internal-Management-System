/** Payment requests sent by clients (portal) and reviewed by the admin. */
export const PAYMENT_REQUEST_STATUSES = ['SUBMITTED', 'APPROVED', 'REJECTED'] as const;
export type PaymentRequestStatus = (typeof PAYMENT_REQUEST_STATUSES)[number];

/** A client may have this many requests waiting on one site, so the admin's list stays sane. */
export const MAX_PENDING_PER_SITE = 5;
