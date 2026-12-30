import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ClerkAuthGuard, CurrentUser, Public } from '../auth/index.js';
import { IntegrationsService } from './integrations.service.js';

@ApiTags('integrations')
@Controller('integrations')
export class IntegrationsController {
  private readonly logger = new Logger(IntegrationsController.name);

  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get()
  @ApiBearerAuth()
  @UseGuards(ClerkAuthGuard)
  @ApiOperation({ summary: 'Get integration connection status' })
  getStatus(@CurrentUser('userId') userId: string) {
    return this.integrationsService.getStatus(userId);
  }

  @Get('google-calendar/connect')
  @ApiBearerAuth()
  @UseGuards(ClerkAuthGuard)
  @ApiOperation({ summary: 'Get Google Calendar OAuth URL' })
  connect(@CurrentUser('userId') userId: string) {
    return this.integrationsService.createGoogleCalendarConnectUrl(userId);
  }

  @Public()
  @Get('google-calendar/callback')
  @ApiOperation({ summary: 'Google Calendar OAuth callback' })
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    if (error || !code || !state) {
      return res.redirect(
        this.integrationsService.getFrontendRedirect({
          error: error || 'missing_code',
        }),
      );
    }

    try {
      await this.integrationsService.completeGoogleCalendarOAuth(code, state);
      return res.redirect(
        this.integrationsService.getFrontendRedirect({ connected: 'google_calendar' }),
      );
    } catch (err: any) {
      const cause = err?.cause?.code || err?.cause?.message;
      this.logger.error(
        `Google Calendar OAuth callback failed: ${err?.message || err}${cause ? ` (${cause})` : ''}`,
      );
      return res.redirect(
        this.integrationsService.getFrontendRedirect({ error: 'oauth_failed' }),
      );
    }
  }

  @Get('google-calendar/tools')
  @ApiBearerAuth()
  @UseGuards(ClerkAuthGuard)
  @ApiOperation({ summary: 'List Google Calendar MCP tools' })
  listTools(@CurrentUser('userId') userId: string) {
    return this.integrationsService.listGoogleCalendarTools(userId);
  }

  @Post('google-calendar/test')
  @ApiBearerAuth()
  @UseGuards(ClerkAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Test Google Calendar MCP with list_calendars' })
  test(@CurrentUser('userId') userId: string) {
    return this.integrationsService.testGoogleCalendar(userId);
  }

  @Delete('google-calendar')
  @ApiBearerAuth()
  @UseGuards(ClerkAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Disconnect Google Calendar' })
  async disconnect(@CurrentUser('userId') userId: string): Promise<void> {
    await this.integrationsService.disconnectGoogleCalendar(userId);
  }
}
