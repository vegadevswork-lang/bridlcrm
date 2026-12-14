import { Body, Controller, Delete, Get, HttpCode, Inject, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles } from '../auth/decorators.js';
import type { AuthUser } from '../common/request.js';
import {
  createLeadSchema,
  listLeadsSchema,
  noteSchema,
  updateLeadSchema,
  type CreateLeadBody,
  type ListLeadsQuery,
  type UpdateLeadBody,
} from './leads.schemas.js';
import { LeadsService } from './leads.service.js';

const leadId = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);

@Controller('leads')
export class LeadsController {
  constructor(@Inject(LeadsService) private readonly leads: LeadsService) {}

  @Get()
  list(@Query({ schema: listLeadsSchema }) q: ListLeadsQuery) {
    return this.leads.list(q);
  }

  @Get('stats')
  stats() {
    return this.leads.stats();
  }

  @Get(':id')
  get(@Param('id', { schema: leadId }) id: number) {
    return this.leads.get(id);
  }

  @Post()
  create(@CurrentUser() u: AuthUser, @Body({ schema: createLeadSchema }) b: CreateLeadBody) {
    return this.leads.create(u, b);
  }

  @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param('id', { schema: leadId }) id: number, @Body({ schema: updateLeadSchema }) b: UpdateLeadBody) {
    return this.leads.update(u, id, b);
  }

  @Roles('admin', 'manager')
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', { schema: leadId }) id: number) {
    return this.leads.remove(id);
  }

  @Post(':id/notes')
  addNote(@CurrentUser() u: AuthUser, @Param('id', { schema: leadId }) id: number, @Body({ schema: noteSchema }) b: { body: string }) {
    return this.leads.addNote(u, id, b.body);
  }
}

@Module({
  controllers: [LeadsController],
  providers: [LeadsService],
  exports: [LeadsService],
})
export class LeadsModule {}
