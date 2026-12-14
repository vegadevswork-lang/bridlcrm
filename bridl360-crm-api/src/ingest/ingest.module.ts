import { Module } from '@nestjs/common';
import { LeadsModule } from '../leads/leads.controller.js';
import { IngestController } from './ingest.controller.js';

@Module({
  imports: [LeadsModule],
  controllers: [IngestController],
})
export class IngestModule {}
