import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { InboundConfig, CallLog } from '../database/entities/index.js';
import { InboundService } from './inbound.service.js';
import { InboundController } from './inbound.controller.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { VoicePipelineModule } from '../voice-pipeline/voice-pipeline.module.js';
import { CallLogsModule } from '../call-logs/call-logs.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([InboundConfig, CallLog]),
    ConfigModule,
    ProvidersModule,
    VoicePipelineModule,
    CallLogsModule,
  ],
  controllers: [InboundController],
  providers: [InboundService],
  exports: [InboundService],
})
export class InboundModule {}

