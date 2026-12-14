import { BadRequestException, Body, ConflictException, Controller, Get, Inject, Module, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { KYSELY, type DB } from '../db/db.js';
import { USER_ROLES } from '../db/schema.js';
import { normalizePhone } from '../common/phone.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuthService } from '../auth/auth.service.js';
import { CurrentUser, Roles } from '../auth/decorators.js';
import { hashPassword, passwordProblem } from '../auth/password.js';
import type { AuthUser } from '../common/request.js';

const password = z.string().superRefine((pw, ctx) => {
  const problem = passwordProblem(pw);
  if (problem) ctx.addIssue({ code: 'custom', message: problem });
});

const createUserSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  email: z.email().max(254).transform((e) => e.toLowerCase()),
  phone: z.string().max(30).optional(),
  role: z.enum(USER_ROLES).default('sales'),
  password,
});

const updateUserSchema = z.strictObject({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().max(30).nullable().optional(),
  role: z.enum(USER_ROLES).optional(),
  active: z.boolean().optional(),
  password: password.optional(),
});

const PUBLIC_COLUMNS = ['id', 'name', 'email', 'phone', 'role', 'active', 'last_login_at', 'created_at'] as const;

@Controller('users')
export class UsersController {
  constructor(
    @Inject(KYSELY) private readonly db: DB,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Get()
  list() {
    return this.db.selectFrom('users').select(PUBLIC_COLUMNS).orderBy('name').execute();
  }

  @Roles('admin')
  @Post()
  async create(@Body({ schema: createUserSchema }) b: z.infer<typeof createUserSchema>) {
    const phone = b.phone ? normalizePhone(b.phone) : null;
    if (b.phone && !phone) throw new BadRequestException('phone: not a valid phone number');
    const created = await this.db
      .insertInto('users')
      .values({
        name: b.name,
        email: b.email,
        phone,
        role: b.role,
        password_hash: await hashPassword(b.password),
      })
      .onConflict((oc) => oc.column('email').doNothing())
      .returning(PUBLIC_COLUMNS)
      .executeTakeFirst();
    if (!created) throw new ConflictException('A user with this email already exists.');
    return created;
  }

  @Roles('admin')
  @Patch(':id')
  async update(
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: updateUserSchema }) b: z.infer<typeof updateUserSchema>,
    @CurrentUser() me: AuthUser,
  ) {
    if (id === me.id && (b.active === false || (b.role && b.role !== 'admin'))) {
      throw new BadRequestException('You cannot deactivate yourself or remove your own admin role.');
    }
    const phone = b.phone ? normalizePhone(b.phone) : b.phone;
    if (b.phone && !phone) throw new BadRequestException('phone: not a valid phone number');
    const updated = await this.db
      .updateTable('users')
      .set({
        ...(b.name !== undefined && { name: b.name }),
        ...(phone !== undefined && { phone }),
        ...(b.role !== undefined && { role: b.role }),
        ...(b.active !== undefined && { active: b.active }),
        ...(b.password !== undefined && { password_hash: await hashPassword(b.password) }),
        updated_at: new Date(),
      })
      .where('id', '=', id)
      .returning(PUBLIC_COLUMNS)
      .executeTakeFirst();
    if (!updated) throw new NotFoundException('User not found.');
    if (b.password || b.role || b.active === false) await this.auth.revokeAllForUser(id);
    return updated;
  }
}

@Module({ imports: [AuthModule], controllers: [UsersController] })
export class UsersModule {}
