import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createOAuthState, verifyOAuthState } from './oauth-state.js';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

export const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.freebusy',
  'https://www.googleapis.com/auth/calendar.events.readonly',
  'https://www.googleapis.com/auth/calendar.events',
];

export type GoogleTokenSet = {
  accessToken: string;
  refreshToken?: string;
  expiresAt: Date;
};

@Injectable()
export class GoogleOAuthService {
  private readonly logger = new Logger(GoogleOAuthService.name);

  constructor(private readonly configService: ConfigService) {}

  createConnectUrl(userId: string): string {
    const clientId = this.configService.getOrThrow<string>('GOOGLE_CLIENT_ID');
    const redirectUri = this.configService.getOrThrow<string>('GOOGLE_REDIRECT_URI');
    const secret = this.configService.getOrThrow<string>('GOOGLE_CLIENT_SECRET');

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: GOOGLE_CALENDAR_SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state: createOAuthState(userId, secret),
    });

    return `${GOOGLE_AUTH_URL}?${params.toString()}`;
  }

  readUserIdFromState(state: string): string {
    const secret = this.configService.getOrThrow<string>('GOOGLE_CLIENT_SECRET');
    try {
      return verifyOAuthState(state, secret).userId;
    } catch (error: any) {
      this.logger.warn(`OAuth state rejected: ${error?.message || error}`);
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
  }

  async exchangeCode(code: string): Promise<GoogleTokenSet> {
    return this.requestTokens({
      code,
      grant_type: 'authorization_code',
      redirect_uri: this.configService.getOrThrow<string>('GOOGLE_REDIRECT_URI'),
    });
  }

  async refreshAccessToken(refreshToken: string): Promise<GoogleTokenSet> {
    return this.requestTokens({
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });
  }

  private async requestTokens(
    extra: Record<string, string>,
  ): Promise<GoogleTokenSet> {
    const body = new URLSearchParams({
      client_id: this.configService.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      client_secret: this.configService.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
      ...extra,
    });

    const response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    const payload = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!response.ok || !payload.access_token) {
      this.logger.warn(
        `Google token request failed: ${payload.error_description || payload.error || response.status}`,
      );
      throw new UnauthorizedException('Failed to obtain Google access token');
    }

    const expiresIn = payload.expires_in ?? 3600;
    return {
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token,
      expiresAt: new Date(Date.now() + expiresIn * 1000),
    };
  }
}
