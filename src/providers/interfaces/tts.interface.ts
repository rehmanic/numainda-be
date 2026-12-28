import { AudioFormat } from './audio-format.interface.js';

// ──────────────────────────────────────────────
// TTS Provider Interface
// ──────────────────────────────────────────────

/**
 * A voice available from the TTS provider.
 */
export interface Voice {
  /** Provider-specific voice identifier. */
  id: string;
  /** Human-readable display name. */
  name: string;
  /** BCP-47 language code, e.g. 'en-US'. */
  language: string;
  /** Voice gender, if known. */
  gender?: 'male' | 'female' | 'neutral';
  /** URL to a sample audio clip, if available. */
  previewUrl?: string;
}

/**
 * Optional tuning parameters for voice synthesis.
 * Not all providers support all settings.
 */
export interface VoiceSettings {
  /** Speech speed multiplier (0.5 – 2.0). */
  speed?: number;
  /** Voice stability (0.0 – 1.0). Provider-specific. */
  stability?: number;
  /** Pitch shift in semitones (-20 to +20). */
  pitch?: number;
}

/**
 * Event map for type-safe listeners on a TTS audio stream.
 */
export interface TTSStreamEvents {
  /** Fired when an audio chunk is ready to play/send. */
  audio: (chunk: Buffer) => void;
  /** Fired when synthesis is complete and all audio has been emitted. */
  done: () => void;
  /** Fired on synthesis error. */
  error: (err: Error) => void;
}

/**
 * A live TTS streaming session. Emits audio chunks as they are synthesised.
 */
export interface ITTSStream {
  /** Register a typed event listener. */
  on<K extends keyof TTSStreamEvents>(event: K, cb: TTSStreamEvents[K]): void;

  /** Cancel the current synthesis, stopping audio emission. */
  cancel(): void;
}

/**
 * Provider interface for Text-to-Speech services.
 *
 * Implementations: Deepgram (Aura), ElevenLabs, Google Cloud TTS, PlayHT, etc.
 */
export interface ITTSProvider {
  /** Human-readable provider name, e.g. 'deepgram'. */
  readonly name: string;

  /** The audio format this provider outputs. */
  readonly outputFormat: AudioFormat;

  /**
   * Synthesise a complete text string into streaming audio.
   */
  synthesize(
    text: string,
    voiceId: string,
    settings?: VoiceSettings,
  ): Promise<ITTSStream>;

  /**
   * Stream-in text chunks (e.g. from a streaming LLM) and stream-out audio
   * as chunks are synthesised. Enables ultra-low-latency LLM → TTS pipelines.
   */
  streamSynthesize(
    textStream: AsyncIterable<string>,
    voiceId: string,
    settings?: VoiceSettings,
  ): Promise<ITTSStream>;

  /**
   * List all voices available from this provider.
   */
  listVoices(): Promise<Voice[]>;

  /**
   * Generate a short preview audio buffer for a given voice.
   */
  previewVoice(voiceId: string, sampleText?: string): Promise<Buffer>;
}

export const TTS_PROVIDER = 'TTS_PROVIDER';

