import { InboundService } from './inbound.service.js';

describe('InboundService', () => {
  let service: InboundService;
  let mockConfigRepo: any;
  let mockCallLogRepo: any;
  let mockCallControl: any;
  let mockVoicePipeline: any;
  let mockConfigService: any;

  beforeEach(() => {
    mockConfigRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((c) => Promise.resolve({ id: 'cfg_1', ...c })),
    };

    mockCallLogRepo = {
      findOne: jest.fn(),
      save: jest.fn().mockImplementation((l) => Promise.resolve(l)),
    };

    mockCallControl = {
      transfer: jest.fn().mockResolvedValue(undefined),
      getCallStatus: jest.fn().mockResolvedValue({ isAlive: true }),
    };

    mockVoicePipeline = {
      getSession: jest.fn().mockReturnValue({
        speakText: jest.fn().mockResolvedValue(undefined),
      }),
      endSession: jest.fn().mockReturnValue('[Caller]: Hi\n[Agent]: Hello'),
    };

    mockConfigService = {
      get: jest.fn().mockImplementation((key: string) => {
        if (key === 'TELNYX_SIP_USERNAME') return 'sip_user_123';
        return undefined;
      }),
    };

    service = new InboundService(
      mockConfigRepo,
      mockCallLogRepo,
      mockCallControl,
      mockVoicePipeline,
      mockConfigService,
    );
  });

  it('should create default InboundConfig if none exists', async () => {
    const config = await service.getOrCreateConfig('user_test');
    expect(config).toBeDefined();
    expect(config.greeting).toContain('Hello! Thank you for calling Numainda');
    expect(mockConfigRepo.save).toHaveBeenCalled();
  });

  it('should detect active inbound call', async () => {
    mockCallLogRepo.findOne.mockResolvedValue({
      callSid: 'v2:inbound-123',
      direction: 'inbound',
      status: 'answered',
      startedAt: new Date(),
      metadata: { from: '+15551234567' },
    });

    const active = await service.getActiveInboundCall();
    expect(active.active).toBe(true);
    expect(active.callId).toBe('v2:inbound-123');
    expect(active.from).toBe('+15551234567');
  });

  it('should clear a stale inbound call that Telnyx reports as ended', async () => {
    const startedAt = new Date(Date.now() - 60000);
    mockCallLogRepo.findOne.mockResolvedValue({
      callSid: 'v2:inbound-ended',
      direction: 'inbound',
      status: 'answered',
      startedAt,
      durationSeconds: 0,
      metadata: { from: '+15551234567' },
    });
    mockVoicePipeline.getSession.mockReturnValue(undefined);
    mockCallControl.getCallStatus.mockResolvedValue({
      isAlive: false,
      durationSeconds: 51,
      endedAt: new Date(),
    });

    const active = await service.getActiveInboundCall();

    expect(active.active).toBe(false);
    expect(mockCallLogRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'completed',
        durationSeconds: 51,
      }),
    );
  });

  it('should take over active inbound call and transfer to SIP WebRTC client', async () => {
    mockCallLogRepo.findOne.mockResolvedValue({
      callSid: 'v2:inbound-123',
      direction: 'inbound',
      status: 'answered',
    });

    mockConfigRepo.findOne.mockResolvedValue({
      isAgentAvailable: true,
      fallbackPhoneNumber: '+923255886433',
    });

    const res = await service.takeoverCall('user_test', 'v2:inbound-123');
    expect(res.success).toBe(true);
    expect(mockCallControl.transfer).toHaveBeenCalledWith(
      'v2:inbound-123',
      'sip:sip_user_123@sip.telnyx.com',
    );
  });
});

