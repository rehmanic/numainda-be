import { Module } from '@nestjs/common';
import { ProvidersModule } from '../providers/providers.module.js';
import { VoicePipelineService } from './voice-pipeline.service.js';

@Module({
  imports: [ProvidersModule],
  providers: [VoicePipelineService],
  exports: [VoicePipelineService],
})
export class VoicePipelineModule {}

