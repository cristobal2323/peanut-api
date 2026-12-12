// Valores de los enums de la base, como objetos para usarlos con class-validator y en el código.
const asEnum = <T extends string>(values: readonly T[]) =>
  Object.fromEntries(values.map((v) => [v, v])) as { [K in T]: K };

export const UserRole = asEnum(['OWNER', 'RESCUER', 'VET', 'MUNICIPALITY_ADMIN', 'ADMIN'] as const);
export type UserRole = keyof typeof UserRole;

export const DogSex = asEnum(['MALE', 'FEMALE', 'UNKNOWN'] as const);
export type DogSex = keyof typeof DogSex;

export const DogSize = asEnum(['SMALL', 'MEDIUM', 'LARGE'] as const);
export type DogSize = keyof typeof DogSize;

export const ScanMode = asEnum(['NOSE', 'APPEARANCE'] as const);
export type ScanMode = keyof typeof ScanMode;

export const ScanStatus = asEnum(['PENDING', 'MATCHED', 'NO_MATCH'] as const);
export type ScanStatus = keyof typeof ScanStatus;

export const LostReportStatus = asEnum(['ACTIVE', 'RESOLVED', 'CANCELLED'] as const);
export type LostReportStatus = keyof typeof LostReportStatus;

export const SightingStatus = asEnum(['ACTIVE', 'FOUND', 'CLOSED'] as const);
export type SightingStatus = keyof typeof SightingStatus;

export const NotificationType = asEnum([
  'SCAN_MATCH',
  'NEW_SIGHTING',
  'LOST_REPORT_UPDATED',
  'NEARBY_LOST_REPORT',
  'SYSTEM',
] as const);
export type NotificationType = keyof typeof NotificationType;
