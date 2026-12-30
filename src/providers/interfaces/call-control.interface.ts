import { AudioFormat } from './audio-format.interface.js';

export interface DialOptions {
  to: string; // E.164 phone number
  from: string; // Caller ID
  webhookUrl: string; // URL for call event callbacks
  amdEnabled?: boolean;
  record?: boolean;
}

export type CallEventType =
  | 'call.initiated'
  | 'call.ringing'
  | 'call.answered'
  | 'call.hangup'
  | 'call.machine.detected'
  | 'call.human.detected'
  | 'call.recording.saved'
  | 'call.error';

export interface CallEvent {
  type: CallEventType;
  callId: string;
  timestamp: Date;
  data: Record<string, any>; // provider-specific payload
}

export interface CallStatus {
  isAlive: boolean;
  durationSeconds?: number;
  startedAt?: Date;
  endedAt?: Date;
}

export interface ICallControlProvider {
  readonly name: string;

  dial(options: DialOptions): Promise<{ callId: string }>;
  answer(callId: string): Promise<void>;
  hangup(callId: string): Promise<void>;
  transfer(callId: string, to: string): Promise<void>;
  getCallStatus(callId: string): Promise<CallStatus>;

  startMediaStream(callId: string, wsUrl: string): Promise<void>;
  stopMediaStream(callId: string): Promise<void>;

  playAudio(callId: string, audioBuffer: Buffer, format: AudioFormat): Promise<void>;
  stopPlayback(callId: string): Promise<void>;

  parseWebhookEvent(payload: unknown, headers: Record<string, string>): CallEvent;
}

export const CALL_CONTROL_PROVIDER = 'CALL_CONTROL_PROVIDER';

