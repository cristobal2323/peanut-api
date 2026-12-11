import { Module } from '@nestjs/common';
import { BiometricsController } from './biometrics.controller';
import { BiometricsService } from './biometrics.service';
import { TrufaNetClient } from './trufanet.client';

@Module({
  controllers: [BiometricsController],
  providers: [BiometricsService, TrufaNetClient],
  exports: [BiometricsService],
})
export class BiometricsModule {}
