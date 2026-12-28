import { Module } from '@nestjs/common';
import { ProvidersModule } from '../providers/providers.module.js';
import { DialerModule } from '../dialer/dialer.module.js';
import { WebhooksController } from './webhooks.controller.js';

@Module({
  imports: [ProvidersModule, DialerModule],
  controllers: [WebhooksController],
})
export class WebhooksModule {}

