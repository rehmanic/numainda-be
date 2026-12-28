import {
  Controller,
  Get,
  Patch,
  Post,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ClerkAuthGuard, CurrentUser } from '../auth/index.js';
import { InboundService } from './inbound.service.js';
import { CallLogsService } from '../call-logs/call-logs.service.js';
import { UpdateInboundConfigDto } from './dto/update-inbound-config.dto.js';
import { InboundConfig, CallLog } from '../database/entities/index.js';

@ApiTags('inbound')
@ApiBearerAuth()
@UseGuards(ClerkAuthGuard)
@Controller('inbound')
export class InboundController {
  constructor(
    private readonly inboundService: InboundService,
    private readonly callLogsService: CallLogsService,
  ) {}

  @Get('config')
  @ApiOperation({ summary: 'Get current inbound receptionist configuration' })
  @ApiResponse({ status: 200, type: InboundConfig })
  async getConfig(
    @CurrentUser('userId') userId: string,
  ): Promise<InboundConfig> {
    return this.inboundService.getOrCreateConfig(userId);
  }

  @Patch('config')
  @ApiOperation({ summary: 'Update inbound receptionist settings' })
  @ApiResponse({ status: 200, type: InboundConfig })
  async updateConfig(
    @CurrentUser('userId') userId: string,
    @Body() dto: UpdateInboundConfigDto,
  ): Promise<InboundConfig> {
    return this.inboundService.updateConfig(userId, dto);
  }

  @Get('active-call')
  @ApiOperation({ summary: 'Get details of an active incoming AI call for the takeover banner' })
  async getActiveCall(): Promise<{
    active: boolean;
    callId?: string;
    from?: string;
    to?: string;
    startedAt?: Date;
  }> {
    return this.inboundService.getActiveInboundCall();
  }

  @Post('calls/:callId/takeover')
  @ApiOperation({ summary: 'Manually take over a live inbound call from the AI agent' })
  async takeoverCall(
    @CurrentUser('userId') userId: string,
    @Param('callId') callId: string,
  ): Promise<{ success: boolean; message: string; destination: string }> {
    return this.inboundService.takeoverCall(userId, callId);
  }

  @Get('calls')
  @ApiOperation({ summary: 'List all inbound call history logs' })
  @ApiResponse({ status: 200, type: [CallLog] })
  async getInboundCalls(
    @CurrentUser('userId') userId: string,
  ): Promise<CallLog[]> {
    return this.callLogsService.findInbound(userId);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get aggregated metrics for inbound calls' })
  async getInboundStats(
    @CurrentUser('userId') userId: string,
  ) {
    return this.callLogsService.getInboundStats(userId);
  }
}

