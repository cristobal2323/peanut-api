import 'dotenv/config';
import { count, eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { dog, externalPost, location, lostReport, sighting } from '../src/db/schema';

// DESTRUCTIVO: borra todos los reportes de pérdida (con sus avistamientos y ubicaciones)
// y quita la marca de perdido a todos los perros. Pensado para limpiar datos de prueba.

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);

async function main() {
  const [{ value: reportCount }] = await db.select({ value: count() }).from(lostReport);
  const [{ value: lostDogCount }] = await db
    .select({ value: count() })
    .from(dog)
    .where(eq(dog.lostStatus, true));
  console.log(`Found ${reportCount} lost reports and ${lostDogCount} dogs marked as lost.`);

  await db.transaction(async (tx) => {
    const reports = await tx
      .select({ id: lostReport.id, lastSeenLocationId: lostReport.lastSeenLocationId })
      .from(lostReport);
    const reportIds = reports.map((r) => r.id);
    const locationIds = reports.map((r) => r.lastSeenLocationId).filter((x): x is string => !!x);

    if (reportIds.length) {
      const sightings = await tx
        .delete(sighting)
        .where(inArray(sighting.lostReportId, reportIds))
        .returning({ id: sighting.id });
      console.log(`Deleted ${sightings.length} sightings linked to lost reports.`);

      const external = await tx
        .delete(externalPost)
        .where(inArray(externalPost.linkedLostReportId, reportIds))
        .returning({ id: externalPost.id });
      console.log(`Deleted ${external.length} external posts linked to lost reports.`);

      const lrDel = await tx.delete(lostReport).returning({ id: lostReport.id });
      console.log(`Deleted ${lrDel.length} lost reports.`);

      if (locationIds.length) {
        const locDel = await tx
          .delete(location)
          .where(inArray(location.id, locationIds))
          .returning({ id: location.id });
        console.log(`Deleted ${locDel.length} locations (last-seen).`);
      }
    } else {
      console.log('No lost reports to delete.');
    }

    const dogReset = await tx
      .update(dog)
      .set({ lostStatus: false, lostSince: null })
      .where(eq(dog.lostStatus, true))
      .returning({ id: dog.id });
    console.log(`Reset lostStatus on ${dogReset.length} dogs.`);
  });

  console.log('Cleanup done.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
