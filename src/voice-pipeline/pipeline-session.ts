import { Logger } from '@nestjs/common';
import type {
  ICallControlProvider,
  ISTTProvider,
  ISTTStream,
  ITTSProvider,
  ITTSStream,
  ILLMProvider,
  AudioFormat,
  TranscriptResult,
} from '../providers/interfaces/index.js';
import { AudioTranscoder } from '../providers/utils/index.js';
import { ConversationMemory } from './conversation-memory.js';

export interface PipelineSessionConfig {
  callId: string;
  campaign: {
    systemPrompt: string;
    llmModel?: string;
    voiceId?: string;
    voiceSettings?: Record<string, any>;
    transferNumber?: string;
    initialGreeting?: string;
  };
  lead?: {
    name?: string;
    phoneNumber?: string;
    customData?: Record<string, any>;
  };
  callControl: ICallControlProvider;
  sttProvider: ISTTProvider;
  ttsProvider: ITTSProvider;
  llmProvider: ILLMProvider;
  onAudioOutput?: (chunk: Buffer) => void;
  onClearAudio?: () => void;
  onTranscript?: (speaker: 'user' | 'assistant', text: string) => void;
  onTransfer?: (to: string) => void;
  onError?: (err: Error) => void;
}

export class PipelineSession {
  private readonly logger: Logger;
  readonly callId: string;
  private readonly memory: ConversationMemory;
  private readonly callControl: ICallControlProvider;
  private readonly sttProvider: ISTTProvider;
  private readonly ttsProvider: ITTSProvider;
  private readonly llmProvider: ILLMProvider;
  private readonly campaignConfig: PipelineSessionConfig['campaign'];

  private readonly telephonyFormat: AudioFormat = {
    encoding: 'mulaw',
    sampleRate: 8000,
    channels: 1,
  };

  private sttStream: ISTTStream | null = null;
  private activeTTSStream: ITTSStream | null = null;
  private isProcessing = false;
  private isSpeaking = false;
  private isClosed = false;
  private currentTurnId = 0;
  private speechStartedAt = 0;
  private readonly earlyAudioBuffer: Buffer[] = [];

  private readonly onAudioOutput?: (chunk: Buffer) => void;
  private readonly onClearAudio?: () => void;
  private readonly onTranscript?: (speaker: 'user' | 'assistant', text: string) => void;
  private readonly onTransfer?: (to: string) => void;
  private readonly onError?: (err: Error) => void;

  constructor(config: PipelineSessionConfig) {
    this.callId = config.callId;
    this.logger = new Logger(`PipelineSession:${this.callId}`);
    this.callControl = config.callControl;
    this.sttProvider = config.sttProvider;
    this.ttsProvider = config.ttsProvider;
    this.llmProvider = config.llmProvider;
    this.campaignConfig = config.campaign;

    this.onAudioOutput = config.onAudioOutput;
    this.onClearAudio = config.onClearAudio;
    this.onTranscript = config.onTranscript;
    this.onTransfer = config.onTransfer;
    this.onError = config.onError;

    // Combine lead variables for system prompt resolution
    const variables: Record<string, any> = {
      name: config.lead?.name || 'Customer',
      phone: config.lead?.phoneNumber || '',
      ...(config.lead?.customData || {}),
    };

    this.memory = new ConversationMemory({
      systemPrompt: config.campaign.systemPrompt,
      variables,
      transferNumber: config.campaign.transferNumber,
    });
  }

  async start(): Promise<void> {
    this.logger.log('Starting voice pipeline session');

    // 1. Concurrently initialize STT stream without blocking the initial greeting
    const sttPromise = this.initSTT();

    // 2. Play initial greeting immediately upon call answer
    if (this.campaignConfig.initialGreeting) {
      this.logger.log(`Speaking initial greeting: "${this.campaignConfig.initialGreeting}"`);
      await this.speakText(this.campaignConfig.initialGreeting);
    }

    // Wait for STT handshake to finalize so session is ready for caller reply
    await sttPromise;
  }

  private async initSTT(): Promise<void> {
    try {
      this.sttStream = await this.sttProvider.createStream({
        language: 'en',
        interimResults: true,
      });

      // 1. Barge-In: detect speech onset from STT Voice Activity Detection
      this.sttStream.on('speech_start', () => {
        this.handleBargeIn();
      });

      // 2. Transcripts: listen for finalized caller speech
      this.sttStream.on('transcript', (result: TranscriptResult) => {
        if (result.isFinal && result.text.trim()) {
          this.handleCallerSpeech(result.text.trim());
        }
      });

      this.sttStream.on('error', (err: Error) => {
        this.logger.error(`STT error: ${err.message}`, err.stack);
        this.onError?.(err);
      });

      this.sttStream.on('close', () => {
        this.logger.debug('STT stream closed');
      });

      // Flush any early audio chunks received during STT connection handshake
      while (this.earlyAudioBuffer.length > 0) {
        const chunk = this.earlyAudioBuffer.shift();
        if (chunk) {
          try {
            const transcoded = AudioTranscoder.transcode(
              chunk,
              this.telephonyFormat,
              this.sttProvider.inputFormat,
            );
            this.sttStream.write(transcoded);
          } catch (err: any) {
            this.logger.warn(`Error writing buffered audio chunk: ${err.message}`);
          }
        }
      }
    } catch (err: any) {
      this.logger.error(`Failed to initialize STT stream: ${err.message}`, err.stack);
    }
  }

  /**
   * Directly synthesizes and plays a discrete message (e.g. greeting or transfer announcement).
   */
  async speakText(text: string): Promise<void> {
    if (this.isClosed || !text.trim()) return;
    const turnId = ++this.currentTurnId;
    this.isSpeaking = false;
    try {
      const voiceId = this.campaignConfig.voiceId || 'aura-asteria-en';
      this.logger.log(`Synthesizing speech for: "${text}" [voice: ${voiceId}]`);
      const stream = await this.ttsProvider.synthesize(text, voiceId);
      this.activeTTSStream = stream;

      let chunkCount = 0;
      let totalBytes = 0;

      await new Promise<void>((resolve) => {
        stream.on('audio', (pcmChunk: Buffer) => {
          if (this.isClosed || turnId !== this.currentTurnId) return;
          if (!this.isSpeaking) {
            this.isSpeaking = true;
            this.speechStartedAt = Date.now();
          }
          chunkCount++;
          totalBytes += pcmChunk.length;
          const mulaw = AudioTranscoder.transcode(
            pcmChunk,
            this.ttsProvider.outputFormat,
            this.telephonyFormat,
          );
          this.onAudioOutput?.(mulaw);
        });

        stream.on('done', () => {
          if (turnId === this.currentTurnId) {
            this.logger.log(
              `Finished speaking "${text}" (${chunkCount} chunks, ${totalBytes} PCM bytes synthesized)`,
            );
            this.memory.addAssistantMessage(text);
            this.onTranscript?.('assistant', text);
            this.activeTTSStream = null;
          }
          resolve();
        });

        stream.on('error', (err: Error) => {
          if (turnId === this.currentTurnId) {
            this.logger.error(`Error in speakText: ${err.message}`, err.stack);
            this.activeTTSStream = null;
          }
          resolve();
        });
      });
    } catch (err: any) {
      this.logger.error(`Error speaking text "${text}": ${err.message}`, err.stack);
    } finally {
      if (turnId === this.currentTurnId) {
        this.isSpeaking = false;
      }
    }
  }

  /**
   * Push incoming audio chunk from the PSTN / WebRTC media stream into STT.
   */
  pushAudio(chunk: Buffer): void {
    if (this.isClosed) return;

    if (!this.sttStream) {
      // Buffer early incoming audio while STT WebSocket is establishing
      this.earlyAudioBuffer.push(chunk);
      return;
    }

    try {
      // Transcode telephony (8kHz mulaw) -> STT provider expected format (e.g. 16kHz linear16)
      const transcoded = AudioTranscoder.transcode(
        chunk,
        this.telephonyFormat,
        this.sttProvider.inputFormat,
      );
      this.sttStream.write(transcoded);
    } catch (err: any) {
      this.logger.error(`Error processing incoming audio chunk: ${err.message}`);
    }
  }

  /**
   * Aborts the active turn (cancels TTS, clears queued audio on telephony stream, resets flags).
   */
  private abortActiveTurn(): void {
    this.currentTurnId++;

    if (this.activeTTSStream) {
      this.activeTTSStream.cancel();
      this.activeTTSStream = null;
    }

    this.callControl.stopPlayback(this.callId).catch(() => {});
    this.onClearAudio?.();

    this.isSpeaking = false;
    this.isProcessing = false;
  }

  /**
   * Barge-in handler: Caller interrupted the agent while the agent is speaking.
   */
  private handleBargeIn(): void {
    // Barge-in is only valid when the agent is actively emitting audio to the caller.
    // If the agent is silent or processing tokens, VAD triggers are caller speech or room noise, not a barge-in.
    if (!this.isSpeaking) return;

    // Guard: ignore speech onset within the first 500ms of playback to prevent false triggers from acoustic echo/late phonemes
    if (Date.now() - this.speechStartedAt < 500) {
      return;
    }

    this.logger.log('Barge-in detected: cutting off active agent response');
    this.abortActiveTurn();
  }

  /**
   * Processes caller speech: appends to history and triggers agent reply.
   */
  private async handleCallerSpeech(userText: string): Promise<void> {
    if (this.isClosed || !userText.trim()) return;

    this.logger.log(`Caller said: "${userText}"`);

    // If an earlier response was actively being generated or spoken, abort it to answer the new speech
    if (this.isProcessing || this.isSpeaking) {
      this.abortActiveTurn();
    }

    this.memory.addUserMessage(userText);
    this.onTranscript?.('user', userText);

    await this.generateAgentReply();
  }

  /**
   * Runs the LLM -> TTS pipeline for an agent turn.
   */
  async generateAgentReply(): Promise<void> {
    if (this.isClosed) return;
    const turnId = ++this.currentTurnId;
    this.isProcessing = true;
    this.isSpeaking = false;

    try {
      // 1. Stream response from LLM
      const messages = this.memory.getMessages();
      const llmStream = this.llmProvider.streamChat(messages, {
        model: this.campaignConfig.llmModel,
      });

      let fullAssistantText = '';

      // Create an async generator to feed into streaming TTS
      const self = this;
      async function* textStream() {
        for await (const chunk of llmStream) {
          if (self.isClosed || turnId !== self.currentTurnId) break;
          const text = chunk.text;
          if (text) {
            fullAssistantText += text;
            yield text;
          }
        }
      }

      // 2. Start streaming TTS synthesis
      const voiceId = this.campaignConfig.voiceId || 'aura-asteria-en';
      const ttsStream = await this.ttsProvider.streamSynthesize(
        textStream(),
        voiceId,
        this.campaignConfig.voiceSettings,
      );

      if (turnId !== this.currentTurnId || this.isClosed) {
        ttsStream.cancel();
        return;
      }

      this.activeTTSStream = ttsStream;

      // 3. Pipe synthesised audio chunks to the call
      ttsStream.on('audio', (pcmChunk: Buffer) => {
        if (self.isClosed || turnId !== self.currentTurnId) return;

        if (!self.isSpeaking) {
          self.isSpeaking = true;
          self.speechStartedAt = Date.now();
        }

        // Transcode TTS format (8kHz mulaw) -> telephony format (8kHz mulaw)
        const mulawChunk = AudioTranscoder.transcode(
          pcmChunk,
          self.ttsProvider.outputFormat,
          self.telephonyFormat,
        );

        self.onAudioOutput?.(mulawChunk);
      });

      ttsStream.on('done', () => {
        if (turnId !== self.currentTurnId) return;

        self.isSpeaking = false;
        self.isProcessing = false;
        self.activeTTSStream = null;

        if (fullAssistantText.trim()) {
          self.memory.addAssistantMessage(fullAssistantText);
          self.onTranscript?.('assistant', fullAssistantText);

          // 4. Transfer detection check: [TRANSFER]
          if (
            fullAssistantText.includes('[TRANSFER]') &&
            self.campaignConfig.transferNumber
          ) {
            self.logger.log(
              `Transfer token detected. Transferring to ${self.campaignConfig.transferNumber}`,
            );
            self.callControl
              .transfer(self.callId, self.campaignConfig.transferNumber)
              .catch((err) =>
                self.logger.error(`Transfer error: ${err.message}`),
              );
            self.onTransfer?.(self.campaignConfig.transferNumber);
          }
        }
      });

      ttsStream.on('error', (err: Error) => {
        if (turnId !== self.currentTurnId) return;

        self.logger.error(`TTS synthesis error: ${err.message}`);
        self.isSpeaking = false;
        self.isProcessing = false;
        self.activeTTSStream = null;
        self.onError?.(err);
      });
    } catch (err: any) {
      if (turnId === this.currentTurnId) {
        this.logger.error(`Error generating agent reply: ${err.message}`, err.stack);
        this.isProcessing = false;
        this.isSpeaking = false;
        this.onError?.(err);
      }
    }
  }

  stop(): string {
    this.isClosed = true;
    this.abortActiveTurn();

    if (this.sttStream) {
      this.sttStream.close();
      this.sttStream = null;
    }

    const transcript = this.memory.getTranscript();
    this.logger.log('Pipeline session stopped');
    return transcript;
  }
}

