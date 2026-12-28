import { VoicePipelineService } from './voice-pipeline.service';

describe('VoicePipelineService', () => {
  let service: VoicePipelineService;
  let mockCallControl: any;
  let mockSTT: any;
  let mockTTS: any;
  let mockLLM: any;

  beforeEach(() => {
    mockCallControl = {
      stopPlayback: jest.fn().mockResolvedValue(undefined),
      transfer: jest.fn().mockResolvedValue(undefined),
    };

    mockSTT = {
      name: 'deepgram',
      inputFormat: { encoding: 'linear16', sampleRate: 16000, channels: 1 },
      createStream: jest.fn().mockResolvedValue({
        on: jest.fn(),
        write: jest.fn(),
        close: jest.fn(),
      }),
    };

    mockTTS = {
      name: 'deepgram',
      outputFormat: { encoding: 'linear16', sampleRate: 24000, channels: 1 },
      streamSynthesize: jest.fn().mockResolvedValue({
        on: jest.fn(),
        cancel: jest.fn(),
      }),
    };

    mockLLM = {
      name: 'gemini',
      streamChat: jest.fn(),
    };

    service = new VoicePipelineService(
      mockCallControl,
      mockSTT,
      mockTTS,
      mockLLM,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
    expect(service.getActiveSessionsCount()).toBe(0);
  });

  it('should create and track an active pipeline session', async () => {
    const session = await service.createSession({
      callId: 'call_123',
      campaign: {
        systemPrompt: 'You are an agent',
      },
      lead: {
        name: 'Jane Doe',
      },
    });

    expect(session).toBeDefined();
    expect(service.getActiveSessionsCount()).toBe(1);
    expect(service.getSession('call_123')).toBe(session);

    const transcript = service.endSession('call_123');
    expect(typeof transcript).toBe('string');
    expect(service.getActiveSessionsCount()).toBe(0);
  });
});

