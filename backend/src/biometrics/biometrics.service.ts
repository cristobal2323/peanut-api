import { randomUUID } from 'crypto';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { t } from '../i18n/messages';
import { NoseEmbeddingResult, TrufaNetClient } from './trufanet.client';

export type NoseCandidate = { dogId: string; score: number };

const toVectorLiteral = (embedding: number[]) => `[${embedding.join(',')}]`;

@Injectable()
export class BiometricsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trufaNet: TrufaNetClient,
  ) {}

  private async getOwnedDog(dogId: string, ownerId: string, lang?: string) {
    const dog = await this.prisma.dog.findUnique({ where: { id: dogId } });
    if (!dog) {
      throw new HttpException(t(lang, 'DOG_NOT_FOUND'), HttpStatus.NOT_FOUND);
    }
    if (dog.ownerId !== ownerId) {
      throw new HttpException(t(lang, 'OWNER_MISMATCH_FOR_DOG'), HttpStatus.FORBIDDEN);
    }
    return dog;
  }

  /** Registra una huella de trufa para un perro del usuario. */
  async enrollNosePrint(dogId: string, ownerId: string, imageUrl: string, lang?: string) {
    await this.getOwnedDog(dogId, ownerId, lang);
    const result = await this.trufaNet.embedFromUrl(imageUrl, lang);
    const id = randomUUID();
    await this.prisma.$executeRaw`
      INSERT INTO "NosePrint" ("id", "dogId", "imageUrl", "embedding", "modelVersion")
      VALUES (${id}, ${dogId}, ${imageUrl}, ${toVectorLiteral(result.embedding)}::vector, ${result.modelVersion})
    `;
    return { id, dogId, imageUrl, modelVersion: result.modelVersion, trained: result.trained };
  }

  async listNosePrints(dogId: string, ownerId: string, lang?: string) {
    await this.getOwnedDog(dogId, ownerId, lang);
    return this.prisma.nosePrint.findMany({
      where: { dogId },
      select: { id: true, dogId: true, imageUrl: true, modelVersion: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async removeNosePrint(dogId: string, printId: string, ownerId: string, lang?: string) {
    await this.getOwnedDog(dogId, ownerId, lang);
    await this.prisma.nosePrint.deleteMany({ where: { id: printId, dogId } });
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
    const rows = await this.prisma.$queryRaw<{ dogId: string; score: number }[]>`
      SELECT "dogId", MAX(1 - ("embedding" <=> ${toVectorLiteral(result.embedding)}::vector))::float8 AS "score"
      FROM "NosePrint"
      WHERE "modelVersion" = ${result.modelVersion}
      GROUP BY "dogId"
      ORDER BY "score" DESC
      LIMIT ${limit}
    `;
    return rows.map((row) => ({ dogId: row.dogId, score: Number(row.score) }));
  }
}
