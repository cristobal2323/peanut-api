import { AnyColumn, ilike } from 'drizzle-orm';

/** Búsqueda "contiene", sin distinguir mayúsculas. Escapa los comodines de LIKE del texto buscado. */
export const containsInsensitive = (column: AnyColumn, text: string) =>
  ilike(column, `%${text.replace(/[\\%_]/g, '\\$&')}%`);
