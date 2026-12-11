import { Module } from '@nestjs/common';
import { ScanEventsService } from './scan-events.service';
import { ScanEventsController } from './scan-events.controller';
import { BiometricsModule } from '../biometrics/biometrics.module';

@Module({
  imports: [BiometricsModule],
  controllers: [ScanEventsController],
  providers: [ScanEventsService],
  exports: [ScanEventsService],
})
export class ScanEventsModule {}
