import { Injectable, Inject, Logger, NotFoundException } from '@nestjs/common';
import {
  CALL_CONTROL_PROVIDER,
  STT_PROVIDER,
  TTS_PROVIDER,
  LLM_PROVIDER,
} from '../providers/interfaces/index.js';
import type {
  ICallControlProvider,
  ISTTProvider,
  ITTSProvider,
  ILLMProvider,
} from '../providers/interfaces/index.js';
import { PipelineSession } from './pipeline-session.js';
import type { PipelineSessionConfig } from './pipeline-session.js';

export interface CreateSessionOptions {
  callId: string;
  campaign: PipelineSessionConfig['campaign'];
  lead?: PipelineSessionConfig['lead'];
  onAudioOutput?: (chunk: Buffer) => void;
  onClearAudio?: () => void;
  onTranscript?: (speaker: 'user' | 'assistant', text: string) => void;
  onTransfer?: (to: string) => void;
  onError?: (err: Error) => void;
}

@Injectable()
export class VoicePipelineService {
  private readonly logger = new Logger(VoicePipelineService.name);
  private readonly sessions = new Map<string, PipelineSession>();

  constructor(
    @Inject(CALL_CONTROL_PROVIDER)
    private readonly callControl: ICallControlProvider,
    @Inject(STT_PROVIDER)
    private readonly sttProvider: ISTTProvider,
    @Inject(TTS_PROVIDER)
    private readonly ttsProvider: ITTSProvider,
    @Inject(LLM_PROVIDER)
    private readonly llmProvider: ILLMProvider,
  ) {}

  async createSession(options: CreateSessionOptions): Promise<PipelineSession> {
    if (this.sessions.has(options.callId)) {
      this.logger.warn(`Session for call ${options.callId} already exists`);
      return this.sessions.get(options.callId)!;
    }

    const session = new PipelineSession({
      ...options,
      callControl: this.callControl,
      sttProvider: this.sttProvider,
      ttsProvider: this.ttsProvider,
      llmProvider: this.llmProvider,
    });

    // Register session IMMEDIATELY in map so incoming audio chunks are never dropped
    this.sessions.set(options.callId, session);
    this.logger.log(`Created pipeline session for call ${options.callId}`);

    await session.start();

    return session;
  }

  getSession(callId: string): PipelineSession | undefined {
    return this.sessions.get(callId);
  }

  pushAudio(callId: string, chunk: Buffer): void {
    const session = this.sessions.get(callId);
    if (!session) {
      this.logger.warn(`No active session found for call ${callId}`);
      return;
    }
    session.pushAudio(chunk);
  }

  endSession(callId: string): string {
    const session = this.sessions.get(callId);
    if (!session) {
      throw new NotFoundException(`No active session found for call ${callId}`);
    }

    const transcript = session.stop();
    this.sessions.delete(callId);
    this.logger.log(`Ended pipeline session for call ${callId}`);
    return transcript;
  }

  getActiveSessionsCount(): number {
    return this.sessions.size;
  }
}

