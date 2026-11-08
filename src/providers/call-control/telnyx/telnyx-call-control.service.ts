import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  ICallControlProvider,
  DialOptions,
  CallEvent,
  CallEventType,
  AudioFormat,
} from '../../interfaces/index.js';

@Injectable()
export class TelnyxCallControlService implements ICallControlProvider {
  readonly name = 'telnyx';
  private readonly logger = new Logger(TelnyxCallControlService.name);
  private readonly baseUrl = 'https://api.telnyx.com/v2';
  private readonly apiKey: string;
  private readonly connectionId: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.getOrThrow<string>('TELNYX_API_KEY');
    this.connectionId = this.configService.getOrThrow<string>(
      'TELNYX_CONNECTION_ID',
    );
    this.logger.log('Telnyx Call Control provider initialised');
  }

  private async request<T = any>(
    endpoint: string,
    method: 'GET' | 'POST' | 'DELETE' = 'POST',
    body?: Record<string, any>,
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const errorText = await response.text();
      this.logger.error(
        `Telnyx API error [${response.status}] ${endpoint}: ${errorText}`,
      );
      throw new Error(
        `Telnyx API error (${response.status}): ${errorText || response.statusText}`,
      );
    }

    return response.json();
  }

  async dial(options: DialOptions): Promise<{ callId: string }> {
    const payload: Record<string, any> = {
      to: options.to,
      from: options.from,
      connection_id: this.connectionId,
      webhook_url: options.webhookUrl,
      answering_machine_detection: options.amdEnabled ? 'premium' : 'disabled',
    };

    const res = await this.request('/calls', 'POST', payload);
    const callId = res.data?.call_control_id || res.data?.call_leg_id;
    return { callId };
  }

  async answer(callId: string): Promise<void> {
    await this.request(`/calls/${callId}/actions/answer`, 'POST');
  }

  async hangup(callId: string): Promise<void> {
    await this.request(`/calls/${callId}/actions/hangup`, 'POST');
  }

  async transfer(callId: string, to: string): Promise<void> {
    await this.request(`/calls/${callId}/actions/transfer`, 'POST', { to });
  }

  async startMediaStream(callId: string, wsUrl: string): Promise<void> {
    await this.request(`/calls/${callId}/actions/streaming_start`, 'POST', {
      stream_url: wsUrl,
      stream_track: 'both_tracks',
      stream_bidirectional_mode: 'rtp',
      stream_bidirectional_codec: 'PCMU',
      stream_bidirectional_sampling_rate: 8000,
      stream_bidirectional_target_legs: 'both',
      enable_reconnect: true,
    });
  }

  async stopMediaStream(callId: string): Promise<void> {
    await this.request(`/calls/${callId}/actions/streaming_stop`, 'POST');
  }

  async playAudio(
    callId: string,
    _audioBuffer: Buffer,
    _format: AudioFormat,
  ): Promise<void> {
    // Media streaming is handled directly over WebSocket connection
    this.logger.debug(`Play audio requested for call ${callId}`);
  }

  async stopPlayback(callId: string): Promise<void> {
    try {
      await this.request(`/calls/${callId}/actions/playback_stop`, 'POST');
    } catch (err: any) {
      this.logger.debug(`Stop playback for ${callId} completed or not active`);
    }
  }

  parseWebhookEvent(
    payload: any,
    _headers: Record<string, string>,
  ): CallEvent {
    const data = payload?.data || {};
    const eventType: string = data.event_type || '';
    const eventPayload = data.payload || {};
    const callId: string =
      eventPayload.call_control_id || eventPayload.call_leg_id || '';

    let type: CallEventType = 'call.error';

    switch (eventType) {
      case 'call.initiated':
        type = 'call.initiated';
        break;
      case 'call.ringing':
        type = 'call.ringing';
        break;
      case 'call.answered':
        type = 'call.answered';
        break;
      case 'call.hangup':
        type = 'call.hangup';
        break;
      case 'call.machine.detection.ended':
      case 'call.machine.premium.detection.ended': {
        const result = eventPayload.result;
        type =
          result === 'machine' || result === 'beep'
            ? 'call.machine.detected'
            : 'call.human.detected';
        break;
      }
      case 'call.recording.saved':
        type = 'call.recording.saved';
        break;
      default:
        type = 'call.error';
    }

    return {
      type,
      callId,
      timestamp: new Date(data.occurred_at || Date.now()),
      data: eventPayload,
    };
  }
}

