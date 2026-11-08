import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CallLog, Campaign, Lead } from '../database/entities/index.js';
import { CallLogsService } from './call-logs.service.js';
import { CallLogsController } from './call-logs.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([CallLog, Campaign, Lead])],
  controllers: [CallLogsController],
  providers: [CallLogsService],
  exports: [CallLogsService],
})
export class CallLogsModule {}

