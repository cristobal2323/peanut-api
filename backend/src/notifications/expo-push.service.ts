import { Injectable } from '@nestjs/common';
import Expo, { ExpoPushMessage } from 'expo-server-sdk';
import { eq } from 'drizzle-orm';
import { Database, InjectDb } from '../db';
import { deviceToken, notificationSettings } from '../db/schema';
import { t, MessageKey } from '../i18n/messages';

@Injectable()
export class ExpoPushService {
  private readonly expo = new Expo();

  constructor(@InjectDb() private readonly db: Database) {}

  async sendToUser(
    userId: string,
    message: {
      titleKey: MessageKey;
      bodyKey: MessageKey;
      data?: Record<string, unknown>;
    },
  ) {
    const settings = await this.db.query.notificationSettings.findFirst({
      where: eq(notificationSettings.userId, userId),
    });
    if (settings && !settings.pushEnabled) return;

    const tokens = await this.db.select().from(deviceToken).where(eq(deviceToken.userId, userId));
    if (tokens.length === 0) return;

    const messages: ExpoPushMessage[] = tokens
      .filter((tk) => Expo.isExpoPushToken(tk.token))
      .map((tk) => ({
        to: tk.token,
        sound: 'default' as const,
        title: t(tk.locale, message.titleKey),
        body: t(tk.locale, message.bodyKey),
        data: message.data ?? {},
      }));

    if (messages.length === 0) return;

    // Si Expo falla se propaga el error: el trabajo de la cola lo reintenta más tarde.
    const chunks = this.expo.chunkPushNotifications(messages);
    for (const chunk of chunks) {
      await this.expo.sendPushNotificationsAsync(chunk);
    }
  }
}
