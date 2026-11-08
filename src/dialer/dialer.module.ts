import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Campaign, Lead, CallLog, InboundConfig } from '../database/entities/index.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { VoicePipelineModule } from '../voice-pipeline/voice-pipeline.module.js';
import { DialerService } from './dialer.service.js';
import { DialerController } from './dialer.controller.js';
import { MediaStreamGateway } from './media-stream.gateway.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Campaign, Lead, CallLog, InboundConfig]),
    ProvidersModule,
    VoicePipelineModule,
  ],
  controllers: [DialerController],
  providers: [DialerService, MediaStreamGateway],
  exports: [DialerService, MediaStreamGateway],
})
export class DialerModule {}

