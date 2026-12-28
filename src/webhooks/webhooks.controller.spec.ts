import { WebhooksController } from './webhooks.controller';

describe('WebhooksController', () => {
  let controller: WebhooksController;
  let mockCallControl: any;
  let mockDialerService: any;

  beforeEach(() => {
    mockCallControl = {
      parseWebhookEvent: jest.fn().mockReturnValue({
        type: 'call.answered',
        callId: 'v2:test-123',
        timestamp: new Date(),
        data: {},
      }),
    };

    mockDialerService = {
      handleCallEvent: jest.fn().mockResolvedValue(undefined),
    };

    controller = new WebhooksController(mockCallControl, mockDialerService);
  });

  it('should receive and parse call events', async () => {
    const res = await controller.handleCallEvent(
      { data: {} },
      {},
      'cmp-1',
      'lead-1',
    );

    expect(res).toEqual({ received: true });
    expect(mockCallControl.parseWebhookEvent).toHaveBeenCalled();
    expect(mockDialerService.handleCallEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'call.answered', callId: 'v2:test-123' }),
      'cmp-1',
      'lead-1',
    );
  });
});

