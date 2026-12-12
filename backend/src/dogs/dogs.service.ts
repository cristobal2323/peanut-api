import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { Database, InjectDb } from '../db';
import {
  appearanceEmbedding,
  breed,
  color,
  dog,
  identificationResult,
  lostReport,
  noseEmbedding,
  scanEvent,
  sighting,
  user,
} from '../db/schema';
import { CreateDogDto } from './dto/create-dog.dto';
import { UpdateDogDto } from './dto/update-dog.dto';
import { t } from '../i18n/messages';

const WITH_CATALOG = { breed: true, color: true } as const;

@Injectable()
export class DogsService {
  constructor(@InjectDb() private readonly db: Database) {}

  private async assertCatalog(payload: { breedId?: string; colorId?: string }, lang?: string) {
    if (payload.breedId) {
      const found = await this.db.query.breed.findFirst({ where: eq(breed.id, payload.breedId) });
      if (!found) {
        throw new HttpException(t(lang, 'BREED_NOT_FOUND'), HttpStatus.BAD_REQUEST);
      }
    }

    if (payload.colorId) {
      const found = await this.db.query.color.findFirst({ where: eq(color.id, payload.colorId) });
      if (!found) {
        throw new HttpException(t(lang, 'COLOR_NOT_FOUND'), HttpStatus.BAD_REQUEST);
      }
    }
  }

  private async getOwned(id: string, ownerId: string, lang?: string) {
    const found = await this.db.query.dog.findFirst({ where: eq(dog.id, id) });
    if (!found) {
      throw new HttpException(t(lang, 'DOG_NOT_FOUND'), HttpStatus.NOT_FOUND);
    }
    if (found.ownerId !== ownerId) {
      throw new HttpException(t(lang, 'OWNER_MISMATCH_FOR_DOG'), HttpStatus.FORBIDDEN);
    }
    return found;
  }

  private withCatalog(id: string) {
    return this.db.query.dog.findFirst({ where: eq(dog.id, id), with: WITH_CATALOG });
  }

  async create(ownerId: string, payload: CreateDogDto, lang?: string) {
    const owner = await this.db.query.user.findFirst({ where: eq(user.id, ownerId) });
    if (!owner) {
      throw new HttpException(t(lang, 'OWNER_NOT_FOUND'), HttpStatus.BAD_REQUEST);
    }
    await this.assertCatalog(payload, lang);

    const [created] = await this.db
      .insert(dog)
      .values({
        ownerId,
        name: payload.name,
        breedId: payload.breedId,
        mixedBreed: payload.mixedBreed ?? false,
        birthDate: payload.birthDate ? new Date(payload.birthDate) : undefined,
        sex: payload.sex,
        colorId: payload.colorId,
        size: payload.size,
        microchip: payload.microchip,
        passportId: payload.passportId,
        photoUrl: payload.photoUrl,
        notes: payload.notes,
      })
      .returning({ id: dog.id });

    return this.withCatalog(created.id);
  }

  async getById(id: string, lang?: string) {
    const found = await this.db.query.dog.findFirst({
      where: eq(dog.id, id),
      with: {
        ...WITH_CATALOG,
        owner: { columns: { id: true, name: true, email: true, phone: true } },
      },
    });

    if (!found) {
      throw new HttpException(t(lang, 'DOG_NOT_FOUND'), HttpStatus.NOT_FOUND);
    }

    return found;
  }

  async listByOwner(ownerId: string) {
    return this.db.query.dog.findMany({
      where: eq(dog.ownerId, ownerId),
      with: WITH_CATALOG,
      orderBy: desc(dog.createdAt),
    });
  }

  async update(id: string, ownerId: string, payload: UpdateDogDto, lang?: string) {
    await this.getOwned(id, ownerId, lang);
    await this.assertCatalog(payload, lang);

    await this.db
      .update(dog)
      .set({
        name: payload.name,
        breedId: payload.breedId,
        mixedBreed: payload.mixedBreed,
        birthDate:
          payload.birthDate === undefined
            ? undefined
            : payload.birthDate === null
              ? null
              : new Date(payload.birthDate),
        sex: payload.sex,
        colorId: payload.colorId,
        size: payload.size,
        microchip: payload.microchip,
        passportId: payload.passportId,
        photoUrl: payload.photoUrl,
        notes: payload.notes,
      })
      .where(eq(dog.id, id));

    return this.withCatalog(id);
  }

  async remove(id: string, ownerId: string, lang?: string) {
    await this.getOwned(id, ownerId, lang);

    await this.db.transaction(async (tx) => {
      await tx.delete(noseEmbedding).where(eq(noseEmbedding.dogId, id));
      await tx.delete(appearanceEmbedding).where(eq(appearanceEmbedding.dogId, id));
      await tx.delete(identificationResult).where(eq(identificationResult.candidateDogId, id));
      await tx.delete(scanEvent).where(eq(scanEvent.dogId, id));
      await tx.delete(sighting).where(eq(sighting.dogId, id));
      await tx.delete(lostReport).where(eq(lostReport.dogId, id));
      await tx.delete(dog).where(eq(dog.id, id));
    });

    return { success: true };
  }
}
