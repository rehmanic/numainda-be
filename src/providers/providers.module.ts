import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  STT_PROVIDER,
  TTS_PROVIDER,
  LLM_PROVIDER,
  CALL_CONTROL_PROVIDER,
  EMBEDDING_PROVIDER,
  VECTOR_STORE,
} from './interfaces/index.js';
import { DeepgramSTTService } from './stt/deepgram/index.js';
import { DeepgramTTSService } from './tts/deepgram/index.js';
import { GeminiLLMService } from './llm/gemini/index.js';
import { TelnyxCallControlService } from './call-control/telnyx/index.js';
import { GeminiEmbeddingService } from './embedding/gemini/index.js';
import { PineconeVectorStore } from './vector/pinecone/index.js';
import { PgVectorStore } from './vector/pgvector/index.js';
import { DatabaseModule } from '../database/database.module.js';

@Module({
  imports: [DatabaseModule],
  providers: [
    // ── Concrete provider services ──
    DeepgramSTTService,
    DeepgramTTSService,
    GeminiLLMService,
    TelnyxCallControlService,
    GeminiEmbeddingService,
    PineconeVectorStore,
    PgVectorStore,

    // ── Call Control Provider (factory — swap implementation via env) ──
    {
      provide: CALL_CONTROL_PROVIDER,
      useFactory: (
        configService: ConfigService,
        telnyxCallControl: TelnyxCallControlService,
      ) => {
        const provider = configService
          .get<string>('CALL_CONTROL_PROVIDER', 'telnyx')
          .toLowerCase();

        switch (provider) {
          case 'telnyx':
            return telnyxCallControl;
          default:
            throw new Error(
              `Unsupported Call Control provider: ${provider}`,
            );
        }
      },
      inject: [ConfigService, TelnyxCallControlService],
    },

    // ── STT Provider (factory — swap implementation via env) ──
    {
      provide: STT_PROVIDER,
      useFactory: (
        configService: ConfigService,
        deepgramSTT: DeepgramSTTService,
      ) => {
        const provider = configService
          .get<string>('STT_PROVIDER', 'deepgram')
          .toLowerCase();

        switch (provider) {
          case 'deepgram':
            return deepgramSTT;
          default:
            throw new Error(`Unsupported STT provider: ${provider}`);
        }
      },
      inject: [ConfigService, DeepgramSTTService],
    },

    // ── TTS Provider (factory — swap implementation via env) ──
    {
      provide: TTS_PROVIDER,
      useFactory: (
        configService: ConfigService,
        deepgramTTS: DeepgramTTSService,
      ) => {
        const provider = configService
          .get<string>('TTS_PROVIDER', 'deepgram')
          .toLowerCase();

        switch (provider) {
          case 'deepgram':
            return deepgramTTS;
          default:
            throw new Error(`Unsupported TTS provider: ${provider}`);
        }
      },
      inject: [ConfigService, DeepgramTTSService],
    },

    // ── LLM Provider (factory — swap implementation via env) ──
    {
      provide: LLM_PROVIDER,
      useFactory: (
        configService: ConfigService,
        geminiLLM: GeminiLLMService,
      ) => {
        const provider = configService
          .get<string>('LLM_PROVIDER', 'gemini')
          .toLowerCase();

        switch (provider) {
          case 'gemini':
            return geminiLLM;
          default:
            throw new Error(`Unsupported LLM provider: ${provider}`);
        }
      },
      inject: [ConfigService, GeminiLLMService],
    },

    // ── Embedding Provider (factory — swap implementation via env) ──
    {
      provide: EMBEDDING_PROVIDER,
      useFactory: (
        configService: ConfigService,
        geminiEmbedding: GeminiEmbeddingService,
      ) => {
        const provider = configService
          .get<string>('EMBEDDING_PROVIDER', 'gemini')
          .toLowerCase();

        switch (provider) {
          case 'gemini':
            return geminiEmbedding;
          default:
            throw new Error(`Unsupported embedding provider: ${provider}`);
        }
      },
      inject: [ConfigService, GeminiEmbeddingService],
    },

    // ── Vector Store (factory — swap implementation via env) ──
    {
      provide: VECTOR_STORE,
      useFactory: (
        configService: ConfigService,
        pineconeStore: PineconeVectorStore,
        pgvectorStore: PgVectorStore,
      ) => {
        const store = configService
          .get<string>('VECTOR_STORE', 'pinecone')
          .toLowerCase();

        switch (store) {
          case 'pinecone':
            return pineconeStore;
          case 'pgvector':
            return pgvectorStore;
          default:
            throw new Error(`Unsupported vector store: ${store}`);
        }
      },
      inject: [ConfigService, PineconeVectorStore, PgVectorStore],
    },
  ],
  exports: [
    CALL_CONTROL_PROVIDER,
    STT_PROVIDER,
    TTS_PROVIDER,
    LLM_PROVIDER,
    EMBEDDING_PROVIDER,
    VECTOR_STORE,
  ],
})
export class ProvidersModule {}
