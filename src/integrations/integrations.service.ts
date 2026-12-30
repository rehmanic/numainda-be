import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Integration } from '../database/entities/index.js';
import { CalendarMcpClient } from './calendar-mcp.client.js';
import { GoogleOAuthService } from './google-oauth.service.js';
import {
  decryptSecret,
  encryptSecret,
  resolveEncryptionKey,
} from './token-crypto.js';

const PROVIDER = 'google_calendar' as const;

@Injectable()
export class IntegrationsService {
  constructor(
    @InjectRepository(Integration)
    private readonly integrations: Repository<Integration>,
    private readonly configService: ConfigService,
    private readonly googleOAuth: GoogleOAuthService,
    private readonly calendarMcp: CalendarMcpClient,
  ) {}

  getFrontendRedirect(query?: Record<string, string>): string {
    const base = this.configService.get<string>(
      'FRONTEND_URL',
      'http://localhost:3000',
    );
    const url = new URL('/integrations', base);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        url.searchParams.set(key, value);
      }
    }
    return url.toString();
  }

  createGoogleCalendarConnectUrl(userId: string): { url: string } {
    return { url: this.googleOAuth.createConnectUrl(userId) };
  }

  async completeGoogleCalendarOAuth(code: string, state: string): Promise<void> {
    const userId = this.googleOAuth.readUserIdFromState(state);
    const tokens = await this.googleOAuth.exchangeCode(code);
    await this.saveTokens(userId, tokens.accessToken, tokens.refreshToken, tokens.expiresAt);
  }

  async getStatus(userId: string) {
    const integration = await this.integrations.findOne({
      where: { userId, provider: PROVIDER },
    });

    return {
      googleCalendar: {
        connected: Boolean(integration),
        expiresAt: integration?.expiresAt ?? null,
        updatedAt: integration?.updatedAt ?? null,
      },
    };
  }

  async listGoogleCalendarTools(userId: string) {
    const accessToken = await this.getValidAccessToken(userId);
    try {
      const tools = await this.calendarMcp.listTools(accessToken);
      return { tools };
    } catch (error: any) {
      throw new BadGatewayException(
        error?.message || 'Failed to list Calendar MCP tools',
      );
    }
  }

  async testGoogleCalendar(userId: string) {
    const accessToken = await this.getValidAccessToken(userId);
    try {
      const result = await this.calendarMcp.callTool(
        accessToken,
        'list_calendars',
        {},
      );
      return { tool: 'list_calendars', result };
    } catch (error: any) {
      throw new BadGatewayException(
        error?.message || 'Calendar MCP test failed',
      );
    }
  }

  async disconnectGoogleCalendar(userId: string): Promise<void> {
    const integration = await this.integrations.findOne({
      where: { userId, provider: PROVIDER },
    });
    if (!integration) {
      throw new NotFoundException('Google Calendar is not connected');
    }
    await this.integrations.remove(integration);
  }

  private async saveTokens(
    userId: string,
    accessToken: string,
    refreshToken: string | undefined,
    expiresAt: Date,
  ) {
    const key = this.encryptionKey();
    let integration = await this.integrations.findOne({
      where: { userId, provider: PROVIDER },
    });

    if (!integration) {
      integration = this.integrations.create({
        userId,
        provider: PROVIDER,
      });
    }

    integration.accessToken = encryptSecret(accessToken, key);
    if (refreshToken) {
      integration.refreshToken = encryptSecret(refreshToken, key);
    } else if (!integration.refreshToken) {
      throw new BadRequestException(
        'Google did not return a refresh token. Reconnect and grant consent again.',
      );
    }
    integration.expiresAt = expiresAt;
    await this.integrations.save(integration);
  }

  private async getValidAccessToken(userId: string): Promise<string> {
    const integration = await this.integrations.findOne({
      where: { userId, provider: PROVIDER },
    });
    if (!integration) {
      throw new NotFoundException('Google Calendar is not connected');
    }

    const key = this.encryptionKey();
    const expiresAt = integration.expiresAt?.getTime() ?? 0;
    const stillValid = expiresAt - Date.now() > 60_000;

    if (stillValid) {
      return decryptSecret(integration.accessToken, key);
    }

    if (!integration.refreshToken) {
      throw new BadRequestException('Google Calendar token expired. Reconnect the integration.');
    }

    const refreshed = await this.googleOAuth.refreshAccessToken(
      decryptSecret(integration.refreshToken, key),
    );
    await this.saveTokens(
      userId,
      refreshed.accessToken,
      refreshed.refreshToken,
      refreshed.expiresAt,
    );
    return refreshed.accessToken;
  }

  private encryptionKey(): Buffer {
    return resolveEncryptionKey(
      this.configService.getOrThrow<string>('TOKEN_ENCRYPTION_KEY'),
    );
  }
}
