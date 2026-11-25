/** Client enums and labels, shared by the UI and the server. */
export const CLIENT_TYPES = ['INDIVIDUAL', 'COMPANY'] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

/** LOCAL = Sri Lankan client; FOREIGN = lives/registered abroad. */
export const CLIENT_ORIGINS = ['LOCAL', 'FOREIGN'] as const;
export type ClientOrigin = (typeof CLIENT_ORIGINS)[number];

export const CLIENT_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const CLIENT_NO_PREFIX = 'CLI';
export function formatClientNo(n: number): string {
  return `${CLIENT_NO_PREFIX}-${String(n).padStart(4, '0')}`;
}

/** Name to show for a client: the company name, or the person's full name. */
export function clientDisplayName(c: {
  clientType: ClientType;
  companyName: string | null;
  firstName: string;
  lastName: string;
}): string {
  return c.clientType === 'COMPANY' && c.companyName
    ? c.companyName
    : `${c.firstName} ${c.lastName}`;
}
