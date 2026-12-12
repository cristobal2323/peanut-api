import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { Database, InjectDb, NotificationType, Tx } from '../db';
import { deviceToken, notification, notificationSettings } from '../db/schema';
import { PUSH_SEND, PushSendJob } from '../queue/jobs';
import { QueueService } from '../queue/queue.service';
import { MarkNotificationsReadDto } from './dto/mark-notifications-read.dto';
import { UpdateNotificationSettingsDto } from './dto/update-notification-settings.dto';
import { t, MessageKey } from '../i18n/messages';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectDb() private readonly db: Database,
    private readonly queue: QueueService,
  ) {}

  /**
   * Guarda el aviso y encola su envío push en la misma transacción (la de `tx`, o una propia):
   * no hay aviso sin push pendiente ni push de un aviso que no llegó a guardarse.
   */
  async create(
    params: {
      userId: string;
      type: NotificationType;
      payload: Record<string, unknown>;
      pushTitleKey: MessageKey;
      pushBodyKey: MessageKey;
      pushData?: Record<string, unknown>;
    },
    tx?: Tx,
  ) {
    if (!tx) {
      return this.db.transaction((own): Promise<typeof notification.$inferSelect> =>
        this.create(params, own),
      );
    }

    const firstToken = await tx.query.deviceToken.findFirst({
      where: eq(deviceToken.userId, params.userId),
      columns: { locale: true },
    });
    const locale = firstToken?.locale ?? 'es';

    const title = t(locale, params.pushTitleKey);
    const body = t(locale, params.pushBodyKey);

    const [created] = await tx
      .insert(notification)
      .values({
        userId: params.userId,
        type: params.type,
        payload: { ...params.payload, title, body },
      })
      .returning();

    await this.queue.enqueue<PushSendJob>(
      PUSH_SEND,
      {
        userId: params.userId,
        titleKey: params.pushTitleKey,
        bodyKey: params.pushBodyKey,
        data: {
          notificationId: created.id,
          type: params.type,
          ...(params.pushData ?? {}),
        },
      },
      tx,
    );

    return created;
  }

  async listForUser(userId: string, skip = 0, take = 20) {
    const items = await this.db
      .select()
      .from(notification)
      .where(eq(notification.userId, userId))
      .orderBy(desc(notification.createdAt))
      .offset(skip)
      .limit(take);
    const nextCursor = items.length === take ? skip + take : null;
    return { items, nextCursor };
  }

  async markRead(payload: MarkNotificationsReadDto) {
    if (!payload.notificationIds.length) return { updatedCount: 0 };
    const updated = await this.db
      .update(notification)
      .set({ read: true })
      .where(inArray(notification.id, payload.notificationIds))
      .returning({ id: notification.id });
    return { updatedCount: updated.length };
  }

  async markAllRead(userId: string) {
    const updated = await this.db
      .update(notification)
      .set({ read: true })
      .where(and(eq(notification.userId, userId), eq(notification.read, false)))
      .returning({ id: notification.id });
    return { updatedCount: updated.length };
  }

  async getUnreadCount(userId: string) {
    const [row] = await this.db
      .select({ value: count() })
      .from(notification)
      .where(and(eq(notification.userId, userId), eq(notification.read, false)));
    return row.value;
  }

  async registerPushToken(
    userId: string,
    token: string,
    platform: string,
    locale?: string,
    latitude?: number,
    longitude?: number,
  ) {
    const [row] = await this.db
      .insert(deviceToken)
      .values({
        userId,
        token,
        platform,
        locale: locale ?? 'es',
        latitude: latitude ?? null,
        longitude: longitude ?? null,
      })
      .onConflictDoUpdate({
        target: deviceToken.token,
        set: {
          userId,
          platform,
          updatedAt: new Date(),
          ...(locale ? { locale } : {}),
          ...(latitude !== undefined ? { latitude } : {}),
          ...(longitude !== undefined ? { longitude } : {}),
        },
      })
      .returning();
    return row;
  }

  async unregisterPushToken(userId: string, token: string) {
    const existing = await this.db.query.deviceToken.findFirst({
      where: eq(deviceToken.token, token),
    });
    if (existing && existing.userId === userId) {
      await this.db.delete(deviceToken).where(eq(deviceToken.token, token));
    }
    return { success: true };
  }

  async getSettings(userId: string) {
    const settings = await this.db.query.notificationSettings.findFirst({
      where: eq(notificationSettings.userId, userId),
    });
    return settings ?? null;
  }

  async updateSettings(userId: string, data: UpdateNotificationSettingsDto) {
    const [updated] = await this.db
      .update(notificationSettings)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(notificationSettings.userId, userId))
      .returning();
    if (!updated) {
      throw new HttpException('Notification settings not found', HttpStatus.NOT_FOUND);
    }
    return updated;
  }
}
