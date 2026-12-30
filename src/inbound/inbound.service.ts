import { Injectable, Inject, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { InboundConfig, CallLog } from '../database/entities/index.js';
import {
  CALL_CONTROL_PROVIDER,
  type ICallControlProvider,
} from '../providers/interfaces/index.js';
import { VoicePipelineService } from '../voice-pipeline/voice-pipeline.service.js';
import { UpdateInboundConfigDto } from './dto/update-inbound-config.dto.js';

@Injectable()
export class InboundService {
  private readonly logger = new Logger(InboundService.name);

  constructor(
    @InjectRepository(InboundConfig)
    private readonly configRepo: Repository<InboundConfig>,
    @InjectRepository(CallLog)
    private readonly callLogRepo: Repository<CallLog>,
    @Inject(CALL_CONTROL_PROVIDER)
    private readonly callControl: ICallControlProvider,
    private readonly voicePipeline: VoicePipelineService,
    private readonly configService: ConfigService,
  ) {}

  async getOrCreateConfig(userId: string): Promise<InboundConfig> {
    let config = await this.configRepo.findOne({ where: { userId } });
    if (!config) {
      // Check if any global config exists
      const existing = await this.configRepo.find({ take: 1 });
      if (existing.length > 0) {
        return existing[0];
      }

      config = this.configRepo.create({
        userId,
        greeting:
          'Hello! Thank you for calling Numainda. How can I assist you today?',
        systemPrompt:
          'You are a professional, polite, and helpful AI receptionist for Numainda. Answer caller inquiries accurately and concisely. If the caller asks to speak with a human or representative, politely explain you are transferring them and include [TRANSFER] in your reply.',
        voiceId: 'aura-asteria-en',
        llmModel: 'gemini-3.5-flash',
        fallbackPhoneNumber: '+923255886433',
        isAgentAvailable: true,
      });
      await this.configRepo.save(config);
    }
    return config;
  }

  async updateConfig(
    userId: string,
    dto: UpdateInboundConfigDto,
  ): Promise<InboundConfig> {
    const config = await this.getOrCreateConfig(userId);
    Object.assign(config, dto);
    return this.configRepo.save(config);
  }

  async getActiveInboundCall(): Promise<{
    active: boolean;
    callId?: string;
    from?: string;
    to?: string;
    startedAt?: Date;
  }> {
    const activeCall = await this.callLogRepo.findOne({
      where: [
        { direction: 'inbound', status: 'initiated', endedAt: IsNull() },
        { direction: 'inbound', status: 'ringing', endedAt: IsNull() },
        { direction: 'inbound', status: 'answered', endedAt: IsNull() },
      ],
      order: { createdAt: 'DESC' },
    });

    if (!activeCall) {
      return { active: false };
    }

    const stillLive = await this.isInboundCallStillLive(activeCall);
    if (!stillLive) {
      await this.finalizeEndedCall(activeCall);
      return { active: false };
    }

    return {
      active: true,
      callId: activeCall.callSid,
      from: activeCall.metadata?.from || 'Unknown Caller',
      to: activeCall.metadata?.to,
      startedAt: activeCall.startedAt,
    };
  }

  private async isInboundCallStillLive(callLog: CallLog): Promise<boolean> {
    if (this.voicePipeline.getSession(callLog.callSid)) {
      return true;
    }

    try {
      const status = await this.callControl.getCallStatus(callLog.callSid);
      return status.isAlive;
    } catch (err: any) {
      this.logger.warn(
        `Could not verify live status for call ${callLog.callSid}: ${err.message}`,
      );
      // Keep showing the banner if Telnyx cannot be reached.
      return true;
    }
  }

  private async finalizeEndedCall(callLog: CallLog): Promise<void> {
    let endedAt = new Date();
    let durationSeconds = callLog.durationSeconds || 0;

    try {
      const status = await this.callControl.getCallStatus(callLog.callSid);
      if (status.endedAt) {
        endedAt = status.endedAt;
      }
      if (typeof status.durationSeconds === 'number') {
        durationSeconds = status.durationSeconds;
      }
    } catch {
      // Fall back to local timestamps if Telnyx status is unavailable.
    }

    if (!durationSeconds && callLog.startedAt) {
      durationSeconds = Math.max(
        0,
        Math.round(
          (endedAt.getTime() - new Date(callLog.startedAt).getTime()) / 1000,
        ),
      );
    }

    try {
      const transcript = this.voicePipeline.endSession(callLog.callSid);
      callLog.transcript = transcript;
    } catch {
      // Session already ended or never started.
    }

    callLog.endedAt = endedAt;
    callLog.durationSeconds = durationSeconds;
    if (callLog.status === 'answered') {
      callLog.status = 'completed';
    } else if (callLog.status === 'initiated' || callLog.status === 'ringing') {
      callLog.status = 'no_answer';
    }

    await this.callLogRepo.save(callLog);
    this.logger.log(
      `Marked inbound call ${callLog.callSid} as ${callLog.status} after detecting it already ended`,
    );
  }

  async takeoverCall(
    userId: string,
    callId: string,
  ): Promise<{ success: boolean; message: string; destination: string }> {
    const callLog = await this.callLogRepo.findOne({
      where: { callSid: callId },
    });

    if (!callLog) {
      throw new NotFoundException(`Call with SID ${callId} not found`);
    }

    const config = await this.getOrCreateConfig(userId);
    const session = this.voicePipeline.getSession(callId);

    // 1. Polite bridging line to caller
    if (session) {
      try {
        await session.speakText(
          'Transferring you to a representative right now, please stay on the line.',
        );
        // Brief pause to allow audio playback
        await new Promise((resolve) => setTimeout(resolve, 1500));
      } catch (err: any) {
        this.logger.warn(`Could not speak handoff phrase: ${err.message}`);
      }

      try {
        const transcript = this.voicePipeline.endSession(callId);
        callLog.transcript = transcript;
      } catch {
        // Session already ended
      }
    }

    // 2. Determine transfer destination
    const sipUsername = this.configService.get<string>('TELNYX_SIP_USERNAME');
    let destination = config.fallbackPhoneNumber;

    if (config.isAgentAvailable && sipUsername) {
      destination = `sip:${sipUsername}@sip.telnyx.com`;
    }

    this.logger.log(
      `Taking over call ${callId}: transferring to ${destination}`,
    );

    // 3. Execute Telnyx Call Control transfer
    try {
      await this.callControl.transfer(callId, destination);
    } catch (err: any) {
      const message = String(err.message || '');
      if (message.includes('90018') || message.includes('Call has already ended')) {
        await this.finalizeEndedCall(callLog);
      }
      throw err;
    }

    callLog.transferredTo = destination;
    await this.callLogRepo.save(callLog);

    return {
      success: true,
      message: `Call transferred to ${destination}`,
      destination,
    };
  }
}

