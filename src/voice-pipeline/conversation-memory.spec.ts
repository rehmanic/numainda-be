import { ConversationMemory } from './conversation-memory';

describe('ConversationMemory', () => {
  it('should interpolate variable placeholders into system prompt', () => {
    const memory = new ConversationMemory({
      systemPrompt: 'Hello {{name}} from {{company}}!',
      variables: { name: 'Sarah', company: 'Acme Corp' },
    });

    const messages = memory.getMessages();
    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toContain('Hello Sarah from Acme Corp!');
  });

  it('should add transfer instruction when transferNumber is supplied', () => {
    const memory = new ConversationMemory({
      systemPrompt: 'You are an agent.',
      transferNumber: '+18005550199',
    });

    const messages = memory.getMessages();
    expect(messages[0].content).toContain('[TRANSFER]');
  });

  it('should format a readable transcript string', () => {
    const memory = new ConversationMemory({
      systemPrompt: 'Instructions',
    });

    memory.addUserMessage('Is this Acme?');
    memory.addAssistantMessage('Yes, how can I assist?');

    const transcript = memory.getTranscript();
    expect(transcript).toContain('[Lead]: Is this Acme?');
    expect(transcript).toContain('[Agent]: Yes, how can I assist?');
  });

  it('should trim older conversation turns while preserving system message', () => {
    const memory = new ConversationMemory({
      systemPrompt: 'System Instruction',
      maxTurns: 4,
    });

    for (let i = 1; i <= 6; i++) {
      memory.addUserMessage(`User turn ${i}`);
    }

    const messages = memory.getMessages();
    // System message + 4 turns = 5 total
    expect(messages.length).toBe(5);
    expect(messages[0].role).toBe('system');
    expect(messages[messages.length - 1].content).toBe('User turn 6');
  });
});

