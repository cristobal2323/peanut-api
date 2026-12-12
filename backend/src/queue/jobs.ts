// Trabajos en segundo plano. El nombre es el de la cola en pg-boss; el tipo, lo que viaja en el trabajo.

export const LOST_REPORT_CREATED = 'lost-report.created';
export type LostReportCreatedJob = {
  lostReportId: string;
  ownerId: string;
  dogName: string;
  latitude: number;
  longitude: number;
};

export const LOST_REPORT_STATUS_CHANGED = 'lost-report.status-changed';
export type LostReportStatusChangedJob = {
  lostReportId: string;
  dogId: string;
  ownerId: string;
  newStatus: 'RESOLVED' | 'CANCELLED';
};

export const SIGHTING_CREATED = 'sighting.created';
export type SightingCreatedJob = {
  sightingId: string;
  lostReportId: string | null;
  reporterUserId: string;
};

export const PUSH_SEND = 'push.send';
export type PushSendJob = {
  userId: string;
  titleKey: string;
  bodyKey: string;
  data: Record<string, unknown>;
};

export const NOSE_PRINT_REEMBED = 'nose-print.reembed';
export type NosePrintReembedJob = { nosePrintId: string };
