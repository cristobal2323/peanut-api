import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { fromDrizzle, PgBoss } from 'pg-boss';
import 'dotenv/config';
import type { Tx } from '../db';

type Handler<T> = (data: T) => Promise<void>;

/** Reintentos por defecto: 5 intentos más, con espera creciente (5 s, 10 s, 20 s... hasta 5 min). */
const QUEUE_DEFAULTS = {
  retryLimit: 5,
  retryDelay: 5,
  retryBackoff: true,
  retryDelayMax: 300,
  expireInSeconds: 120,
};

/**
 * Cola de trabajos sobre PostgreSQL (pg-boss, esquema "pgboss").
 *
 * - `enqueue(nombre, datos, tx)` encola dentro de la transacción indicada: el trabajo solo existe
 *   si la transacción se confirma, y nunca se pierde si el proceso cae justo después.
 * - `register(nombre, handler)` declara quién lo procesa. Si el handler lanza, se reintenta.
 */
@Injectable()
export class QueueService implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly handlers = new Map<string, Handler<any>>();
  private boss!: PgBoss;

  async onModuleInit() {
    this.boss = new PgBoss({
      connectionString: process.env.QUEUE_DATABASE_URL || process.env.DATABASE_URL,
      schema: 'pgboss',
      // Pocas conexiones: el pooler de Supabase en modo sesión tiene un límite bajo.
      max: 3,
    });
    this.boss.on('error', (error) => this.logger.error(`pg-boss: ${error.message}`));
    await this.boss.start();
  }

  /** Llamar desde `onModuleInit` del módulo que procesa el trabajo. */
  register<T>(name: string, handler: Handler<T>) {
    if (this.handlers.has(name)) {
      throw new Error(`El trabajo "${name}" ya tiene quien lo procese`);
    }
    this.handlers.set(name, handler);
  }

  async onApplicationBootstrap() {
    for (const [name, handler] of this.handlers) {
      await this.boss.createQueue(name, QUEUE_DEFAULTS);
      await this.boss.work(name, { pollingIntervalSeconds: 1 }, async (jobs) => {
        for (const job of jobs) {
          try {
            await handler(job.data);
          } catch (error) {
            this.logger.error(
              `Falló "${name}" (${job.id}, intento ${job.retryCount + 1}): ${(error as Error).message}`,
            );
            throw error;
          }
        }
      });
    }
    this.logger.log(`Cola lista: ${[...this.handlers.keys()].join(', ')}`);
  }

  async enqueue<T extends object>(name: string, data: T, tx?: Tx): Promise<void> {
    if (!this.handlers.has(name)) {
      throw new Error(`Nadie procesa el trabajo "${name}"`);
    }
    await this.boss.send(name, data, tx ? { db: fromDrizzle(tx, sql) } : {});
  }

  async onModuleDestroy() {
    await this.boss?.stop({ graceful: true, timeout: 10_000 });
  }
}
