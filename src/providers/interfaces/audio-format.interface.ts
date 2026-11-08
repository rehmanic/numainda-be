/**
 * Shared audio format descriptor used across all provider interfaces.
 * Each provider declares its native input/output format; the voice pipeline
 * transcodes automatically when formats differ between providers.
 */
export interface AudioFormat {
  encoding: 'linear16' | 'mulaw' | 'opus' | 'mp3' | 'alaw';
  sampleRate: number; // e.g. 8000, 16000, 24000, 48000
  channels: number; // 1 = mono, 2 = stereo
}

