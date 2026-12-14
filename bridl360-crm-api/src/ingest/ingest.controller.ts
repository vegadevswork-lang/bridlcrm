import { createHash, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Body, Controller, Headers, HttpCode, Inject, Post, UnauthorizedException } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { RateLimit } from '../common/rate-limit.js';
import { Public } from '../auth/decorators.js';
import { LeadsService } from '../leads/leads.service.js';
import { websiteFormSchema } from './connectors/website.connector.js';

const sha256 = (s: string) => createHash('sha256').update(s).digest();

function safeEqual(a: string, b: string) {
  return timingSafeEqual(sha256(a), sha256(b));
}

@Controller('ingest')
export class IngestController {
  constructor(
    @Inject(LeadsService) private readonly leads: LeadsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Receives project enquiries, 1-on-1 consultations, and chatbot callbacks from the Bridl360 website. */
  @Public()
  @RateLimit({ limit: 10, windowSec: 60, by: 'ip' })
  @Post('website')
  @HttpCode(202)
  async website(@Headers('x-site-key') siteKey: string | undefined, @Body() raw: unknown) {
    if (!siteKey || !safeEqual(siteKey, this.env.WEBSITE_FORM_KEY)) {
      throw new UnauthorizedException('Unknown form.');
    }

    // Bots fill the hidden honeypot field. Answer 202 silently without storing anything.
    if (raw && typeof raw === 'object' && 'company_website' in raw && typeof (raw as { company_website?: unknown }).company_website === 'string') {
      if ((raw as { company_website: string }).company_website.trim().length > 0) {
        return { accepted: true };
      }
    }

    const parsed = websiteFormSchema.safeParse(raw);
    if (!parsed.success) {
      const msg = parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');
      throw new BadRequestException(msg);
    }

    await this.leads.ingestWebsite(parsed.data);
    return { accepted: true };
  }
}
