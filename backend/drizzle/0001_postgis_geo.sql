-- PostGIS para las búsquedas por distancia (reportes cerca de un punto, avisos por radio).
-- Se instala en el esquema "extensions", como recomienda Supabase, para no exponer sus tablas por la API.
CREATE SCHEMA IF NOT EXISTS extensions;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;--> statement-breakpoint
-- Índices espaciales sobre el punto (longitude, latitude). No añaden columnas a las tablas.
CREATE INDEX "Location_geo_idx" ON "Location" USING gist ((extensions.st_setsrid(extensions.st_makepoint("longitude", "latitude"), 4326)::extensions.geography));--> statement-breakpoint
CREATE INDEX "NotificationSettings_geo_idx" ON "NotificationSettings" USING gist ((extensions.st_setsrid(extensions.st_makepoint("longitude", "latitude"), 4326)::extensions.geography)) WHERE "latitude" IS NOT NULL AND "longitude" IS NOT NULL;
