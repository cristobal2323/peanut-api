import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { Database, InjectDb, SightingStatus } from '../db';
import { locationCondition } from '../db/geo';
import { location, media, sighting } from '../db/schema';
import { CreateSightingDto } from './dto/create-sighting.dto';
import {
  ListPublicSightingsDto,
  PublicSightingStatusFilter,
} from './dto/list-public-sightings.dto';
import { SIGHTING_CREATED, SightingCreatedJob } from '../queue/jobs';
import { QueueService } from '../queue/queue.service';

const SIGHTING_WITH = {
  location: true,
  image: true,
  user: { columns: { id: true, name: true } },
  dog: { with: { breed: true, color: true } },
} as const;

@Injectable()
export class SightingsService {
  constructor(
    @InjectDb() private readonly db: Database,
    private readonly queue: QueueService,
  ) {}

  private findWithRelations(id: string) {
    return this.db.query.sighting.findFirst({ where: eq(sighting.id, id), with: SIGHTING_WITH });
  }

  async create(userId: string, payload: CreateSightingDto) {
    // Ubicación, foto, avistamiento y aviso al dueño se guardan juntos o no se guarda nada.
    const id = await this.db.transaction(async (tx) => {
      const [loc] = await tx
        .insert(location)
        .values({
          latitude: payload.latitude,
          longitude: payload.longitude,
          addressText: payload.addressText,
        })
        .returning({ id: location.id });

      const image = payload.imageUrl
        ? (
            await tx
              .insert(media)
              .values({
                url: payload.imageUrl,
                type: 'image',
                source: 'user_upload',
                createdByUserId: userId,
              })
              .returning({ id: media.id })
          )[0]
        : null;

      const [created] = await tx
        .insert(sighting)
        .values({
          userId,
          dogId: payload.dogId,
          lostReportId: payload.lostReportId,
          locationId: loc.id,
          imageId: image?.id,
          notes: payload.notes,
        })
        .returning({ id: sighting.id });

      if (payload.lostReportId) {
        await this.queue.enqueue<SightingCreatedJob>(
          SIGHTING_CREATED,
          { sightingId: created.id, lostReportId: payload.lostReportId, reporterUserId: userId },
          tx,
        );
      }

      return created.id;
    });

    return this.findWithRelations(id);
  }

  async listPublic(filter: ListPublicSightingsDto = {}) {
    const skip = filter.skip ?? 0;
    const take = filter.take ?? 20;

    const geo = locationCondition(filter);
    const { since } = filter;

    const statusIn: SightingStatus[] =
      filter.status === PublicSightingStatusFilter.ACTIVE
        ? [SightingStatus.ACTIVE]
        : filter.status === PublicSightingStatusFilter.FOUND
          ? [SightingStatus.FOUND]
          : [SightingStatus.ACTIVE, SightingStatus.FOUND];

    const items = await this.db.query.sighting.findMany({
      where: (s, { and, gte, inArray, isNull }) =>
        and(
          isNull(s.lostReportId),
          inArray(s.status, statusIn),
          geo
            ? inArray(s.locationId, this.db.select({ id: location.id }).from(location).where(geo))
            : undefined,
          since ? gte(s.createdAt, new Date(since)) : undefined,
        ),
      orderBy: (s, { desc }) => desc(s.createdAt),
      offset: skip,
      limit: take,
      with: SIGHTING_WITH,
    });

    const nextCursor = items.length === take ? skip + take : null;
    return { items, nextCursor };
  }

  async markFound(id: string, userId: string) {
    return this.changeStatus(id, userId, SightingStatus.FOUND);
  }

  async close(id: string, userId: string) {
    return this.changeStatus(id, userId, SightingStatus.CLOSED);
  }

  private async changeStatus(id: string, userId: string, nextStatus: SightingStatus) {
    const found = await this.db.query.sighting.findFirst({ where: eq(sighting.id, id) });
    if (!found) {
      throw new HttpException('Sighting not found', HttpStatus.NOT_FOUND);
    }
    if (found.userId !== userId) {
      throw new HttpException('Not authorized', HttpStatus.FORBIDDEN);
    }
    if (found.status !== SightingStatus.ACTIVE) {
      throw new HttpException('Sighting is not active', HttpStatus.BAD_REQUEST);
    }
    await this.db.update(sighting).set({ status: nextStatus }).where(eq(sighting.id, id));
    return this.findWithRelations(id);
  }

  async listMine(userId: string, skip = 0, take = 20) {
    const items = await this.db.query.sighting.findMany({
      where: eq(sighting.userId, userId),
      orderBy: (s, { desc }) => desc(s.createdAt),
      offset: skip,
      limit: take,
      with: SIGHTING_WITH,
    });
    const nextCursor = items.length === take ? skip + take : null;
    return { items, nextCursor };
  }

  async listByLostReport(lostReportId: string) {
    return this.db.query.sighting.findMany({
      where: eq(sighting.lostReportId, lostReportId),
      orderBy: (s, { desc }) => desc(s.createdAt),
      with: SIGHTING_WITH,
    });
  }
}
