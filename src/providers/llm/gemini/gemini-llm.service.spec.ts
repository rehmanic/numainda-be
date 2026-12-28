import { ConfigService } from '@nestjs/config';
import { GeminiLLMService } from './gemini-llm.service';

describe('GeminiLLMService', () => {
  let service: GeminiLLMService;
  let mockConfigService: Partial<ConfigService>;

  beforeEach(() => {
    mockConfigService = {
      getOrThrow: jest.fn().mockReturnValue('test-gemini-api-key'),
    };
    service = new GeminiLLMService(mockConfigService as ConfigService);
  });

  it('should be defined with name "gemini"', () => {
    expect(service).toBeDefined();
    expect(service.name).toBe('gemini');
  });

  it('should format system prompt and conversation messages correctly', () => {
    const formatted = (service as any).formatMessages([
      { role: 'system', content: 'You are an outbound sales agent.' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there, how can I help?' },
    ]);

    expect(formatted.systemInstruction).toBe('You are an outbound sales agent.');
    expect(formatted.contents).toEqual([
      { role: 'user', parts: [{ text: 'Hello' }] },
      { role: 'model', parts: [{ text: 'Hi there, how can I help?' }] },
    ]);
  });

  it('should automatically upgrade deprecated gemini-2.5-flash and gemini-3.8-flash to gemini-3.5-flash', () => {
    expect((service as any).resolveModel('gemini-2.5-flash')).toBe('gemini-3.5-flash');
    expect((service as any).resolveModel('gemini-3.8-flash')).toBe('gemini-3.5-flash');
    expect((service as any).resolveModel()).toBe('gemini-3.5-flash');
    expect((service as any).resolveModel('custom-model')).toBe('custom-model');
  });
});

