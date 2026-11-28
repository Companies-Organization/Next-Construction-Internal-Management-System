/** Machinery enums, labels and rules shared by the UI and the server. */
export const MACHINE_STATUSES = [
  'WORKING',
  'UNDER_REPAIR',
  'BROKEN',
  'MISSING',
  'LOST',
  'DISPOSED',
] as const;
export type MachineStatus = (typeof MACHINE_STATUSES)[number];

/** Machines in these states are written off: no moves, no maintenance, no further status changes. */
export const FINAL_STATUSES: readonly MachineStatus[] = ['LOST', 'DISPOSED'];

export const LOCATION_TYPES = ['STORE', 'SITE'] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

export const METER_UNITS = ['NONE', 'HOURS', 'KM'] as const;
export type MeterUnit = (typeof METER_UNITS)[number];

export const MAINTENANCE_TYPES = ['SERVICE', 'REPAIR', 'INSPECTION'] as const;
export type MaintenanceType = (typeof MAINTENANCE_TYPES)[number];

export const MACHINE_NO_PREFIX = 'MCH';
export const formatMachineNo = (n: number): string =>
  `${MACHINE_NO_PREFIX}-${String(n).padStart(4, '0')}`;

export const DEFAULT_MACHINE_CATEGORIES = [
  'Heavy machinery',
  'Vehicle',
  'Power tool',
  'Equipment',
] as const;

/**
 * Which statuses a machine may move to from its current one.
 * - Working / Under repair / Broken can switch between each other.
 * - Any of those can be reported Missing or Disposed (sold / scrapped).
 * - Missing ends as Found (back to Working or Broken, at the place found) or Lost.
 * - Lost and Disposed are final.
 */
export function allowedNextStatuses(current: MachineStatus): MachineStatus[] {
  switch (current) {
    case 'WORKING':
      return ['UNDER_REPAIR', 'BROKEN', 'MISSING', 'DISPOSED'];
    case 'UNDER_REPAIR':
      return ['WORKING', 'BROKEN', 'MISSING', 'DISPOSED'];
    case 'BROKEN':
      return ['WORKING', 'UNDER_REPAIR', 'MISSING', 'DISPOSED'];
    case 'MISSING':
      return ['WORKING', 'BROKEN', 'LOST'];
    case 'LOST':
    case 'DISPOSED':
      return [];
  }
}

/** Machines that can be moved or serviced right now. */
export const isInService = (s: MachineStatus): boolean =>
  s === 'WORKING' || s === 'UNDER_REPAIR' || s === 'BROKEN';

/** One move, as far as "where was it" is concerned. Lists of moves are newest first. */
export interface Stay {
  movedOn: string;
  /** Null: the store. */
  toSiteId: string | null;
}

/** Where the machine was at the end of `date` (null: store, or before it was recorded). */
export const siteOnDate = (moves: readonly Stay[], date: string): string | null =>
  moves.find((m) => m.movedOn <= date)?.toSiteId ?? null;

/** Every site it had been on up to and including `date`: the sites a repair can be charged to. */
export const sitesVisitedBy = (moves: readonly Stay[], date: string): string[] => [
  ...new Set(moves.flatMap((m) => (m.movedOn <= date && m.toSiteId ? [m.toSiteId] : []))),
];

/** Value of the one "Location" list: 'STORE', or a site id. */
export const STORE_CHOICE = 'STORE';

export const locationChoice = (
  type: LocationType | undefined,
  siteId: string | null | undefined,
): string => (type === 'STORE' ? STORE_CHOICE : type === 'SITE' ? (siteId ?? '') : '');

export const fromLocationChoice = (choice: string): { type: LocationType; siteId: string } =>
  choice === STORE_CHOICE ? { type: 'STORE', siteId: '' } : { type: 'SITE', siteId: choice };

/** Sites that are over: nothing new goes there, but machines may still be waiting to come back. */
export const FINISHED_SITE_STATUSES: readonly string[] = ['COMPLETED', 'CANCELLED'];

/** Still physically on a completed or cancelled site (missing, lost or disposed ones excluded). */
export const isWaitingToReturn = (m: {
  locationType: LocationType;
  status: MachineStatus;
  siteStatus: string | null | undefined;
}): boolean =>
  m.locationType === 'SITE' &&
  isInService(m.status) &&
  FINISHED_SITE_STATUSES.includes(m.siteStatus ?? '');

export interface LocationOption {
  value: string;
  label: string;
  group: 'store' | 'sites';
}

/** Options of the Location list: the store, then the given (ongoing) sites, minus `exclude`. */
export const locationOptions = (
  storeLabel: string,
  sites: readonly { value: string; label: string }[],
  exclude?: string,
): LocationOption[] =>
  [
    { value: STORE_CHOICE, label: storeLabel, group: 'store' as const },
    ...sites.map((s) => ({ value: s.value, label: s.label, group: 'sites' as const })),
  ].filter((o) => o.value !== exclude);
