import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import {
  Campaign,
  Lead,
  CallLog,
  InboundConfig,
  KnowledgeDocument,
  Integration,
} from './entities/index.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const databaseUrl = configService.get<string>('DATABASE_URL');
        const nodeEnv = configService.get<string>('NODE_ENV', 'development');
        const isProd = nodeEnv === 'production';

        const isSupabase =
          databaseUrl?.includes('supabase.co') ||
          databaseUrl?.includes('supabase.com') ||
          configService.get<string>('DB_SSL') === 'true';

        // SSL is required for Supabase and production, disabled for local dev
        const ssl = isSupabase || isProd ? { rejectUnauthorized: false } : false;

        if (databaseUrl) {
          return {
            type: 'postgres',
            url: databaseUrl,
            entities: [Campaign, Lead, CallLog, InboundConfig, KnowledgeDocument, Integration],
            synchronize: configService.get<string>('DB_SYNCHRONIZE')
              ? configService.get<string>('DB_SYNCHRONIZE') === 'true'
              : !isProd,
            ssl,
            extra: {
              max: 10,
              idleTimeoutMillis: 20000,
              connectionTimeoutMillis: 10000,
              keepAlive: true,
              keepAliveInitialDelayMillis: 10000,
            },
          };
        }

        // Fallback to individual connection parameters for local dev
        return {
          type: 'postgres',
          host: configService.get<string>('DB_HOST', 'localhost'),
          port: configService.get<number>('DB_PORT', 5432),
          username: configService.get<string>('DB_USERNAME', 'postgres'),
          password: configService.get<string>('DB_PASSWORD', 'postgres'),
          database: configService.get<string>('DB_NAME', 'numainda'),
          entities: [Campaign, Lead, CallLog, InboundConfig, KnowledgeDocument, Integration],
          synchronize: configService.get<string>('DB_SYNCHRONIZE')
            ? configService.get<string>('DB_SYNCHRONIZE') === 'true'
            : !isProd,
          ssl,
        };
      },
    }),
    TypeOrmModule.forFeature([
      Campaign,
      Lead,
      CallLog,
      InboundConfig,
      KnowledgeDocument,
      Integration,
    ]),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}

