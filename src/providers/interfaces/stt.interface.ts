import { AudioFormat } from './audio-format.interface.js';

// ──────────────────────────────────────────────
// STT Provider Interface
// ──────────────────────────────────────────────

/**
 * A single transcription result emitted by the STT stream.
 */
export interface TranscriptResult {
  /** The transcribed text for this segment. */
  text: string;
  /** Whether this is a finalised transcript (true) or an interim/partial result (false). */
  isFinal: boolean;
  /** Confidence score 0.0–1.0, where available. */
  confidence: number;
}

/**
 * Configuration options when creating an STT stream.
 */
export interface STTConfig {
  /** BCP-47 language code, e.g. 'en-US', 'en', 'es'. */
  language?: string;
  /** Provider-specific model name, e.g. 'nova-3'. */
  model?: string;
  /** Whether to receive partial/interim transcripts alongside final ones. */
  interimResults?: boolean;
}

/**
 * Event map for type-safe event listeners on an STT stream.
 */
export interface STTStreamEvents {
  /**
   * Fired when a transcription result (interim or final) is available.
   */
  transcript: (result: TranscriptResult) => void;

  /**
   * Fired when Voice Activity Detection (VAD) detects speech onset
   * in the incoming audio. Useful for barge-in detection.
   */
  speech_start: () => void;

  /**
   * Fired when VAD detects the end of a speech utterance.
   */
  speech_end: () => void;

  /**
   * Fired when the STT stream encounters an error.
   */
  error: (err: Error) => void;

  /**
   * Fired when the STT stream connection is closed.
   */
  close: () => void;
}

/**
 * A live STT streaming session. Feed it audio chunks and listen for
 * transcription events.
 */
export interface ISTTStream {
  /** Send a raw audio chunk to be transcribed. */
  write(audioChunk: Buffer): void;

  /** Register a typed event listener. */
  on<K extends keyof STTStreamEvents>(event: K, cb: STTStreamEvents[K]): void;

  /** Close the stream gracefully, flushing any pending audio. */
  close(): void;
}

/**
 * Provider interface for Speech-to-Text services.
 *
 * Implementations: Deepgram, Google Cloud STT, Whisper, AssemblyAI, etc.
 */
export interface ISTTProvider {
  /** Human-readable provider name, e.g. 'deepgram'. */
  readonly name: string;

  /** The audio format this provider expects to receive. */
  readonly inputFormat: AudioFormat;

  /**
   * Opens a new streaming STT session.
   * The returned stream accepts audio chunks and emits transcription events.
   */
  createStream(config: STTConfig): Promise<ISTTStream>;
}

export const STT_PROVIDER = 'STT_PROVIDER';

