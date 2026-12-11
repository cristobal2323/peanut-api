import { Injectable } from '@nestjs/common';
import { ScanMode, ScanStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BiometricsService } from '../biometrics/biometrics.service';
import { CreateScanEventDto } from './dto/create-scan-event.dto';

const scanInclude = {
  image: true,
  location: true,
  results: {
    orderBy: { rank: 'asc' as const },
    include: {
      candidateDog: {
        include: {
          breed: true,
          color: true,
          owner: { select: { id: true, name: true, phone: true } },
        },
      },
    },
  },
};

@Injectable()
export class ScanEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly biometrics: BiometricsService,
  ) {}

  async create(payload: CreateScanEventDto, userId?: string, lang?: string) {
    // La trufa se procesa antes de guardar nada: si la imagen o TrufaNet fallan no queda un escaneo huérfano.
    const nose =
      payload.mode === ScanMode.NOSE
        ? await this.biometrics.embed(payload.imageUrl, lang)
        : null;
    const candidates = nose ? await this.biometrics.findCandidates(nose) : [];
    const best = candidates[0];
    // Sin un modelo entrenado (línea base) nunca se declara coincidencia: solo se listan candidatos.
    const matched = !!nose && nose.trained && !!best && best.score >= nose.threshold;

    const scan = await this.prisma.$transaction(async (tx) => {
      const media = await tx.media.create({
        data: {
          url: payload.imageUrl,
          type: 'image',
          source: 'scan',
          createdByUserId: userId,
        },
      });
      const location =
        payload.latitude !== undefined && payload.longitude !== undefined
          ? await tx.location.create({
              data: { latitude: payload.latitude, longitude: payload.longitude },
            })
          : null;

      return tx.scanEvent.create({
        data: {
          userId,
          mode: payload.mode,
          imageId: media.id,
          locationId: location?.id,
          // APPEARANCE aún no tiene modelo: queda pendiente.
          status: nose
            ? matched
              ? ScanStatus.MATCHED
              : ScanStatus.NO_MATCH
            : ScanStatus.PENDING,
          dogId: matched ? best.dogId : null,
          matchScore: best?.score ?? null,
          results: {
            create: candidates.map((candidate, index) => ({
              candidateDogId: candidate.dogId,
              score: candidate.score,
              rank: index + 1,
            })),
          },
        },
        include: scanInclude,
      });
    });

    return {
      ...scan,
      modelVersion: nose?.modelVersion ?? null,
      threshold: nose?.threshold ?? null,
      modelTrained: nose?.trained ?? null,
    };
  }

  async getById(id: string) {
    return this.prisma.scanEvent.findUnique({
      where: { id },
      include: scanInclude,
    });
  }
}
