import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

// Las migraciones usan la conexión directa (DIRECT_URL); la app usa DATABASE_URL.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DIRECT_URL || process.env.DATABASE_URL! },
  // Solo el esquema de la app: las extensiones (PostGIS, pgvector) y la cola viven en otros esquemas.
  schemaFilter: ['public'],
  tablesFilter: ['!_prisma_migrations', '!spatial_ref_sys'],
  extensionsFilters: ['postgis'],
});
