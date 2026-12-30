import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Integration } from '../database/entities/index.js';
import { CalendarMcpClient } from './calendar-mcp.client.js';
import { GoogleOAuthService } from './google-oauth.service.js';
import { IntegrationsController } from './integrations.controller.js';
import { IntegrationsService } from './integrations.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Integration])],
  controllers: [IntegrationsController],
  providers: [IntegrationsService, GoogleOAuthService, CalendarMcpClient],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}
