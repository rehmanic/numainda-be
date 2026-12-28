import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import type {
  ILLMProvider,
  ChatMessage,
  LLMConfig,
  LLMStreamChunk,
} from '../../interfaces/index.js';

@Injectable()
export class GeminiLLMService implements ILLMProvider {
  readonly name = 'gemini';
  private readonly defaultModel = 'gemini-3.5-flash';
  private readonly logger = new Logger(GeminiLLMService.name);
  private readonly client: GoogleGenAI;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.getOrThrow<string>('GEMINI_API_KEY');
    this.client = new GoogleGenAI({ apiKey });
    this.logger.log('Gemini LLM provider initialised');
  }

  private resolveModel(model?: string): string {
    if (!model || model === 'gemini-2.5-flash' || model === 'gemini-3.8-flash') {
      return this.defaultModel;
    }
    return model;
  }

  private formatMessages(messages: ChatMessage[]) {
    const systemMessage = messages.find((m) => m.role === 'system');
    const systemInstruction = systemMessage ? systemMessage.content : undefined;

    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    return { systemInstruction, contents };
  }

  async chat(messages: ChatMessage[], config?: LLMConfig): Promise<string> {
    const { systemInstruction, contents } = this.formatMessages(messages);
    const model = this.resolveModel(config?.model);

    const response = await this.client.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: config?.temperature,
        maxOutputTokens: config?.maxTokens,
      },
    });

    return response.text ?? '';
  }

  async *streamChat(
    messages: ChatMessage[],
    config?: LLMConfig,
  ): AsyncIterable<LLMStreamChunk> {
    const { systemInstruction, contents } = this.formatMessages(messages);
    const model = this.resolveModel(config?.model);

    this.logger.log(`Requesting LLM stream from model: ${model}`);
    const responseStream = await this.client.models.generateContentStream({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: config?.temperature,
        maxOutputTokens: config?.maxTokens,
      },
    });

    for await (const chunk of responseStream) {
      const text = chunk.text ?? '';
      if (text) {
        this.logger.debug(`LLM chunk: "${text}"`);
        yield { text, isDone: false };
      }
    }

    yield { text: '', isDone: true };
  }
}

