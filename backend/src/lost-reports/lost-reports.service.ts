import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { and, eq, inArray, SQL } from 'drizzle-orm';
import { containsInsensitive, Database, InjectDb, LostReportStatus } from '../db';
import { locationCondition } from '../db/geo';
import { dog, location, lostReport } from '../db/schema';
import { CreateLostReportDto } from './dto/create-lost-report.dto';
import {
  ListPublicLostReportsDto,
  PublicStatusFilter,
} from './dto/list-public-lost-reports.dto';
import { t } from '../i18n/messages';
import {
  LOST_REPORT_CREATED,
  LOST_REPORT_STATUS_CHANGED,
  LostReportCreatedJob,
  LostReportStatusChangedJob,
} from '../queue/jobs';
import { QueueService } from '../queue/queue.service';

const DOG_WITH_CATALOG = { with: { breed: true, color: true } } as const;
const OWNER_PUBLIC = { columns: { id: true, name: true } } as const;

@Injectable()
export class LostReportsService {
  constructor(
    @InjectDb() private readonly db: Database,
    private readonly queue: QueueService,
  ) {}

  async create(ownerId: string, payload: CreateLostReportDto, lang?: string) {
    return this.db.transaction(async (tx) => {
      const found = await tx.query.dog.findFirst({ where: eq(dog.id, payload.dogId) });
      if (!found) {
        throw new HttpException(t(lang, 'DOG_NOT_FOUND'), HttpStatus.NOT_FOUND);
      }
      if (found.ownerId !== ownerId) {
        throw new HttpException(t(lang, 'OWNER_MISMATCH_FOR_DOG'), HttpStatus.FORBIDDEN);
      }

      const existingActive = await tx.query.lostReport.findFirst({
        where: and(
          eq(lostReport.dogId, payload.dogId),
          eq(lostReport.status, LostReportStatus.ACTIVE),
        ),
      });
      if (existingActive) {
        throw new HttpException(t(lang, 'LOST_REPORT_ALREADY_ACTIVE'), HttpStatus.CONFLICT);
      }

      let lastSeenLocationId: string | undefined;
      if (payload.lastSeenLatitude !== undefined && payload.lastSeenLongitude !== undefined) {
        const [loc] = await tx
          .insert(location)
          .values({
            latitude: payload.lastSeenLatitude,
            longitude: payload.lastSeenLongitude,
            addressText: payload.lastSeenAddress,
          })
          .returning({ id: location.id });
        lastSeenLocationId = loc.id;
      }

      const lastSeenAt = payload.lastSeenAt ? new Date(payload.lastSeenAt) : new Date();

      const [created] = await tx
        .insert(lostReport)
        .values({
          dogId: payload.dogId,
          ownerId,
          description: payload.description,
          lastSeenLocationId,
          lastSeenAt,
          status: LostReportStatus.ACTIVE,
          rewardOffered: payload.rewardOffered,
        })
        .returning({ id: lostReport.id });

      // Igual que antes: la respuesta lleva el perro tal como estaba antes de marcarlo como perdido.
      const report = await tx.query.lostReport.findFirst({
        where: eq(lostReport.id, created.id),
        with: { dog: true, lastSeenLocation: true },
      });

      await tx
        .update(dog)
        .set({ lostStatus: true, lostSince: lastSeenAt })
        .where(eq(dog.id, payload.dogId));

      // El aviso a los vecinos se encola en esta misma transacción.
      const loc = report!.lastSeenLocation;
      if (loc) {
        await this.queue.enqueue<LostReportCreatedJob>(
          LOST_REPORT_CREATED,
          {
            lostReportId: created.id,
            ownerId,
            dogName: report!.dog?.name ?? 'Perro',
            latitude: loc.latitude,
            longitude: loc.longitude,
          },
          tx,
        );
      }

      return report!;
    });
  }

  async listByOwner(ownerId: string, skip = 0, take = 20) {
    const items = await this.db.query.lostReport.findMany({
      where: eq(lostReport.ownerId, ownerId),
      orderBy: (lr, { desc }) => desc(lr.createdAt),
      offset: skip,
      limit: take,
      with: { dog: DOG_WITH_CATALOG, lastSeenLocation: true },
    });
    const nextCursor = items.length === take ? skip + take : null;
    return { items, nextCursor };
  }

  async getActive() {
    return this.db.query.lostReport.findMany({
      where: eq(lostReport.status, LostReportStatus.ACTIVE),
      orderBy: (lr, { desc }) => desc(lr.createdAt),
      with: { dog: DOG_WITH_CATALOG, owner: OWNER_PUBLIC, lastSeenLocation: true },
    });
  }

  async listPublic(filter: ListPublicLostReportsDto = {}) {
    const skip = filter.skip ?? 0;
    const take = filter.take ?? 20;

    const statusIn: LostReportStatus[] =
      filter.status === PublicStatusFilter.ACTIVE
        ? [LostReportStatus.ACTIVE]
        : filter.status === PublicStatusFilter.RESOLVED
          ? [LostReportStatus.RESOLVED]
          : [LostReportStatus.ACTIVE, LostReportStatus.RESOLVED];

    const dogConditions: SQL[] = [];
    if (filter.breedIds && filter.breedIds.length) {
      dogConditions.push(inArray(dog.breedId, filter.breedIds));
    } else if (filter.breedId) {
      dogConditions.push(eq(dog.breedId, filter.breedId));
    }
    if (filter.colorIds && filter.colorIds.length) {
      dogConditions.push(inArray(dog.colorId, filter.colorIds));
    } else if (filter.colorId) {
      dogConditions.push(eq(dog.colorId, filter.colorId));
    }

    const geo = locationCondition(filter);
    const { search, since } = filter;
    const dogsWhere = (condition: SQL | undefined) =>
      this.db.select({ id: dog.id }).from(dog).where(condition);

    const items = await this.db.query.lostReport.findMany({
      where: (lr, { and, or, gte, inArray }) =>
        and(
          inArray(lr.status, statusIn),
          dogConditions.length ? inArray(lr.dogId, dogsWhere(and(...dogConditions))) : undefined,
          geo
            ? inArray(
                lr.lastSeenLocationId,
                this.db.select({ id: location.id }).from(location).where(geo),
              )
            : undefined,
          since ? gte(lr.createdAt, new Date(since)) : undefined,
          search
            ? or(
                inArray(lr.dogId, dogsWhere(containsInsensitive(dog.name, search))),
                containsInsensitive(lr.description, search),
              )
            : undefined,
        ),
      orderBy: (lr, { asc, desc }) => [asc(lr.status), desc(lr.createdAt)],
      offset: skip,
      limit: take,
      with: { dog: DOG_WITH_CATALOG, owner: OWNER_PUBLIC, lastSeenLocation: true },
    });

    const nextCursor = items.length === take ? skip + take : null;
    return { items, nextCursor };
  }

  async getById(id: string, lang?: string) {
    const report = await this.db.query.lostReport.findFirst({
      where: eq(lostReport.id, id),
      with: {
        dog: DOG_WITH_CATALOG,
        owner: { columns: { id: true, name: true, email: true, phone: true } },
        lastSeenLocation: true,
        sightings: {
          with: {
            location: true,
            image: true,
            user: { columns: { id: true, name: true } },
          },
        },
      },
    });
    if (!report) {
      throw new HttpException(t(lang, 'LOST_REPORT_NOT_FOUND'), HttpStatus.NOT_FOUND);
    }
    return report;
  }

  async resolve(id: string, ownerId: string, lang?: string) {
    return this.changeStatus(id, ownerId, LostReportStatus.RESOLVED, lang);
  }

  async cancel(id: string, ownerId: string, lang?: string) {
    return this.changeStatus(id, ownerId, LostReportStatus.CANCELLED, lang);
  }

  private async changeStatus(
    id: string,
    ownerId: string,
    nextStatus: LostReportStatus,
    lang?: string,
  ) {
    const report = await this.db.query.lostReport.findFirst({ where: eq(lostReport.id, id) });
    if (!report) {
      throw new HttpException(t(lang, 'LOST_REPORT_NOT_FOUND'), HttpStatus.NOT_FOUND);
    }
    if (report.ownerId !== ownerId) {
      throw new HttpException(t(lang, 'OWNER_MISMATCH_FOR_DOG'), HttpStatus.FORBIDDEN);
    }
    if (report.status !== LostReportStatus.ACTIVE) {
      throw new HttpException(t(lang, 'LOST_REPORT_NOT_ACTIVE'), HttpStatus.BAD_REQUEST);
    }

    return this.db.transaction(async (tx) => {
      await tx.update(lostReport).set({ status: nextStatus }).where(eq(lostReport.id, id));
      // Igual que antes: la respuesta lleva el perro tal como estaba antes de quitarle la marca de perdido.
      const updated = await tx.query.lostReport.findFirst({
        where: eq(lostReport.id, id),
        with: { dog: true, lastSeenLocation: true },
      });
      await tx
        .update(dog)
        .set({ lostStatus: false, lostSince: null })
        .where(eq(dog.id, report.dogId));
      await this.queue.enqueue<LostReportStatusChangedJob>(
        LOST_REPORT_STATUS_CHANGED,
        {
          lostReportId: id,
          dogId: report.dogId,
          ownerId: report.ownerId,
          newStatus: nextStatus as 'RESOLVED' | 'CANCELLED',
        },
        tx,
      );
      return updated!;
    });
  }
}
