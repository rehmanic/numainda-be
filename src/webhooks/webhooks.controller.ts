import {
  Controller,
  Post,
  Body,
  Headers,
  Query,
  Inject,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CALL_CONTROL_PROVIDER } from '../providers/interfaces/index.js';
import type { ICallControlProvider } from '../providers/interfaces/index.js';
import { DialerService } from '../dialer/dialer.service.js';

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    @Inject(CALL_CONTROL_PROVIDER)
    private readonly callControl: ICallControlProvider,
    private readonly dialerService: DialerService,
  ) {}

  @Post('call-events')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ingest telephony provider call lifecycle webhook events' })
  async handleCallEvent(
    @Body() payload: any,
    @Headers() headers: Record<string, string>,
    @Query('campaignId') campaignId?: string,
    @Query('leadId') leadId?: string,
  ): Promise<{ received: boolean }> {
    try {
      const event = this.callControl.parseWebhookEvent(payload, headers);
      this.logger.log(
        `Received call event "${event.type}" (raw: "${payload?.data?.event_type}") for call ${event.callId}`,
      );

      // Handle the call lifecycle event in background to return 200 immediately to Telnyx
      this.dialerService
        .handleCallEvent(event, campaignId, leadId)
        .catch((err) => {
          this.logger.error(`Error handling call event ${event.type}: ${err.message}`, err.stack);
        });
    } catch (err: any) {
      this.logger.error(`Failed to parse call event: ${err.message}`);
    }

    return { received: true };
  }
}

