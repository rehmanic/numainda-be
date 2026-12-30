import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { TelephonyModule } from './telephony/telephony.module';
import { AuthModule } from './auth';
import { ProvidersModule } from './providers/providers.module.js';
import { DatabaseModule } from './database/database.module.js';
import { CampaignsModule } from './campaigns/campaigns.module.js';
import { LeadsModule } from './leads/leads.module.js';
import { VoicePipelineModule } from './voice-pipeline/voice-pipeline.module.js';
import { DialerModule } from './dialer/dialer.module.js';
import { WebhooksModule } from './webhooks/webhooks.module.js';
import { CallLogsModule } from './call-logs/call-logs.module.js';
import { InboundModule } from './inbound/inbound.module.js';
import { KnowledgeModule } from './knowledge/knowledge.module.js';
import { IntegrationsModule } from './integrations/integrations.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    AuthModule,
    TelephonyModule,
    ProvidersModule,
    DatabaseModule,
    CampaignsModule,
    LeadsModule,
    VoicePipelineModule,
    DialerModule,
    WebhooksModule,
    CallLogsModule,
    InboundModule,
    KnowledgeModule,
    IntegrationsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }
