import { Injectable } from '@nestjs/common';
import { asc, or } from 'drizzle-orm';
import { containsInsensitive, Database, InjectDb } from '../db';
import { color } from '../db/schema';

const isEn = (lang?: string) => !!lang?.toLowerCase().startsWith('en');

@Injectable()
export class ColorsService {
  constructor(@InjectDb() private readonly db: Database) {}

  async list(q?: string, lang?: string) {
    const english = isEn(lang);

    const colors = await this.db
      .select()
      .from(color)
      .where(q ? or(containsInsensitive(color.nameEs, q), containsInsensitive(color.nameEn, q)) : undefined)
      .orderBy(asc(english ? color.nameEn : color.nameEs));

    return colors.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: english ? c.nameEn : c.nameEs,
      hex: c.hex,
    }));
  }
}
