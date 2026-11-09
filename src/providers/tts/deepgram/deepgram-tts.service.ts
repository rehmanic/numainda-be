import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeepgramClient } from '@deepgram/sdk';
import type {
  ITTSProvider,
  ITTSStream,
  TTSStreamEvents,
  Voice,
  VoiceSettings,
  AudioFormat,
} from '../../interfaces/index.js';

// ──────────────────────────────────────────────
// Deepgram TTS Stream (wraps a single synthesis)
// ──────────────────────────────────────────────

class DeepgramTTSStream implements ITTSStream {
  private readonly listeners = new Map<
    keyof TTSStreamEvents,
    Array<(...args: any[]) => void>
  >();
  private cancelled = false;

  on<K extends keyof TTSStreamEvents>(
    event: K,
    cb: TTSStreamEvents[K],
  ): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(cb);
  }

  cancel(): void {
    this.cancelled = true;
  }

  _emitAudio(chunk: Buffer): void {
    if (this.cancelled) return;
    this.emit('audio', chunk);
  }

  _emitDone(): void {
    this.emit('done');
  }

  _emitError(err: Error): void {
    this.emit('error', err);
  }

  get isCancelled(): boolean {
    return this.cancelled;
  }

  private emit<K extends keyof TTSStreamEvents>(
    event: K,
    ...args: Parameters<TTSStreamEvents[K]>
  ): void {
    const cbs = this.listeners.get(event);
    if (!cbs) return;
    for (const cb of cbs) {
      try {
        (cb as (...a: any[]) => void)(...args);
      } catch (err) {
        console.error(`[DeepgramTTSStream] Listener error on "${event}":`, err);
      }
    }
  }
}

// ──────────────────────────────────────────────
// Deepgram Aura voices catalogue
// ──────────────────────────────────────────────

const DEEPGRAM_VOICES: Voice[] = [
  { id: 'aura-asteria-en', name: 'Asteria', language: 'en', gender: 'female' },
  { id: 'aura-luna-en', name: 'Luna', language: 'en', gender: 'female' },
  { id: 'aura-stella-en', name: 'Stella', language: 'en', gender: 'female' },
  { id: 'aura-athena-en', name: 'Athena', language: 'en', gender: 'female' },
  { id: 'aura-hera-en', name: 'Hera', language: 'en', gender: 'female' },
  { id: 'aura-orion-en', name: 'Orion', language: 'en', gender: 'male' },
  { id: 'aura-arcas-en', name: 'Arcas', language: 'en', gender: 'male' },
  { id: 'aura-perseus-en', name: 'Perseus', language: 'en', gender: 'male' },
  { id: 'aura-angus-en', name: 'Angus', language: 'en', gender: 'male' },
  { id: 'aura-orpheus-en', name: 'Orpheus', language: 'en', gender: 'male' },
  { id: 'aura-helios-en', name: 'Helios', language: 'en', gender: 'male' },
  { id: 'aura-zeus-en', name: 'Zeus', language: 'en', gender: 'male' },
];

// ──────────────────────────────────────────────
// Deepgram TTS Provider (NestJS Injectable)
// ──────────────────────────────────────────────

@Injectable()
export class DeepgramTTSService implements ITTSProvider {
  readonly name = 'deepgram';

  readonly outputFormat: AudioFormat = {
    encoding: 'mulaw',
    sampleRate: 8_000,
    channels: 1,
  };

  private readonly logger = new Logger(DeepgramTTSService.name);
  private readonly client: DeepgramClient;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.getOrThrow<string>('DEEPGRAM_API_KEY');
    this.client = new DeepgramClient({ apiKey });
    this.logger.log('Deepgram TTS provider initialised');
  }

  private async generateWithRetry(options: any, maxRetries = 2): Promise<any> {
    let lastErr: any;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await this.client.speak.v1.audio.generate(options);
      } catch (err: any) {
        lastErr = err;
        if (attempt < maxRetries) {
          this.logger.warn(
            `Deepgram TTS generate failed (attempt ${attempt}/${maxRetries}): ${err.message}. Retrying...`,
          );
          await new Promise((r) => setTimeout(r, 200));
        }
      }
    }
    throw lastErr;
  }

  // ── Full-text synthesis ─────────────────────

  async synthesize(
    text: string,
    voiceId: string,
    _settings?: VoiceSettings,
  ): Promise<ITTSStream> {
    const stream = new DeepgramTTSStream();

    setImmediate(async () => {
      try {
        const response = await this.generateWithRetry({
          text,
          model: voiceId as any,
          encoding: 'mulaw' as any,
          sample_rate: 8000,
          container: 'none' as any,
        });

        const readable = response.stream?.();
        if (readable) {
          if (typeof (readable as any).getReader === 'function') {
            const reader = (readable as any).getReader();
            while (true) {
              if (stream.isCancelled) break;
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                stream._emitAudio(Buffer.isBuffer(value) ? value : Buffer.from(value));
              }
            }
          } else if (typeof (readable as any)[Symbol.asyncIterator] === 'function') {
            for await (const chunk of (readable as any)) {
              if (stream.isCancelled) break;
              if (chunk) {
                stream._emitAudio(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
              }
            }
          }
        } else if (typeof response.arrayBuffer === 'function') {
          const arrayBuf = await response.arrayBuffer();
          if (!stream.isCancelled) {
            stream._emitAudio(Buffer.from(arrayBuf));
          }
        }

        stream._emitDone();
      } catch (err) {
        stream._emitError(
          err instanceof Error ? err : new Error(String(err)),
        );
      }
    });

    return stream;
  }

  // ── Streaming synthesis ─────────────────────

  async streamSynthesize(
    textStream: AsyncIterable<string>,
    voiceId: string,
    _settings?: VoiceSettings,
  ): Promise<ITTSStream> {
    const stream = new DeepgramTTSStream();

    setImmediate(async () => {
      try {
        let buffer = '';
        const clauseEnders = /[.!?](\s+|$)|[,;]\s+/;

        for await (const chunk of textStream) {
          if (stream.isCancelled) break;
          buffer += chunk;

          while (true) {
            const match = buffer.match(clauseEnders);
            if (!match) break;
            const splitIdx = match.index! + match[0].length;
            const sentence = buffer.slice(0, splitIdx).trim();
            buffer = buffer.slice(splitIdx).trimStart();

            if (sentence && sentence.length > 2) {
              this.logger.log(`Synthesizing streaming chunk: "${sentence}"`);
              await this.synthesizeChunk(sentence, voiceId, stream);
              if (stream.isCancelled) break;
            }
          }
        }

        if (!stream.isCancelled && buffer.trim()) {
          this.logger.log(`Synthesizing trailing chunk: "${buffer.trim()}"`);
          await this.synthesizeChunk(buffer.trim(), voiceId, stream);
        }

        stream._emitDone();
      } catch (err) {
        stream._emitError(
          err instanceof Error ? err : new Error(String(err)),
        );
      }
    });

    return stream;
  }

  // ── Voice catalogue ─────────────────────────

  async listVoices(): Promise<Voice[]> {
    return DEEPGRAM_VOICES;
  }

  async previewVoice(
    voiceId: string,
    sampleText = 'Hello, I am your AI voice agent. How can I help you today?',
  ): Promise<Buffer> {
    const response = await this.client.speak.v1.audio.generate({
      text: sampleText,
      model: voiceId as any,
      encoding: 'mulaw' as any,
      sample_rate: 8000,
      container: 'none' as any,
    });

    const arrayBuf = await response.arrayBuffer();
    return Buffer.from(arrayBuf);
  }

  // ── Internal helpers ────────────────────────

  private async synthesizeChunk(
    text: string,
    voiceId: string,
    stream: DeepgramTTSStream,
  ): Promise<void> {
    const response = await this.generateWithRetry({
      text,
      model: voiceId as any,
      encoding: 'mulaw' as any,
      sample_rate: 8000,
      container: 'none' as any,
    });

    const readable = response.stream?.();
    if (readable) {
      if (typeof (readable as any).getReader === 'function') {
        const reader = (readable as any).getReader();
        while (true) {
          if (stream.isCancelled) break;
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            stream._emitAudio(Buffer.isBuffer(value) ? value : Buffer.from(value));
          }
        }
      } else if (typeof (readable as any)[Symbol.asyncIterator] === 'function') {
        for await (const chunk of (readable as any)) {
          if (stream.isCancelled) break;
          if (chunk) {
            stream._emitAudio(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
        }
      }
    } else if (typeof response.arrayBuffer === 'function') {
      const arrayBuf = await response.arrayBuffer();
      if (!stream.isCancelled) {
        stream._emitAudio(Buffer.from(arrayBuf));
      }
    }
  }
}
