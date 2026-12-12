import { HttpException, HttpStatus, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { and, cosineDistance, desc, eq, max, ne, sql } from 'drizzle-orm';
import { Database, InjectDb } from '../db';
import { dog, nosePrint } from '../db/schema';
import { t } from '../i18n/messages';
import { NOSE_PRINT_REEMBED, NosePrintReembedJob } from '../queue/jobs';
import { QueueService } from '../queue/queue.service';
import { NoseEmbeddingResult, TrufaNetClient } from './trufanet.client';

export type NoseCandidate = { dogId: string; score: number };

@Injectable()
export class BiometricsService implements OnModuleInit {
  private readonly logger = new Logger(BiometricsService.name);

  constructor(
    @InjectDb() private readonly db: Database,
    private readonly trufaNet: TrufaNetClient,
    private readonly queue: QueueService,
  ) {}

  onModuleInit() {
    this.queue.register<NosePrintReembedJob>(NOSE_PRINT_REEMBED, (job) =>
      this.reembedNosePrint(job.nosePrintId),
    );
  }

  /**
   * Encola la regeneración de las huellas hechas con otra versión del modelo. Hace falta al
   * cambiar de modelo (p. ej. al pasar del modelo base al entrenado): las huellas antiguas no se
   * comparan con las nuevas hasta regenerarlas. Devuelve cuántas se encolaron.
   */
  async enqueueStaleNosePrints() {
    const modelVersion = await this.trufaNet.currentModelVersion();
    const stale = await this.db
      .select({ id: nosePrint.id })
      .from(nosePrint)
      .where(ne(nosePrint.modelVersion, modelVersion));
    for (const { id } of stale) {
      await this.queue.enqueue<NosePrintReembedJob>(NOSE_PRINT_REEMBED, { nosePrintId: id });
    }
    return { modelVersion, enqueued: stale.length };
  }

  /** Vuelve a calcular el vector de una huella con el modelo actual. */
  async reembedNosePrint(nosePrintId: string) {
    const [print] = await this.db
      .select({ imageUrl: nosePrint.imageUrl, modelVersion: nosePrint.modelVersion })
      .from(nosePrint)
      .where(eq(nosePrint.id, nosePrintId));
    if (!print) return;

    let result: NoseEmbeddingResult;
    try {
      result = await this.trufaNet.embedFromUrl(print.imageUrl);
    } catch (error) {
      // Una imagen que ya no se puede leer no mejora reintentando; si TrufaNet no responde, sí.
      if (error instanceof HttpException && error.getStatus() === HttpStatus.BAD_REQUEST) {
        this.logger.warn(`Huella ${nosePrintId}: la imagen ya no se puede procesar; se deja como está`);
        return;
      }
      throw error;
    }
    if (result.modelVersion === print.modelVersion) return;

    await this.db
      .update(nosePrint)
      .set({ embedding: result.embedding, modelVersion: result.modelVersion })
      .where(eq(nosePrint.id, nosePrintId));
  }

  private async getOwnedDog(dogId: string, ownerId: string, lang?: string) {
    const found = await this.db.query.dog.findFirst({ where: eq(dog.id, dogId) });
    if (!found) {
      throw new HttpException(t(lang, 'DOG_NOT_FOUND'), HttpStatus.NOT_FOUND);
    }
    if (found.ownerId !== ownerId) {
      throw new HttpException(t(lang, 'OWNER_MISMATCH_FOR_DOG'), HttpStatus.FORBIDDEN);
    }
    return found;
  }

  /** Registra una huella de trufa para un perro del usuario. */
  async enrollNosePrint(dogId: string, ownerId: string, imageUrl: string, lang?: string) {
    await this.getOwnedDog(dogId, ownerId, lang);
    const result = await this.trufaNet.embedFromUrl(imageUrl, lang);
    const [created] = await this.db
      .insert(nosePrint)
      .values({ dogId, imageUrl, embedding: result.embedding, modelVersion: result.modelVersion })
      .returning({ id: nosePrint.id });
    return {
      id: created.id,
      dogId,
      imageUrl,
      modelVersion: result.modelVersion,
      trained: result.trained,
    };
  }

  async listNosePrints(dogId: string, ownerId: string, lang?: string) {
    await this.getOwnedDog(dogId, ownerId, lang);
    return this.db
      .select({
        id: nosePrint.id,
        dogId: nosePrint.dogId,
        imageUrl: nosePrint.imageUrl,
        modelVersion: nosePrint.modelVersion,
        createdAt: nosePrint.createdAt,
      })
      .from(nosePrint)
      .where(eq(nosePrint.dogId, dogId))
      .orderBy(desc(nosePrint.createdAt));
  }

  async removeNosePrint(dogId: string, printId: string, ownerId: string, lang?: string) {
    await this.getOwnedDog(dogId, ownerId, lang);
    await this.db
      .delete(nosePrint)
      .where(and(eq(nosePrint.id, printId), eq(nosePrint.dogId, dogId)));
    return { id: printId };
  }

  embed(imageUrl: string, lang?: string): Promise<NoseEmbeddingResult> {
    return this.trufaNet.embedFromUrl(imageUrl, lang);
  }

  /**
   * Busca los perros más parecidos por similitud coseno. Solo compara contra huellas
   * generadas con la misma versión del modelo: embeddings de modelos distintos no son comparables.
   */
  async findCandidates(result: NoseEmbeddingResult, limit = 5): Promise<NoseCandidate[]> {
    const similarity = sql<number>`1 - (${cosineDistance(nosePrint.embedding, result.embedding)})`;
    const score = max(similarity).mapWith(Number);
    const rows = await this.db
      .select({ dogId: nosePrint.dogId, score })
      .from(nosePrint)
      .where(eq(nosePrint.modelVersion, result.modelVersion))
      .groupBy(nosePrint.dogId)
      .orderBy(desc(score))
      .limit(limit);
    return rows.map((row) => ({ dogId: row.dogId, score: Number(row.score) }));
  }
}
