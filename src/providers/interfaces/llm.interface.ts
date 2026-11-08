export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMConfig {
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface LLMStreamChunk {
  text: string;
  isDone: boolean;
}

export interface ILLMProvider {
  readonly name: string;

  chat(messages: ChatMessage[], config?: LLMConfig): Promise<string>;
  streamChat(
    messages: ChatMessage[],
    config?: LLMConfig,
  ): AsyncIterable<LLMStreamChunk>;
}

export const LLM_PROVIDER = 'LLM_PROVIDER';

