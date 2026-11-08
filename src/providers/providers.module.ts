import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  STT_PROVIDER,
  TTS_PROVIDER,
  LLM_PROVIDER,
  CALL_CONTROL_PROVIDER,
} from './interfaces/index.js';
import { DeepgramSTTService } from './stt/deepgram/index.js';
import { DeepgramTTSService } from './tts/deepgram/index.js';
import { GeminiLLMService } from './llm/gemini/index.js';
import { TelnyxCallControlService } from './call-control/telnyx/index.js';

@Module({
  providers: [
    // ── Concrete provider services ──
    DeepgramSTTService,
    DeepgramTTSService,
    GeminiLLMService,
    TelnyxCallControlService,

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
  ],
  exports: [
    CALL_CONTROL_PROVIDER,
    STT_PROVIDER,
    TTS_PROVIDER,
    LLM_PROVIDER,
  ],
})
export class ProvidersModule {}
