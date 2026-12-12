import { and, between, or, sql, SQL } from 'drizzle-orm';
import { GEO_POINT_SQL, location } from './schema';

export type GeoFilter = {
  minLat?: number;
  maxLat?: number;
  minLng?: number;
  maxLng?: number;
  maxKm?: number;
  lat?: number;
  lng?: number;
};

/**
 * Punto geográfico de la fila actual de una tabla con columnas latitude/longitude.
 * Es la misma expresión que indexan "Location_geo_idx" y "NotificationSettings_geo_idx".
 */
export const rowPoint = sql.raw(GEO_POINT_SQL);

/** Punto geográfico a partir de coordenadas dadas. */
export const pointAt = (lat: number, lng: number) =>
  sql`extensions.st_setsrid(extensions.st_makepoint(${lng}::float8, ${lat}::float8), 4326)::extensions.geography`;

/** La fila está a `meters` metros o menos del punto. Usa el índice espacial. */
export const withinMeters = (lat: number, lng: number, meters: number | SQL) =>
  sql`extensions.st_dwithin(${rowPoint}, ${pointAt(lat, lng)}, ${meters}, false)`;

/** Distancia en kilómetros de la fila al punto (sobre la esfera, como la fórmula de haversine). */
export const distanceKm = (lat: number, lng: number) =>
  sql<number>`extensions.st_distance(${rowPoint}, ${pointAt(lat, lng)}, false) / 1000.0`.mapWith(Number);

/**
 * Condición sobre la tabla "Location" para los listados públicos:
 * - caja (minLat/maxLat/minLng/maxLng): lo que se ve en el mapa; admite cruzar el antimeridiano.
 * - radio (maxKm + lat/lng): puntos a esa distancia real o menos de una posición.
 * Devuelve undefined si el filtro no pide ubicación.
 */
export function locationCondition(filter: GeoFilter): SQL | undefined {
  const { minLat, maxLat, minLng, maxLng, maxKm, lat, lng } = filter;

  if (minLat !== undefined && maxLat !== undefined && minLng !== undefined && maxLng !== undefined) {
    const latRange = between(location.latitude, minLat, maxLat);
    if (minLng <= maxLng) {
      return and(latRange, between(location.longitude, minLng, maxLng));
    }
    return and(
      latRange,
      or(between(location.longitude, minLng, 180), between(location.longitude, -180, maxLng)),
    );
  }

  if (maxKm !== undefined && lat !== undefined && lng !== undefined) {
    return withinMeters(lat, lng, maxKm * 1000);
  }

  return undefined;
}
