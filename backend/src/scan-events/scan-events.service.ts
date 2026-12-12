import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { Database, InjectDb, ScanMode, ScanStatus, Tx } from '../db';
import { identificationResult, location, media, scanEvent } from '../db/schema';
import { BiometricsService } from '../biometrics/biometrics.service';
import { CreateScanEventDto } from './dto/create-scan-event.dto';

@Injectable()
export class ScanEventsService {
  constructor(
    @InjectDb() private readonly db: Database,
    private readonly biometrics: BiometricsService,
  ) {}

  private findWithRelations(db: Database | Tx, id: string) {
    return db.query.scanEvent.findFirst({
      where: eq(scanEvent.id, id),
      with: {
        image: true,
        location: true,
        results: {
          orderBy: (r, { asc }) => asc(r.rank),
          with: {
            candidateDog: {
              with: {
                breed: true,
                color: true,
                owner: { columns: { id: true, name: true, phone: true } },
              },
            },
          },
        },
      },
    });
  }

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

    const scan = await this.db.transaction(async (tx) => {
      const [image] = await tx
        .insert(media)
        .values({
          url: payload.imageUrl,
          type: 'image',
          source: 'scan',
          createdByUserId: userId,
        })
        .returning({ id: media.id });
      const loc =
        payload.latitude !== undefined && payload.longitude !== undefined
          ? (
              await tx
                .insert(location)
                .values({ latitude: payload.latitude, longitude: payload.longitude })
                .returning({ id: location.id })
            )[0]
          : null;

      const [created] = await tx
        .insert(scanEvent)
        .values({
          userId,
          mode: payload.mode,
          imageId: image.id,
          locationId: loc?.id,
          // APPEARANCE aún no tiene modelo: queda pendiente.
          status: nose
            ? matched
              ? ScanStatus.MATCHED
              : ScanStatus.NO_MATCH
            : ScanStatus.PENDING,
          dogId: matched ? best.dogId : null,
          matchScore: best?.score ?? null,
        })
        .returning({ id: scanEvent.id });

      if (candidates.length) {
        await tx.insert(identificationResult).values(
          candidates.map((candidate, index) => ({
            scanEventId: created.id,
            candidateDogId: candidate.dogId,
            score: candidate.score,
            rank: index + 1,
          })),
        );
      }

      return (await this.findWithRelations(tx, created.id))!;
    });

    return {
      ...scan,
      modelVersion: nose?.modelVersion ?? null,
      threshold: nose?.threshold ?? null,
      modelTrained: nose?.trained ?? null,
    };
  }

  async getById(id: string) {
    // Sin resultado se responde vacío, como hasta ahora.
    return (await this.findWithRelations(this.db, id)) ?? null;
  }
}
