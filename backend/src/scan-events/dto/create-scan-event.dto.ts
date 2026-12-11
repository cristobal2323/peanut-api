import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { ScanMode } from '@prisma/client';

export class CreateScanEventDto {
  @IsString()
  imageUrl: string;

  @IsEnum(ScanMode)
  mode: ScanMode;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;
}
