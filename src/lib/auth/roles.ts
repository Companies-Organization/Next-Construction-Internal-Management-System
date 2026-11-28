/** Roles are shared between client (menu filtering) and server (enforcement). */
export const STAFF_ROLES = ['ADMIN', 'MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** CLIENT is a customer of the company who signs in to the portal; never staff. */
export const ROLES = [...STAFF_ROLES, 'CLIENT'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  ACCOUNTANT: 'Accountant',
  SITE_SUPERVISOR: 'Site Supervisor',
  CLIENT: 'Client',
};

/** Every role that may use account self-service (password, sessions, sign out). */
export const ANY_ROLE: readonly Role[] = ROLES;

export const isStaffRole = (role: Role): role is StaffRole => role !== 'CLIENT';
