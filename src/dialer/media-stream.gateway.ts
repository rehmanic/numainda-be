import {
  WebSocketGateway,
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger, forwardRef, Inject } from '@nestjs/common';
import { WebSocket, Server } from 'ws';
import { VoicePipelineService } from '../voice-pipeline/voice-pipeline.service.js';

@WebSocketGateway({ path: '/media-stream' })
export class MediaStreamGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(MediaStreamGateway.name);

  // Map callId -> active Telnyx WebSocket
  private readonly callSockets = new Map<
    string,
    { socket: WebSocket; streamId: string }
  >();

  // Map socket -> callId
  private readonly socketToCallId = new Map<WebSocket, string>();

  // Buffer outbound chunks if synthesized before 'start' event received
  private readonly outboundBuffer = new Map<string, Buffer[]>();

  constructor(
    @Inject(forwardRef(() => VoicePipelineService))
    private readonly voicePipeline: VoicePipelineService,
  ) {}

  handleConnection(client: WebSocket): void {
    this.logger.log('Telnyx media streaming WebSocket connected');

    client.on('message', (data: Buffer | string) => {
      try {
        const message = JSON.parse(data.toString());
        this.handleMessage(client, message);
      } catch (err: any) {
        this.logger.error(`Error parsing media stream message: ${err.message}`);
      }
    });
  }

  handleDisconnect(client: WebSocket): void {
    const callId = this.socketToCallId.get(client);
    if (callId) {
      this.logger.log(`Media stream disconnected for call ${callId}`);
      this.callSockets.delete(callId);
      this.socketToCallId.delete(client);
    }
  }

  private handleMessage(client: WebSocket, message: any): void {
    const event = message.event;

    if (event === 'start') {
      const callControlId =
        message.start?.call_control_id || message.start?.call_leg_id;
      const streamId = message.stream_id || message.start?.stream_id;

      if (callControlId) {
        this.callSockets.set(callControlId, { socket: client, streamId });
        this.socketToCallId.set(client, callControlId);
        this.logger.log(
          `Media stream started for call ${callControlId} (stream: ${streamId})`,
        );

        // Flush any outbound chunks queued while WebSocket was connecting
        const pending = this.outboundBuffer.get(callControlId);
        if (pending && pending.length > 0) {
          this.logger.log(
            `Flushing ${pending.length} buffered outbound audio chunks for call ${callControlId}`,
          );
          for (const chunk of pending) {
            this.sendAudioChunk(callControlId, chunk);
          }
          this.outboundBuffer.delete(callControlId);
        }
      }
    } else if (event === 'media') {
      const callId = this.socketToCallId.get(client);
      if (!callId) return;

      const track = message.media?.track;
      // We only transcribe what the caller speaks (inbound track)
      if (track === 'inbound' || !track) {
        const payloadBase64 = message.media?.payload;
        if (payloadBase64) {
          const audioChunk = Buffer.from(payloadBase64, 'base64');
          this.voicePipeline.pushAudio(callId, audioChunk);
        }
      }
    } else if (event === 'stop') {
      const callId = this.socketToCallId.get(client);
      if (callId) {
        this.logger.log(`Media stream stop event received for call ${callId}`);
        this.callSockets.delete(callId);
        this.socketToCallId.delete(client);
      }
    }
  }

  /**
   * Send generated agent audio back through the Telnyx media stream.
   */
  sendAudioChunk(callId: string, mulawChunk: Buffer): void {
    const conn = this.callSockets.get(callId);
    if (!conn || conn.socket.readyState !== WebSocket.OPEN) {
      if (!this.outboundBuffer.has(callId)) {
        this.outboundBuffer.set(callId, []);
      }
      this.outboundBuffer.get(callId)!.push(mulawChunk);
      return;
    }

    const payload = mulawChunk.toString('base64');
    const msg = JSON.stringify({
      event: 'media',
      stream_id: conn.streamId,
      media: {
        payload,
      },
    });

    conn.socket.send(msg);
  }
}

