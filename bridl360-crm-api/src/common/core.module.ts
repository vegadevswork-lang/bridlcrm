import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ENV, loadEnv, type Env } from '../config/env.js';
import { createDb, KYSELY, type DB } from '../db/db.js';
import { RateLimiter } from './rate-limit.js';

@Injectable()
class ConnectionCloser implements OnApplicationShutdown {
  constructor(@Inject(KYSELY) private readonly db: DB) {}

  async onApplicationShutdown() {
    await this.db.destroy();
  }
}

/** Shared infrastructure, available to every module without importing it. */
@Global()
@Module({
  providers: [
    { provide: ENV, useFactory: () => loadEnv() },
    {
      provide: KYSELY,
      inject: [ENV],
      useFactory: (env: Env) => createDb(env.DATABASE_URL, env.DATABASE_POOL_MAX),
    },
    RateLimiter,
    ConnectionCloser,
  ],
  exports: [ENV, KYSELY, RateLimiter],
})
export class CoreModule {}
