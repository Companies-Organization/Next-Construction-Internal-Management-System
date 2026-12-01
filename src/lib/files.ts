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
  'LETTERHEAD_LOGO',
  'EXPENSE_BILL',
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
  /** PNG or JPEG only: the PDF library cannot draw WEBP. */
  LETTERHEAD_LOGO: { mimes: ['image/jpeg', 'image/png'], maxBytes: 2 * 1024 * 1024 },
  MACHINE_PHOTO: { mimes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 8 * 1024 * 1024 },
  MAINTENANCE_BILL: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 5 * 1024 * 1024,
  },
  SUPPLIER_BILL: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 5 * 1024 * 1024,
  },
  EXPENSE_BILL: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 5 * 1024 * 1024,
  },
  PAYMENT_SLIP: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 5 * 1024 * 1024,
  },
};

/** Which "wrong type" message fits a purpose's allowed types. */
export function fileTypeKind(mimes: AllowedMime[]): 'pdf' | 'image' | 'jpgPng' {
  if (mimes.includes('application/pdf')) return 'pdf';
  return mimes.includes('image/webp') ? 'image' : 'jpgPng';
}

export const fileUrl = (id: string): string => `/api/files/${id}`;
