import { ConfigService } from '@nestjs/config';
import { DeepgramTTSService } from './deepgram-tts.service';

describe('DeepgramTTSService', () => {
  let service: DeepgramTTSService;
  let mockConfigService: Partial<ConfigService>;

  beforeEach(() => {
    mockConfigService = {
      getOrThrow: jest.fn().mockReturnValue('test-api-key'),
    };
    service = new DeepgramTTSService(mockConfigService as ConfigService);
  });

  it('should be defined with name "deepgram"', () => {
    expect(service).toBeDefined();
    expect(service.name).toBe('deepgram');
  });

  it('should declare correct output audio format', () => {
    expect(service.outputFormat).toEqual({
      encoding: 'linear16',
      sampleRate: 24000,
      channels: 1,
    });
  });

  it('should list available Aura voices', async () => {
    const voices = await service.listVoices();
    expect(voices.length).toBeGreaterThan(0);
    expect(voices.some((v) => v.id === 'aura-asteria-en')).toBe(true);
  });
});

