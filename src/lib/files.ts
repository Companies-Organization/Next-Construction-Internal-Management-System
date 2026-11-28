/** Upload rules shared by the browser (early feedback) and the server (enforced). */
export const FILE_PURPOSES = [
  'EMPLOYEE_PHOTO',
  'EMPLOYEE_NIC',
  'SITE_PHOTO',
  'PAYMENT_SLIP',
  'MACHINE_PHOTO',
  'MAINTENANCE_BILL',
  'SUPPLIER_BILL',
  'PROGRESS_PHOTO',
] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

export type AllowedMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

export const PURPOSE_RULES: Record<FilePurpose, { mimes: AllowedMime[]; maxBytes: number }> = {
  EMPLOYEE_PHOTO: { mimes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * 1024 * 1024 },
  EMPLOYEE_NIC: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 5 * 1024 * 1024,
  },
  SITE_PHOTO: { mimes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 8 * 1024 * 1024 },
  PROGRESS_PHOTO: { mimes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 8 * 1024 * 1024 },
  MACHINE_PHOTO: { mimes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 8 * 1024 * 1024 },
  MAINTENANCE_BILL: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 5 * 1024 * 1024,
  },
  SUPPLIER_BILL: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 5 * 1024 * 1024,
  },
  PAYMENT_SLIP: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 5 * 1024 * 1024,
  },
};

export const fileUrl = (id: string): string => `/api/files/${id}`;
