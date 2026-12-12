import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { ExpoPushService } from './expo-push.service';
import { NotificationJobs } from './notification.jobs';
import { NotificationsController, UserNotificationsController } from './notifications.controller';

@Module({
  controllers: [NotificationsController, UserNotificationsController],
  providers: [NotificationsService, ExpoPushService, NotificationJobs],
  exports: [NotificationsService],
})
export class NotificationsModule {}
