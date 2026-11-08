import { DialerService } from './dialer.service';

describe('DialerService', () => {
  let service: DialerService;
  let mockCampaignRepo: any;
  let mockLeadRepo: any;
  let mockCallLogRepo: any;
  let mockInboundConfigRepo: any;
  let mockCallControl: any;
  let mockLLM: any;
  let mockTTS: any;
  let mockVoicePipeline: any;
  let mockMediaGateway: any;
  let mockConfigService: any;

  beforeEach(() => {
    mockCampaignRepo = {
      findOne: jest.fn(),
      save: jest.fn(),
    };

    const mockQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };

    mockLeadRepo = {
      findOne: jest.fn(),
      save: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
    };

    mockCallLogRepo = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((log) => Promise.resolve({ id: 'log_1', ...log })),
      findOne: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    };

    mockInboundConfigRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((cfg) => Promise.resolve(cfg)),
    };

    mockCallControl = {
      dial: jest.fn().mockResolvedValue({ callId: 'v2:test-call-123' }),
      hangup: jest.fn().mockResolvedValue(undefined),
      startMediaStream: jest.fn().mockResolvedValue(undefined),
    };

    mockLLM = {
      chat: jest.fn().mockResolvedValue('Hi, please call us back.'),
    };

    mockTTS = {
      synthesize: jest.fn().mockResolvedValue({
        on: jest.fn(),
      }),
    };

    mockVoicePipeline = {
      createSession: jest.fn().mockResolvedValue({}),
      endSession: jest.fn().mockReturnValue('[Lead]: Hello\n[Agent]: Hi'),
    };

    mockMediaGateway = {
      sendAudioChunk: jest.fn(),
    };

    mockConfigService = {
      get: jest.fn().mockImplementation((key: string, def?: any) => {
        if (key === 'PORT') return 3000;
        return def;
      }),
      getOrThrow: jest.fn().mockReturnValue('+18005550199'),
    };

    service = new DialerService(
      mockCampaignRepo,
      mockLeadRepo,
      mockCallLogRepo,
      mockInboundConfigRepo,
      mockCallControl,
      mockLLM,
      mockTTS,
      mockVoicePipeline,
      mockMediaGateway,
      mockConfigService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should initiate quick dial and persist CallLog', async () => {
    const result = await service.quickDial('user_123', {
      phoneNumber: '+12025550143',
      systemPrompt: 'You are an agent.',
    });

    expect(result).toBeDefined();
    expect(mockCallControl.dial).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '+12025550143',
        from: '+18005550199',
      }),
    );
    expect(mockCallLogRepo.save).toHaveBeenCalled();
  });

  it('should handle call.hangup and update CallLog with duration & transcript', async () => {
    const started = new Date(Date.now() - 15000);
    mockCallLogRepo.findOne.mockResolvedValue({
      id: 'log_1',
      callSid: 'v2:test-call-123',
      status: 'answered',
      startedAt: started,
      campaignId: 'cmp_1',
      leadId: 'lead_1',
    });

    mockLeadRepo.findOne.mockResolvedValue({
      id: 'lead_1',
      attemptCount: 1,
      status: 'calling',
    });

    mockCampaignRepo.findOne.mockResolvedValue({
      id: 'cmp_1',
      status: 'active',
      concurrency: 1,
      maxAttempts: 3,
      retryDelayMinutes: 30,
    });

    await service.handleCallEvent({
      type: 'call.hangup',
      callId: 'v2:test-call-123',
      timestamp: new Date(),
      data: {},
    });

    expect(mockVoicePipeline.endSession).toHaveBeenCalledWith('v2:test-call-123');
    expect(mockCallLogRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'completed',
        transcript: '[Lead]: Hello\n[Agent]: Hi',
      }),
    );
  });
});
