import { ConfigService } from '@nestjs/config';
import { TelnyxCallControlService } from './telnyx-call-control.service';

describe('TelnyxCallControlService', () => {
  let service: TelnyxCallControlService;
  let mockConfigService: Partial<ConfigService>;

  beforeEach(() => {
    mockConfigService = {
      getOrThrow: jest.fn().mockImplementation((key: string) => {
        if (key === 'TELNYX_API_KEY') return 'test-key';
        if (key === 'TELNYX_CONNECTION_ID') return 'conn-123';
        return '';
      }),
    };
    service = new TelnyxCallControlService(mockConfigService as ConfigService);
  });

  it('should be defined with name "telnyx"', () => {
    expect(service).toBeDefined();
    expect(service.name).toBe('telnyx');
  });

  it('should retrieve call status from Telnyx', async () => {
    (global as any).fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          is_alive: false,
          call_duration: 51,
          start_time: '2026-12-30T05:55:00Z',
          end_time: '2026-12-30T05:55:51Z',
        },
      }),
    });

    const status = await service.getCallStatus('v3:test-call-id');

    expect(status.isAlive).toBe(false);
    expect(status.durationSeconds).toBe(51);
    expect((global as any).fetch).toHaveBeenCalledWith(
      'https://api.telnyx.com/v2/calls/v3%3Atest-call-id',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('should parse call.answered webhook event correctly', () => {
    const event = service.parseWebhookEvent(
      {
        data: {
          event_type: 'call.answered',
          occurred_at: '2026-11-08T10:00:00Z',
          payload: {
            call_control_id: 'v2:test-call-id',
          },
        },
      },
      {},
    );

    expect(event.type).toBe('call.answered');
    expect(event.callId).toBe('v2:test-call-id');
  });

  it('should parse machine detection event correctly', () => {
    const event = service.parseWebhookEvent(
      {
        data: {
          event_type: 'call.machine.detection.ended',
          payload: {
            call_control_id: 'v2:test-call-id',
            result: 'machine',
          },
        },
      },
      {},
    );

    expect(event.type).toBe('call.machine.detected');
  });

  it('should parse premium machine detection human result correctly', () => {
    const event = service.parseWebhookEvent(
      {
        data: {
          event_type: 'call.machine.premium.detection.ended',
          payload: {
            call_control_id: 'v2:test-call-id',
            result: 'human',
          },
        },
      },
      {},
    );

    expect(event.type).toBe('call.human.detected');
  });

  it('should retry transient fetch errors and succeed when next attempt passes', async () => {
    let callCount = 0;
    (global as any).fetch = jest.fn().mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        throw new TypeError('fetch failed');
      }
      return {
        ok: true,
        json: async () => ({ data: { call_control_id: 'v2:recovered' } }),
      };
    });

    await expect(service.answer('v2:call_123')).resolves.not.toThrow();
    expect(callCount).toBe(2);
  });
});

