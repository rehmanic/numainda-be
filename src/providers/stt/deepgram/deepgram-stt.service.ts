import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeepgramClient } from '@deepgram/sdk';
import type {
  ISTTProvider,
  ISTTStream,
  STTConfig,
  STTStreamEvents,
  AudioFormat,
} from '../../interfaces/index.js';

// ──────────────────────────────────────────────
// Deepgram STT Stream (wraps a single live session)
// ──────────────────────────────────────────────

class DeepgramSTTStream implements ISTTStream {
  private readonly listeners = new Map<
    keyof STTStreamEvents,
    Array<(...args: any[]) => void>
  >();
  private keepAliveTimer?: NodeJS.Timeout;

  constructor(private readonly socket: any) {
    this.wireEvents();
    this.startKeepAlive();
  }

  private startKeepAlive(): void {
    this.keepAliveTimer = setInterval(() => {
      try {
        this.socket.sendKeepAlive?.({ type: 'KeepAlive' });
      } catch {
        // Ignore if socket is closed or not ready
      }
    }, 5000);
  }

  private wireEvents(): void {
    this.socket.on('message', (message: any) => {
      if (message.type === 'Results') {
        const alt = message.channel?.alternatives?.[0];
        if (!alt) return;

        const text: string = alt.transcript ?? '';
        if (text.trim() === '') return;

        this.emit('transcript', {
          text,
          isFinal: !!message.is_final,
          confidence: alt.confidence ?? 0,
        });
      } else if (message.type === 'SpeechStarted') {
        this.emit('speech_start');
      } else if (message.type === 'UtteranceEnd') {
        this.emit('speech_end');
      } else if (message.type === 'Error') {
        this.emit('error', new Error(message.message || 'Deepgram STT error'));
      }
    });

    this.socket.on('error', (err: any) => {
      this.emit('error', err instanceof Error ? err : new Error(String(err)));
    });

    this.socket.on('close', () => {
      this.emit('close');
    });
  }

  write(audioChunk: Buffer): void {
    this.socket.sendMedia(audioChunk);
  }

  on<K extends keyof STTStreamEvents>(
    event: K,
    cb: STTStreamEvents[K],
  ): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(cb);
  }

  close(): void {
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = undefined;
    }
    try {
      this.socket.sendFinalize?.({ type: 'Finalize' });
      this.socket.sendCloseStream?.({ type: 'CloseStream' });
      this.socket.close();
    } catch {
      // Socket may already be closed
    }
  }

  private emit<K extends keyof STTStreamEvents>(
    event: K,
    ...args: Parameters<STTStreamEvents[K]>
  ): void {
    const cbs = this.listeners.get(event);
    if (!cbs) return;
    for (const cb of cbs) {
      try {
        (cb as (...a: any[]) => void)(...args);
      } catch (err) {
        console.error(`[DeepgramSTTStream] Listener error on "${event}":`, err);
      }
    }
  }
}

// ──────────────────────────────────────────────
// Deepgram STT Provider (NestJS Injectable)
// ──────────────────────────────────────────────

@Injectable()
export class DeepgramSTTService implements ISTTProvider {
  readonly name = 'deepgram';

  readonly inputFormat: AudioFormat = {
    encoding: 'mulaw',
    sampleRate: 8_000,
    channels: 1,
  };

  private readonly logger = new Logger(DeepgramSTTService.name);
  private readonly client: DeepgramClient;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.getOrThrow<string>('DEEPGRAM_API_KEY');
    this.client = new DeepgramClient({ apiKey });
    this.logger.log('Deepgram STT provider initialised');
  }

  async createStream(config: STTConfig): Promise<ISTTStream> {
    this.logger.log('Connecting to Deepgram STT WebSocket stream...');
    const socket = await this.client.listen.v1.connect({
      model: (config.model ?? 'nova-3') as any,
      language: config.language ?? 'en',
      smart_format: 'true',
      punctuate: 'true',
      interim_results: (config.interimResults ?? true) ? 'true' : 'false',
      utterance_end_ms: 1000,
      vad_events: 'true',
      encoding: 'mulaw' as any,
      sample_rate: 8000,
      channels: 1,
    });

    const stream = new DeepgramSTTStream(socket);

    socket.connect();
    try {
      await Promise.race([
        socket.waitForOpen(),
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error('Deepgram STT connection handshake exceeded 10s')),
            10000,
          ),
        ),
      ]);
      this.logger.log('Deepgram STT stream opened successfully');
    } catch (err: any) {
      this.logger.warn(`Deepgram STT handshake note: ${err.message} (continuing in background)`);
    }

    return stream;
  }
}
