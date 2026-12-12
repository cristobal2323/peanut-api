import { Global, Inject, Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import 'dotenv/config';
import * as tables from './schema';
import * as relations from './relations';

export const schema = { ...tables, ...relations };

export type Database = NodePgDatabase<typeof schema>;
/** Cliente dentro de una transacción (`db.transaction(async (tx) => ...)`). */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

export const DB = Symbol('DB');
export const PG_POOL = Symbol('PG_POOL');

/** Inyecta el cliente de Drizzle: `constructor(@InjectDb() private readonly db: Database)`. */
export const InjectDb = () => Inject(DB);

@Injectable()
class PoolLifecycle implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  // Se cierra al final del apagado, cuando la cola ya terminó sus trabajos en curso.
  async onApplicationShutdown() {
    await this.pool.end();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: () => new Pool({ connectionString: process.env.DATABASE_URL }),
    },
    {
      provide: DB,
      inject: [PG_POOL],
      useFactory: (pool: Pool): Database => drizzle(pool, { schema }),
    },
    PoolLifecycle,
  ],
  exports: [DB, PG_POOL],
})
export class DbModule {}
