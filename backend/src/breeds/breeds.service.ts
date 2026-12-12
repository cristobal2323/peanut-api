import { Injectable } from '@nestjs/common';
import { asc, or } from 'drizzle-orm';
import { containsInsensitive, Database, InjectDb } from '../db';
import { breed } from '../db/schema';

const isEn = (lang?: string) => !!lang?.toLowerCase().startsWith('en');

@Injectable()
export class BreedsService {
  constructor(@InjectDb() private readonly db: Database) {}

  async list(q?: string, lang?: string) {
    const english = isEn(lang);

    const breeds = await this.db
      .select()
      .from(breed)
      .where(q ? or(containsInsensitive(breed.nameEs, q), containsInsensitive(breed.nameEn, q)) : undefined)
      .orderBy(asc(english ? breed.nameEn : breed.nameEs));

    return breeds.map((b) => ({
      id: b.id,
      slug: b.slug,
      name: english ? b.nameEn : b.nameEs,
    }));
  }
}
