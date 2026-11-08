import { AudioFormat } from '../interfaces/audio-format.interface.js';

/**
 * Precomputed lookup table for fast 8-bit mu-law to 16-bit linear PCM decoding.
 * Based on ITU-T Recommendation G.711.
 */
const MULAW_TO_LINEAR16_TABLE = new Int16Array(256);
for (let i = 0; i < 256; i++) {
  const mu = ~i & 0xff;
  const sign = mu & 0x80;
  const exponent = (mu >> 4) & 0x07;
  const mantissa = mu & 0x0f;
  let sample = ((mantissa << 3) + 0x84) << exponent;
  sample -= 0x84;
  MULAW_TO_LINEAR16_TABLE[i] = sign !== 0 ? -sample : sample;
}

/**
 * Encodes a single 16-bit linear PCM sample into an 8-bit mu-law byte.
 */
function linear16ToMulawSample(sample: number): number {
  const BIAS = 0x84;
  const CLIP = 32635;

  let sign = 0;
  if (sample < 0) {
    sample = -sample;
    sign = 0x80;
  }

  if (sample > CLIP) sample = CLIP;
  sample += BIAS;

  let exponent = 7;
  for (let expMask = 0x4000; (sample & expMask) === 0 && exponent > 0; expMask >>= 1) {
    exponent--;
  }

  const mantissa = (sample >> (exponent + 3)) & 0x0f;
  const byte = ~(sign | (exponent << 4) | mantissa) & 0xff;
  return byte;
}

/**
 * Resamples a mono 16-bit linear PCM buffer from one sample rate to another
 * using linear interpolation.
 */
function resampleLinear16(
  samples: Int16Array,
  fromRate: number,
  toRate: number,
): Int16Array {
  if (fromRate === toRate || samples.length === 0) return samples;

  const ratio = fromRate / toRate;
  const newLength = Math.round(samples.length / ratio);
  const output = new Int16Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const srcIndex = i * ratio;
    const indexLow = Math.floor(srcIndex);
    const indexHigh = Math.min(indexLow + 1, samples.length - 1);
    const fraction = srcIndex - indexLow;

    const sampleLow = samples[indexLow];
    const sampleHigh = samples[indexHigh];

    output[i] = Math.round(sampleLow + fraction * (sampleHigh - sampleLow));
  }

  return output;
}

/**
 * AudioTranscoder converts audio between different encodings and sample rates
 * (e.g. Telnyx 8kHz PCMU/mulaw <-> Deepgram 16kHz/24kHz linear16 PCM).
 */
export class AudioTranscoder {
  /**
   * Convert raw 8-bit mu-law buffer to 16-bit linear PCM buffer.
   */
  static mulawToLinear16(mulawBuffer: Buffer): Buffer {
    const numSamples = mulawBuffer.length;
    const out = Buffer.allocUnsafe(numSamples * 2);

    for (let i = 0; i < numSamples; i++) {
      const pcmSample = MULAW_TO_LINEAR16_TABLE[mulawBuffer[i]];
      out.writeInt16LE(pcmSample, i * 2);
    }

    return out;
  }

  /**
   * Convert 16-bit linear PCM buffer to 8-bit mu-law buffer.
   */
  static linear16ToMulaw(pcmBuffer: Buffer): Buffer {
    const numSamples = Math.floor(pcmBuffer.length / 2);
    const out = Buffer.allocUnsafe(numSamples);

    for (let i = 0; i < numSamples; i++) {
      const pcmSample = pcmBuffer.readInt16LE(i * 2);
      out[i] = linear16ToMulawSample(pcmSample);
    }

    return out;
  }

  /**
   * Resamples a 16-bit linear PCM buffer between sample rates.
   */
  static resampleLinear16(
    pcmBuffer: Buffer,
    fromRate: number,
    toRate: number,
  ): Buffer {
    if (fromRate === toRate) return pcmBuffer;

    const numSamples = Math.floor(pcmBuffer.length / 2);
    const int16Samples = new Int16Array(numSamples);
    for (let i = 0; i < numSamples; i++) {
      int16Samples[i] = pcmBuffer.readInt16LE(i * 2);
    }

    const resampled = resampleLinear16(int16Samples, fromRate, toRate);
    const out = Buffer.allocUnsafe(resampled.length * 2);
    for (let i = 0; i < resampled.length; i++) {
      out.writeInt16LE(resampled[i], i * 2);
    }

    return out;
  }

  /**
   * Transcodes an audio buffer from one format descriptor to another.
   */
  static transcode(
    input: Buffer,
    from: AudioFormat,
    to: AudioFormat,
  ): Buffer {
    if (
      from.encoding === to.encoding &&
      from.sampleRate === to.sampleRate &&
      from.channels === to.channels
    ) {
      return input;
    }

    let pcm = input;

    // 1. Convert input to linear16 PCM if not already
    if (from.encoding === 'mulaw') {
      pcm = this.mulawToLinear16(input);
    } else if (from.encoding !== 'linear16') {
      throw new Error(`Unsupported source encoding for transcoding: ${from.encoding}`);
    }

    // 2. Resample if sample rates differ
    if (from.sampleRate !== to.sampleRate) {
      pcm = this.resampleLinear16(pcm, from.sampleRate, to.sampleRate);
    }

    // 3. Convert to destination encoding
    if (to.encoding === 'mulaw') {
      return this.linear16ToMulaw(pcm);
    } else if (to.encoding === 'linear16') {
      return pcm;
    } else {
      throw new Error(`Unsupported destination encoding for transcoding: ${to.encoding}`);
    }
  }
}

