import { PipelineSession } from './pipeline-session';

describe('PipelineSession barge-in & turn taking', () => {
  let mockCallControl: any;
  let mockSTT: any;
  let mockTTS: any;
  let mockLLM: any;
  let sttCallbacks: Record<string, Function>;
  let ttsCallbacks: Record<string, Function>;
  let mockTTSStream: any;

  beforeEach(() => {
    sttCallbacks = {};
    ttsCallbacks = {};

    mockCallControl = {
      stopPlayback: jest.fn().mockResolvedValue(undefined),
      transfer: jest.fn().mockResolvedValue(undefined),
    };

    mockSTT = {
      name: 'deepgram',
      inputFormat: { encoding: 'mulaw', sampleRate: 8000, channels: 1 },
      createStream: jest.fn().mockImplementation(() => {
        return {
          on: (event: string, cb: Function) => {
            sttCallbacks[event] = cb;
          },
          write: jest.fn(),
          close: jest.fn(),
        };
      }),
    };

    mockTTSStream = {
      on: (event: string, cb: Function) => {
        ttsCallbacks[event] = cb;
      },
      cancel: jest.fn(),
    };

    mockTTS = {
      name: 'deepgram',
      outputFormat: { encoding: 'mulaw', sampleRate: 8000, channels: 1 },
      synthesize: jest.fn().mockResolvedValue(mockTTSStream),
      streamSynthesize: jest.fn().mockResolvedValue(mockTTSStream),
    };

    mockLLM = {
      name: 'gemini',
      streamChat: jest.fn().mockImplementation(async function* () {
        yield { text: 'Hello, I am testing.', isDone: false };
        yield { text: '', isDone: true };
      }),
    };
  });

  it('should ignore speech_start when agent is not actively speaking audio', async () => {
    const onClearAudio = jest.fn();
    const session = new PipelineSession({
      callId: 'call_test_1',
      campaign: {
        systemPrompt: 'You are an agent',
        llmModel: 'gemini-3.5-flash',
      },
      callControl: mockCallControl,
      sttProvider: mockSTT,
      ttsProvider: mockTTS,
      llmProvider: mockLLM,
      onClearAudio,
    });

    await session.start();

    // Trigger speech_start while agent is silent
    sttCallbacks['speech_start']?.();

    expect(mockTTSStream.cancel).not.toHaveBeenCalled();
    expect(onClearAudio).not.toHaveBeenCalled();

    session.stop();
  });

  it('should trigger barge-in and abort turn when agent is speaking and > 500ms elapsed', async () => {
    const onClearAudio = jest.fn();
    const session = new PipelineSession({
      callId: 'call_test_2',
      campaign: {
        systemPrompt: 'You are an agent',
        llmModel: 'gemini-3.5-flash',
      },
      callControl: mockCallControl,
      sttProvider: mockSTT,
      ttsProvider: mockTTS,
      llmProvider: mockLLM,
      onClearAudio,
    });

    await session.start();

    // Caller says something
    await sttCallbacks['transcript']?.({ isFinal: true, text: 'Hello' });

    // Emulate TTS emitting audio to the caller
    ttsCallbacks['audio']?.(Buffer.from([0, 1, 2, 3]));

    // Fast-forward past 500ms grace window
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 600);

    // Caller interrupts
    sttCallbacks['speech_start']?.();

    expect(mockTTSStream.cancel).toHaveBeenCalled();
    expect(onClearAudio).toHaveBeenCalled();

    session.stop();
  });
});

