import { Controller, Get, Header, Inject, Module, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'kysely';
import { AuthModule } from './auth/auth.module.js';
import { Public } from './auth/decorators.js';
import { CoreModule } from './common/core.module.js';
import { ENV, type Env } from './config/env.js';
import { KYSELY, type DB } from './db/db.js';
import { IngestModule } from './ingest/ingest.module.js';
import { LeadsModule } from './leads/leads.controller.js';
import { PropertiesModule } from './properties/properties.controller.js';
import { UsersModule } from './users/users.controller.js';

@Controller('health')
class HealthController {
  constructor(@Inject(KYSELY) private readonly db: DB) {}

  @Public()
  @Get()
  async check() {
    try {
      await sql`select 1`.execute(this.db);
      return { ok: true, database: true };
    } catch {
      throw new ServiceUnavailableException({ database: false });
    }
  }
}

/** Exposes the public website-form key on the CRM's own origin (/config.js). */
@Controller('client-config')
class ClientConfigController {
  constructor(@Inject(ENV) private readonly env: Env) {}

  @Public()
  @Get()
  @Header('content-type', 'text/javascript; charset=utf-8')
  @Header('cache-control', 'no-store')
  script() {
    return `window.B360 = ${JSON.stringify({ siteKey: this.env.WEBSITE_FORM_KEY })};\n`;
  }
}

@Module({
  imports: [CoreModule, AuthModule, UsersModule, PropertiesModule, LeadsModule, IngestModule],
  controllers: [HealthController, ClientConfigController],
})
export class AppModule {}
