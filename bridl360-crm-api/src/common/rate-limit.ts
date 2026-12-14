import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { RequestWithUser } from './request.js';

interface Bucket {
  count: number;
  expiresAt: number;
}

/** Fixed-window in-memory counter (single-instance Node server). */
@Injectable()
export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  private prune(now: number) {
    if (this.buckets.size < 2_000) return;
    for (const [k, b] of this.buckets) {
      if (b.expiresAt <= now) this.buckets.delete(k);
    }
  }

  /** Counts one hit; returns seconds to wait if the limit is exceeded, else 0. */
  async hit(key: string, limit: number, windowSec: number): Promise<number> {
    const now = Date.now();
    this.prune(now);
    const existing = this.buckets.get(key);
    if (!existing || existing.expiresAt <= now) {
      const expiresAt = now + windowSec * 1000;
      this.buckets.set(key, { count: 1, expiresAt });
      return 1 > limit ? windowSec : 0;
    }
    existing.count += 1;
    if (existing.count > limit) {
      return Math.max(1, Math.ceil((existing.expiresAt - now) / 1000));
    }
    return 0;
  }

  /** Returns seconds left if the key is already over the limit, without counting a hit. */
  async peek(key: string, limit: number): Promise<number> {
    const now = Date.now();
    const b = this.buckets.get(key);
    if (!b || b.expiresAt <= now) {
      if (b) this.buckets.delete(key);
      return 0;
    }
    return b.count >= limit ? Math.max(1, Math.ceil((b.expiresAt - now) / 1000)) : 0;
  }

  async reset(key: string) {
    this.buckets.delete(key);
  }

  clear() {
    this.buckets.clear();
  }
}

export interface RateLimitOptions {
  limit: number;
  windowSec: number;
  by?: 'ip' | 'user';
}

export const RateLimit = Reflector.createDecorator<RateLimitOptions>();

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const opts =
      this.reflector.getAllAndOverride(RateLimit, [ctx.getHandler(), ctx.getClass()]) ??
      ({ limit: 600, windowSec: 60, by: 'user' } satisfies RateLimitOptions);
    const req = ctx.switchToHttp().getRequest<RequestWithUser>();
    const who = opts.by === 'user' && req.user ? `u:${req.user.id}` : `ip:${req.ip}`;
    const route = `${ctx.getClass().name}.${ctx.getHandler().name}`;
    const wait = await this.limiter.hit(`${route}:${who}`, opts.limit, opts.windowSec);
    if (wait > 0) {
      throw new HttpException(
        { statusCode: 429, message: `Too many requests. Try again in ${wait} seconds.` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
