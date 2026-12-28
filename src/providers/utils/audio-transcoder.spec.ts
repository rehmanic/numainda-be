import { AudioTranscoder } from './audio-transcoder';

describe('AudioTranscoder', () => {
  it('should round-trip encode and decode mulaw <-> linear16 PCM', () => {
    // Generate a simple 16-bit sine wave chunk
    const samples = 160;
    const pcmIn = Buffer.alloc(samples * 2);
    for (let i = 0; i < samples; i++) {
      const val = Math.round(10000 * Math.sin((2 * Math.PI * i) / 20));
      pcmIn.writeInt16LE(val, i * 2);
    }

    const mulaw = AudioTranscoder.linear16ToMulaw(pcmIn);
    expect(mulaw.length).toBe(samples);

    const pcmOut = AudioTranscoder.mulawToLinear16(mulaw);
    expect(pcmOut.length).toBe(samples * 2);

    // Mu-law is lossy compression, check correlation/closeness
    for (let i = 0; i < samples; i++) {
      const original = pcmIn.readInt16LE(i * 2);
      const decoded = pcmOut.readInt16LE(i * 2);
      expect(Math.abs(original - decoded)).toBeLessThan(500);
    }
  });

  it('should resample 24kHz linear16 to 8kHz linear16 (3:1 decimation)', () => {
    const inputSamples = 240; // 10ms at 24kHz
    const pcm24k = Buffer.alloc(inputSamples * 2);
    for (let i = 0; i < inputSamples; i++) {
      pcm24k.writeInt16LE(5000, i * 2);
    }

    const pcm8k = AudioTranscoder.resampleLinear16(pcm24k, 24000, 8000);
    // 240 samples / 3 = 80 samples => 160 bytes
    expect(pcm8k.length).toBe(80 * 2);
  });

  it('should transcode Deepgram 24kHz linear16 directly to Telnyx 8kHz mulaw', () => {
    const inputSamples = 240;
    const pcm24k = Buffer.alloc(inputSamples * 2);

    const telnyxMulaw = AudioTranscoder.transcode(
      pcm24k,
      { encoding: 'linear16', sampleRate: 24000, channels: 1 },
      { encoding: 'mulaw', sampleRate: 8000, channels: 1 },
    );

    expect(telnyxMulaw.length).toBe(80);
  });
});

