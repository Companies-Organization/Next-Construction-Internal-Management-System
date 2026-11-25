/** Roles are shared between client (menu filtering) and server (enforcement). */
export const ROLES = ['ADMIN', 'MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  ACCOUNTANT: 'Accountant',
  SITE_SUPERVISOR: 'Site Supervisor',
};
