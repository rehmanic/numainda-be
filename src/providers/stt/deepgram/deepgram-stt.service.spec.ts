import { ConfigService } from '@nestjs/config';
import { DeepgramSTTService } from './deepgram-stt.service';

describe('DeepgramSTTService', () => {
  let service: DeepgramSTTService;
  let mockConfigService: Partial<ConfigService>;

  beforeEach(() => {
    mockConfigService = {
      getOrThrow: jest.fn().mockReturnValue('test-api-key'),
    };
    service = new DeepgramSTTService(mockConfigService as ConfigService);
  });

  it('should be defined with name "deepgram"', () => {
    expect(service).toBeDefined();
    expect(service.name).toBe('deepgram');
  });

  it('should declare correct input audio format', () => {
    expect(service.inputFormat).toEqual({
      encoding: 'linear16',
      sampleRate: 16000,
      channels: 1,
    });
  });
});

