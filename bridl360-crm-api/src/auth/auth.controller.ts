import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { NodeResponse } from '@nestjs/platform-node';
import { z } from 'zod';
import { ENV, type Env } from '../config/env.js';
import { KYSELY, type DB } from '../db/db.js';
import { RateLimit } from '../common/rate-limit.js';
import type { AuthUser, RequestWithUser } from '../common/request.js';
import { AuthService, type Session } from './auth.service.js';
import { CurrentUser, Public } from './decorators.js';
import { passwordProblem } from './password.js';

const COOKIE = 'b360_rt';
const COOKIE_PATH = '/v1/auth';

const loginSchema = z.strictObject({
  email: z.email().max(254).transform((e) => e.toLowerCase()),
  password: z.string().min(1).max(200),
});

const newPassword = z.string().superRefine((pw, ctx) => {
  const problem = passwordProblem(pw);
  if (problem) ctx.addIssue({ code: 'custom', message: problem });
});

const changeSchema = z.strictObject({ currentPassword: z.string().min(1).max(200), newPassword });

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
    @Inject(KYSELY) private readonly db: DB,
  ) {}

  @Public()
  @RateLimit({ limit: 20, windowSec: 60, by: 'ip' })
  @Post('login')
  @HttpCode(200)
  async login(@Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>, @Res({ passthrough: true }) res: NodeResponse) {
    return this.respond(res, await this.auth.login(body.email, body.password));
  }

  @Public()
  @RateLimit({ limit: 60, windowSec: 60, by: 'ip' })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: RequestWithUser, @Res({ passthrough: true }) res: NodeResponse) {
    return this.respond(res, await this.auth.refresh(req.cookies?.[COOKIE]));
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: RequestWithUser, @Res({ passthrough: true }) res: NodeResponse) {
    await this.auth.logout(req.cookies?.[COOKIE]);
    res.clearCookie(COOKIE, { path: COOKIE_PATH });
  }

  @RateLimit({ limit: 10, windowSec: 900, by: 'user' })
  @Post('password')
  @HttpCode(200)
  async changePassword(
    @Body({ schema: changeSchema }) body: z.infer<typeof changeSchema>,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: NodeResponse,
  ) {
    return this.respond(res, await this.auth.changePassword(user.id, body.currentPassword, body.newPassword));
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    return this.db
      .selectFrom('users')
      .select(['id', 'name', 'email', 'phone', 'role', 'last_login_at'])
      .where('id', '=', user.id)
      .executeTakeFirstOrThrow();
  }

  private respond(res: NodeResponse, s: Session) {
    res.cookie(COOKIE, s.refreshToken, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: COOKIE_PATH,
      expires: s.refreshExpiresAt,
    });
    return { accessToken: s.accessToken, expiresIn: s.expiresIn, user: s.user };
  }
}
