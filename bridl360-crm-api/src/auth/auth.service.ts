import { randomUUID } from 'node:crypto';
import { BadRequestException, HttpException, HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { sql } from 'kysely';
import { ENV, type Env } from '../config/env.js';
import { KYSELY, type DB } from '../db/db.js';
import { RateLimiter } from '../common/rate-limit.js';
import type { AuthUser } from '../common/request.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from './password.js';
import { hashToken, TokensService } from './tokens.service.js';

export interface Session {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: AuthUser & { email: string };
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(KYSELY) private readonly db: DB,
    @Inject(ENV) private readonly env: Env,
    @Inject(TokensService) private readonly tokens: TokensService,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
  ) {}

  async login(email: string, password: string): Promise<Session> {
    const failKey = `login-fail:${email.toLowerCase()}`;
    const locked = await this.limiter.peek(failKey, 10);
    if (locked > 0) {
      throw new HttpException(`Too many failed sign-in attempts. Try again in ${Math.ceil(locked / 60)} minutes.`, HttpStatus.TOO_MANY_REQUESTS);
    }
    const user = await this.db.selectFrom('users').selectAll().where('email', '=', email).executeTakeFirst();
    const ok = user ? await verifyPassword(user.password_hash, password) : (await burnPasswordCheck(password), false);
    if (!user || !ok || !user.active) {
      await this.limiter.hit(failKey, 1_000, 900);
      throw new UnauthorizedException('Email or password is incorrect.');
    }
    await this.limiter.reset(failKey);
    await this.db.updateTable('users').set({ last_login_at: new Date() }).where('id', '=', user.id).execute();
    return this.issue({ id: user.id, role: user.role, name: user.name }, user.email, randomUUID());
  }

  async refresh(token: string | undefined): Promise<Session> {
    if (!token) throw new UnauthorizedException('Sign in required.');
    const row = await this.db
      .selectFrom('refresh_tokens as rt')
      .innerJoin('users as u', 'u.id', 'rt.user_id')
      .select(['rt.id', 'rt.family_id', 'rt.expires_at', 'rt.revoked_at', 'u.id as user_id', 'u.role', 'u.name', 'u.email', 'u.active'])
      .where('rt.token_hash', '=', hashToken(token))
      .executeTakeFirst();
    if (!row) throw new UnauthorizedException('Session expired. Sign in again.');
    if (row.revoked_at || row.expires_at < new Date() || !row.active) {
      await this.revokeFamily(row.family_id);
      throw new UnauthorizedException('Session expired. Sign in again.');
    }
    const revoked = await this.db
      .updateTable('refresh_tokens')
      .set({ revoked_at: new Date() })
      .where('id', '=', row.id)
      .where('revoked_at', 'is', null)
      .returning('id')
      .executeTakeFirst();
    if (!revoked) throw new UnauthorizedException('Session expired. Sign in again.');
    const session = await this.issue({ id: row.user_id, role: row.role, name: row.name }, row.email, row.family_id);
    await this.db
      .updateTable('refresh_tokens')
      .set({ replaced_by: sql`(select id from refresh_tokens where token_hash = ${hashToken(session.refreshToken)})` })
      .where('id', '=', row.id)
      .execute();
    return session;
  }

  async logout(token: string | undefined) {
    if (!token) return;
    const row = await this.db.selectFrom('refresh_tokens').select('family_id').where('token_hash', '=', hashToken(token)).executeTakeFirst();
    if (row) await this.revokeFamily(row.family_id);
  }

  async changePassword(userId: string, current: string, next: string): Promise<Session> {
    const failKey = `pw-change-fail:${userId}`;
    const wait = await this.limiter.peek(failKey, 5);
    if (wait > 0) throw new HttpException(`Too many wrong attempts. Try again in ${Math.ceil(wait / 60)} minutes.`, HttpStatus.TOO_MANY_REQUESTS);
    const user = await this.db.selectFrom('users').select(['id', 'name', 'email', 'role', 'password_hash', 'active']).where('id', '=', userId).executeTakeFirst();
    if (!user?.active) throw new UnauthorizedException('Sign in required.');
    if (!(await verifyPassword(user.password_hash, current))) {
      await this.limiter.hit(failKey, 1_000, 900);
      throw new BadRequestException('Your current password is not correct.');
    }
    if (current === next) throw new BadRequestException('The new password must be different from the current one.');
    await this.limiter.reset(failKey);
    await this.db
      .updateTable('users')
      .set({ password_hash: await hashPassword(next), updated_at: new Date() })
      .where('id', '=', userId)
      .execute();
    await this.revokeAllForUser(userId);
    return this.issue({ id: user.id, role: user.role, name: user.name }, user.email, randomUUID());
  }

  async revokeAllForUser(userId: string) {
    await this.db.updateTable('refresh_tokens').set({ revoked_at: new Date() }).where('user_id', '=', userId).where('revoked_at', 'is', null).execute();
  }

  private async revokeFamily(familyId: string) {
    await this.db.updateTable('refresh_tokens').set({ revoked_at: new Date() }).where('family_id', '=', familyId).where('revoked_at', 'is', null).execute();
  }

  private async issue(user: AuthUser, email: string, familyId: string): Promise<Session> {
    const { token, hash } = this.tokens.newRefreshToken();
    const refreshExpiresAt = new Date(Date.now() + this.env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    await this.db
      .insertInto('refresh_tokens')
      .values({ user_id: user.id, family_id: familyId, token_hash: hash, expires_at: refreshExpiresAt })
      .execute();
    return {
      accessToken: await this.tokens.signAccess(user),
      expiresIn: this.env.ACCESS_TOKEN_TTL_SEC,
      refreshToken: token,
      refreshExpiresAt,
      user: { ...user, email },
    };
  }
}
