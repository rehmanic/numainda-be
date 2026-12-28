import {
  Controller,
  Post,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ClerkAuthGuard, CurrentUser } from '../auth/index.js';
import { DialerService } from './dialer.service.js';
import { QuickDialDto } from './dto/quick-dial.dto.js';
import { CallLog } from '../database/entities/index.js';

@ApiTags('dialer')
@ApiBearerAuth()
@UseGuards(ClerkAuthGuard)
@Controller('dialer')
export class DialerController {
  constructor(private readonly dialerService: DialerService) {}

  @Post('call')
  @ApiOperation({ summary: 'Initiate an immediate agentic outbound call to a single number' })
  @ApiResponse({ status: 201, type: CallLog })
  async quickDial(
    @CurrentUser('userId') userId: string,
    @Body() dto: QuickDialDto,
  ): Promise<CallLog> {
    return this.dialerService.quickDial(userId, dto);
  }

  @Post('campaigns/:campaignId/process')
  @ApiOperation({ summary: 'Trigger or advance the outbound dialing queue for a campaign' })
  @ApiResponse({ status: 200, description: 'Queue processing triggered' })
  async processCampaign(
    @Param('campaignId') campaignId: string,
  ): Promise<{ triggered: boolean }> {
    await this.dialerService.processCampaignQueue(campaignId);
    return { triggered: true };
  }
}

