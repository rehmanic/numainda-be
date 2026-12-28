import {
  Controller,
  Get,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ClerkAuthGuard, CurrentUser } from '../auth/index.js';
import { CallLogsService, CampaignStats } from './call-logs.service.js';
import { CallLog } from '../database/entities/index.js';

@ApiTags('call-logs')
@ApiBearerAuth()
@UseGuards(ClerkAuthGuard)
@Controller('campaigns/:campaignId')
export class CallLogsController {
  constructor(private readonly callLogsService: CallLogsService) {}

  @Get('calls')
  @ApiOperation({ summary: 'List all call logs for a campaign' })
  @ApiResponse({ status: 200, type: [CallLog] })
  async findAll(
    @CurrentUser('userId') userId: string,
    @Param('campaignId') campaignId: string,
  ): Promise<CallLog[]> {
    return this.callLogsService.findAll(userId, campaignId);
  }

  @Get('calls/:callId')
  @ApiOperation({ summary: 'Get specific call log with transcript' })
  @ApiResponse({ status: 200, type: CallLog })
  async findOne(
    @CurrentUser('userId') userId: string,
    @Param('campaignId') campaignId: string,
    @Param('callId') callId: string,
  ): Promise<CallLog> {
    return this.callLogsService.findOne(userId, campaignId, callId);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get summary metrics for a campaign' })
  async getStats(
    @CurrentUser('userId') userId: string,
    @Param('campaignId') campaignId: string,
  ): Promise<CampaignStats> {
    return this.callLogsService.getCampaignStats(userId, campaignId);
  }
}

