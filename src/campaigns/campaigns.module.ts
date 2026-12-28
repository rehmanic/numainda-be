import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Campaign, Lead } from '../database/entities/index.js';
import { CampaignsService } from './campaigns.service.js';
import { CampaignsController } from './campaigns.controller.js';
import { DialerModule } from '../dialer/dialer.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Campaign, Lead]),
    forwardRef(() => DialerModule),
  ],
  controllers: [CampaignsController],
  providers: [CampaignsService],
  exports: [CampaignsService],
})
export class CampaignsModule {}
