import type { ChatMessage } from '../providers/interfaces/index.js';

export interface ConversationMemoryOptions {
  systemPrompt: string;
  variables?: Record<string, any>;
  transferNumber?: string;
  maxTurns?: number;
}

export class ConversationMemory {
  private readonly messages: ChatMessage[] = [];
  private readonly maxTurns: number;

  constructor(options: ConversationMemoryOptions) {
    this.maxTurns = options.maxTurns ?? 50;

    // 1. Resolve template variables in system prompt
    let resolvedPrompt = options.systemPrompt;
    if (options.variables) {
      for (const [key, value] of Object.entries(options.variables)) {
        const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'gi');
        resolvedPrompt = resolvedPrompt.replace(regex, String(value ?? ''));
      }
    }

    // 2. Add transfer instructions if transfer is configured
    if (options.transferNumber) {
      resolvedPrompt += `\n\nIf the user explicitly requests to speak with a human or a live representative, provide a polite confirmation and include the exact token [TRANSFER] at the end of your response.`;
    }

    this.messages.push({
      role: 'system',
      content: resolvedPrompt,
    });
  }

  addUserMessage(content: string): void {
    if (!content.trim()) return;
    this.messages.push({ role: 'user', content: content.trim() });
    this.trimWindow();
  }

  addAssistantMessage(content: string): void {
    if (!content.trim()) return;
    this.messages.push({ role: 'assistant', content: content.trim() });
    this.trimWindow();
  }

  getMessages(): ChatMessage[] {
    return [...this.messages];
  }

  private trimWindow(): void {
    // Keep system message at index 0, trim excess older turns from the middle
    if (this.messages.length > this.maxTurns + 1) {
      const systemMsg = this.messages[0];
      const recent = this.messages.slice(-this.maxTurns);
      this.messages.length = 0;
      this.messages.push(systemMsg, ...recent);
    }
  }

  getTranscript(): string {
    return this.messages
      .filter((m) => m.role !== 'system')
      .map((m) => {
        const speaker = m.role === 'user' ? 'Lead' : 'Agent';
        return `[${speaker}]: ${m.content}`;
      })
      .join('\n');
  }
}

