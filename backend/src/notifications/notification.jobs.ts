import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { Database, InjectDb } from '../db';
import { distanceKm, withinMeters } from '../db/geo';
import { lostReport, notificationSettings, sighting } from '../db/schema';
import { MessageKey } from '../i18n/messages';
import {
  LOST_REPORT_CREATED,
  LOST_REPORT_STATUS_CHANGED,
  LostReportCreatedJob,
  LostReportStatusChangedJob,
  PUSH_SEND,
  PushSendJob,
  SIGHTING_CREATED,
  SightingCreatedJob,
} from '../queue/jobs';
import { QueueService } from '../queue/queue.service';
import { ExpoPushService } from './expo-push.service';
import { NotificationsService } from './notifications.service';

/** Radio máximo que un usuario puede configurar; acota la búsqueda para usar el índice espacial. */
const MAX_RADIUS_KM = 100;

/**
 * Trabajos de avisos. Cada uno crea todos sus avisos en una sola transacción, junto con los
 * trabajos de envío push: si algo falla no queda nada a medias y el reintento no duplica avisos.
 */
@Injectable()
export class NotificationJobs implements OnModuleInit {
  constructor(
    private readonly queue: QueueService,
    private readonly notifications: NotificationsService,
    private readonly expoPush: ExpoPushService,
    @InjectDb() private readonly db: Database,
  ) {}

  onModuleInit() {
    this.queue.register<LostReportCreatedJob>(LOST_REPORT_CREATED, (job) =>
      this.onLostReportCreated(job),
    );
    this.queue.register<SightingCreatedJob>(SIGHTING_CREATED, (job) => this.onSightingCreated(job));
    this.queue.register<LostReportStatusChangedJob>(LOST_REPORT_STATUS_CHANGED, (job) =>
      this.onLostReportStatusChanged(job),
    );
    this.queue.register<PushSendJob>(PUSH_SEND, (job) =>
      this.expoPush.sendToUser(job.userId, {
        titleKey: job.titleKey as MessageKey,
        bodyKey: job.bodyKey as MessageKey,
        data: job.data,
      }),
    );
  }

  /** Avisa a los usuarios con avisos cercanos activados cuyo radio configurado alcanza el reporte. */
  async onLostReportCreated(job: LostReportCreatedJob) {
    const { latitude, longitude } = job;

    await this.db.transaction(async (tx) => {
      const nearbyUsers = await tx
        .select({
          userId: notificationSettings.userId,
          distanceKm: distanceKm(latitude, longitude),
        })
        .from(notificationSettings)
        .where(
          and(
            eq(notificationSettings.nearbyEnabled, true),
            ne(notificationSettings.userId, job.ownerId),
            isNotNull(notificationSettings.latitude),
            isNotNull(notificationSettings.longitude),
            withinMeters(latitude, longitude, MAX_RADIUS_KM * 1000),
            withinMeters(
              latitude,
              longitude,
              sql`${notificationSettings.lostAlertsRadiusKm} * 1000`,
            ),
          ),
        );

      for (const nearby of nearbyUsers) {
        await this.notifications.create(
          {
            userId: nearby.userId,
            type: 'NEARBY_LOST_REPORT',
            payload: {
              lostReportId: job.lostReportId,
              dogName: job.dogName,
              distanceKm: Math.round(nearby.distanceKm * 10) / 10,
            },
            pushTitleKey: 'NOTIF_NEARBY_LOST_REPORT_TITLE',
            pushBodyKey: 'NOTIF_NEARBY_LOST_REPORT_BODY',
            pushData: { lostReportId: job.lostReportId },
          },
          tx,
        );
      }
    });
  }

  /** Avisa al dueño del reporte de que alguien vio a su perro. */
  async onSightingCreated(job: SightingCreatedJob) {
    const { lostReportId } = job;
    if (!lostReportId) return;

    const report = await this.db.query.lostReport.findFirst({
      where: eq(lostReport.id, lostReportId),
      columns: { ownerId: true },
    });
    if (!report) return;
    if (report.ownerId === job.reporterUserId) return;

    const settings = await this.db.query.notificationSettings.findFirst({
      where: eq(notificationSettings.userId, report.ownerId),
      columns: { sightingsEnabled: true },
    });
    if (settings && !settings.sightingsEnabled) return;

    await this.notifications.create({
      userId: report.ownerId,
      type: 'NEW_SIGHTING',
      payload: { sightingId: job.sightingId, lostReportId },
      pushTitleKey: 'NOTIF_NEW_SIGHTING_TITLE',
      pushBodyKey: 'NOTIF_NEW_SIGHTING_BODY',
      pushData: { sightingId: job.sightingId, lostReportId },
    });
  }

  /** Avisa a quienes reportaron avistamientos de que el reporte se resolvió o canceló. */
  async onLostReportStatusChanged(job: LostReportStatusChangedJob) {
    const resolved = job.newStatus === 'RESOLVED';
    const titleKey = resolved
      ? 'NOTIF_LOST_REPORT_RESOLVED_TITLE'
      : 'NOTIF_LOST_REPORT_CANCELLED_TITLE';
    const bodyKey = resolved
      ? 'NOTIF_LOST_REPORT_RESOLVED_BODY'
      : 'NOTIF_LOST_REPORT_CANCELLED_BODY';

    await this.db.transaction(async (tx) => {
      const reporters = await tx
        .selectDistinct({ userId: sighting.userId })
        .from(sighting)
        .where(eq(sighting.lostReportId, job.lostReportId));

      for (const { userId } of reporters) {
        if (userId === job.ownerId) continue;

        await this.notifications.create(
          {
            userId,
            type: 'LOST_REPORT_UPDATED',
            payload: {
              lostReportId: job.lostReportId,
              dogId: job.dogId,
              newStatus: job.newStatus,
            },
            pushTitleKey: titleKey,
            pushBodyKey: bodyKey,
            pushData: { lostReportId: job.lostReportId },
          },
          tx,
        );
      }
    });
  }
}
