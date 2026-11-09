import {
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThanOrEqual, IsNull } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Campaign, Lead, CallLog, InboundConfig } from '../database/entities/index.js';
import {
  CALL_CONTROL_PROVIDER,
  LLM_PROVIDER,
  TTS_PROVIDER,
} from '../providers/interfaces/index.js';
import type {
  ICallControlProvider,
  ILLMProvider,
  ITTSProvider,
  CallEvent,
} from '../providers/interfaces/index.js';
import { VoicePipelineService } from '../voice-pipeline/voice-pipeline.service.js';
import { MediaStreamGateway } from './media-stream.gateway.js';
import { QuickDialDto } from './dto/quick-dial.dto.js';

@Injectable()
export class DialerService {
  private readonly logger = new Logger(DialerService.name);

  constructor(
    @InjectRepository(Campaign)
    private readonly campaignRepo: Repository<Campaign>,
    @InjectRepository(Lead)
    private readonly leadRepo: Repository<Lead>,
    @InjectRepository(CallLog)
    private readonly callLogRepo: Repository<CallLog>,
    @InjectRepository(InboundConfig)
    private readonly inboundConfigRepo: Repository<InboundConfig>,
    @Inject(CALL_CONTROL_PROVIDER)
    private readonly callControl: ICallControlProvider,
    @Inject(LLM_PROVIDER)
    private readonly llmProvider: ILLMProvider,
    @Inject(TTS_PROVIDER)
    private readonly ttsProvider: ITTSProvider,
    private readonly voicePipeline: VoicePipelineService,
    @Inject(forwardRef(() => MediaStreamGateway))
    private readonly mediaGateway: MediaStreamGateway,
    private readonly configService: ConfigService,
  ) {}

  private getPublicUrl(): string {
    const ngrokDomain = this.configService.get<string>('NGROK_DOMAIN');
    if (ngrokDomain) {
      return `https://${ngrokDomain.replace(/^https?:\/\//, '')}`;
    }
    const renderUrl = this.configService.get<string>('RENDER_EXTERNAL_URL');
    if (renderUrl) {
      return renderUrl.replace(/\/$/, '');
    }
    const publicUrl = this.configService.get<string>('PUBLIC_SERVER_URL');
    if (publicUrl) {
      return publicUrl.replace(/\/$/, '');
    }
    const port = this.configService.get<number>('PORT', 3000);
    return `http://localhost:${port}`;
  }

  private getMediaStreamWsUrl(): string {
    const publicUrl = this.getPublicUrl();
    const wsUrl = publicUrl.replace(/^http/, 'ws');
    return `${wsUrl}/media-stream`;
  }

  // ──────────────────────────────────────────────
  // Single Immediate Call ("Quick Dial")
  // ──────────────────────────────────────────────

  async quickDial(userId: string, dto: QuickDialDto): Promise<CallLog> {
    const callerId =
      dto.callerId || this.configService.getOrThrow<string>('TELNYX_CALLER_ID');

    const webhookUrl = `${this.getPublicUrl()}/webhooks/call-events`;

    const { callId } = await this.callControl.dial({
      to: dto.phoneNumber,
      from: callerId,
      webhookUrl,
      amdEnabled: true,
    });

    const callLog = this.callLogRepo.create({
      userId,
      callSid: callId,
      status: 'initiated',
      startedAt: new Date(),
      metadata: {
        isQuickDial: true,
        systemPrompt: dto.systemPrompt,
        leadName: dto.leadName,
        customData: dto.customData,
        voiceId: dto.voiceId || 'aura-asteria-en',
        llmModel: dto.llmModel || 'gemini-2.5-flash',
      },
    });

    return this.callLogRepo.save(callLog);
  }

  // ──────────────────────────────────────────────
  // Batch Campaign Queue Processing
  // ──────────────────────────────────────────────

  async processCampaignQueue(campaignId: string): Promise<void> {
    const campaign = await this.campaignRepo.findOne({
      where: { id: campaignId },
    });

    if (!campaign || campaign.status !== 'active') {
      return;
    }

    // 1. Calculate available concurrency slots
    const activeCallsCount = await this.callLogRepo.count({
      where: {
        campaignId,
        status: In(['initiated', 'ringing', 'answered']),
      },
    });

    const availableSlots = campaign.concurrency - activeCallsCount;
    if (availableSlots <= 0) {
      this.logger.debug(
        `Campaign ${campaign.name} reached concurrency limit (${activeCallsCount}/${campaign.concurrency})`,
      );
      return;
    }

    // 2. Query next pending leads (or retryable failed leads)
    const now = new Date();
    const leads = await this.leadRepo
      .createQueryBuilder('lead')
      .where('lead.campaignId = :campaignId', { campaignId })
      .andWhere(
        '(lead.status = :pending OR (lead.status = :failed AND lead.attemptCount < :maxAttempts AND (lead.nextRetryAt IS NULL OR lead.nextRetryAt <= :now)))',
        {
          pending: 'pending',
          failed: 'failed',
          maxAttempts: campaign.maxAttempts,
          now,
        },
      )
      .orderBy('lead.lastAttemptAt', 'ASC', 'NULLS FIRST')
      .addOrderBy('lead.createdAt', 'ASC')
      .take(availableSlots)
      .getMany();

    if (leads.length === 0) {
      // Check if all leads are completed or exhausted
      const remainingLeads = await this.leadRepo.count({
        where: {
          campaignId,
          status: In(['pending', 'queued', 'calling', 'failed']),
        },
      });

      if (remainingLeads === 0 && activeCallsCount === 0) {
        this.logger.log(`Campaign ${campaign.name} finished all leads`);
        campaign.status = 'completed';
        await this.campaignRepo.save(campaign);
      }
      return;
    }

    // 3. Dial each selected lead
    for (const lead of leads) {
      await this.dialLead(campaign, lead);
    }
  }

  private async dialLead(campaign: Campaign, lead: Lead): Promise<void> {
    try {
      lead.status = 'calling';
      lead.attemptCount += 1;
      lead.lastAttemptAt = new Date();
      await this.leadRepo.save(lead);

      const webhookUrl = `${this.getPublicUrl()}/webhooks/call-events?campaignId=${campaign.id}&leadId=${lead.id}`;

      const { callId } = await this.callControl.dial({
        to: lead.phoneNumber,
        from: campaign.callerId,
        webhookUrl,
        amdEnabled: campaign.amdEnabled,
      });

      const callLog = this.callLogRepo.create({
        campaignId: campaign.id,
        leadId: lead.id,
        userId: campaign.userId,
        callSid: callId,
        status: 'initiated',
        startedAt: new Date(),
      });

      await this.callLogRepo.save(callLog);
      this.logger.log(`Dialed lead ${lead.phoneNumber} for campaign ${campaign.name}`);
    } catch (err: any) {
      this.logger.error(
        `Failed to dial lead ${lead.phoneNumber}: ${err.message}`,
        err.stack,
      );
      lead.status = 'failed';
      lead.nextRetryAt = new Date(
        Date.now() + campaign.retryDelayMinutes * 60000,
      );
      await this.leadRepo.save(lead);
    }
  }

  // ──────────────────────────────────────────────
  // Webhook Event Handling (Telnyx Call Events)
  // ──────────────────────────────────────────────

  async handleCallEvent(
    event: CallEvent,
    queryCampaignId?: string,
    queryLeadId?: string,
  ): Promise<void> {
    let callLog = await this.callLogRepo.findOne({
      where: { callSid: event.callId },
      relations: { campaign: true, lead: true },
    });

    if (!callLog) {
      // Inbound call detection: Telnyx triggers webhook for incoming call
      const isIncoming =
        event.data?.direction === 'incoming' || !queryCampaignId;

      if (
        isIncoming &&
        (event.type === 'call.initiated' ||
          event.type === 'call.ringing' ||
          event.type === 'call.answered')
      ) {
        this.logger.log(
          `Incoming call detected on webhook: ${event.callId} from ${event.data?.from || 'unknown'}`,
        );
        const inboundConfig = await this.inboundConfigRepo.findOne({
          where: {},
          order: { createdAt: 'ASC' },
        });
        const defaultUserId = inboundConfig?.userId || 'system_inbound';

        callLog = this.callLogRepo.create({
          userId: defaultUserId,
          callSid: event.callId,
          direction: 'inbound',
          status: 'initiated',
          startedAt: new Date(),
          metadata: {
            from: event.data?.from || 'Unknown Caller',
            to: event.data?.to,
            direction: 'incoming',
          },
        });
        await this.callLogRepo.save(callLog);

        // Auto-answer incoming call immediately with AI
        try {
          await this.callControl.answer(event.callId);
          this.logger.log(`Auto-answered inbound call ${event.callId}`);
        } catch (err: any) {
          this.logger.error(
            `Error answering inbound call ${event.callId}: ${err.message}`,
          );
        }
        return;
      }

      this.logger.warn(`No CallLog found for callSid ${event.callId}`);
      return;
    }

    const campaignId = callLog.campaignId || queryCampaignId;
    const leadId = callLog.leadId || queryLeadId;

    switch (event.type) {
      case 'call.initiated':
        callLog.status = 'initiated';
        await this.callLogRepo.save(callLog);
        break;

      case 'call.ringing':
        callLog.status = 'ringing';
        await this.callLogRepo.save(callLog);
        break;

      case 'call.answered': {
        callLog.status = 'answered';
        callLog.answeredAt = new Date();
        await this.callLogRepo.save(callLog);

        if (callLog.direction === 'inbound') {
          await this.startInboundMediaStreamingAndPipeline(callLog);
        } else {
          // Start streaming and pipeline immediately upon pickup so greeting speaks without 15s delay
          await this.startMediaStreamingAndPipeline(callLog);
        }
        break;
      }

      case 'call.human.detected':
        callLog.amdResult = 'human';
        await this.callLogRepo.save(callLog);
        // Ensure pipeline is running if not started already
        if (!this.voicePipeline.getSession(callLog.callSid)) {
          await this.startMediaStreamingAndPipeline(callLog);
        }
        break;

      case 'call.machine.detected':
        callLog.amdResult = 'machine';
        await this.callLogRepo.save(callLog);
        await this.handleAnsweringMachine(callLog);
        break;

      case 'call.hangup': {
        const endedAt = new Date();
        callLog.endedAt = endedAt;
        if (callLog.startedAt) {
          callLog.durationSeconds = Math.round(
            (endedAt.getTime() - new Date(callLog.startedAt).getTime()) / 1000,
          );
        }

        // Finalize pipeline session & capture transcript
        try {
          const transcript = this.voicePipeline.endSession(callLog.callSid);
          callLog.transcript = transcript;
        } catch {
          // Session might not have started or already ended
        }

        if (callLog.status === 'answered') {
          callLog.status = 'completed';
        } else if (callLog.status === 'initiated' || callLog.status === 'ringing') {
          callLog.status = 'no_answer';
        }

        await this.callLogRepo.save(callLog);

        // Update lead status
        if (callLog.leadId) {
          const lead = await this.leadRepo.findOne({
            where: { id: callLog.leadId },
          });
          const campaign = callLog.campaignId
            ? await this.campaignRepo.findOne({ where: { id: callLog.campaignId } })
            : null;

          if (lead && campaign) {
            if (callLog.status === 'completed') {
              lead.status = 'completed';
            } else {
              if (lead.attemptCount < campaign.maxAttempts) {
                lead.status = 'failed';
                lead.nextRetryAt = new Date(
                  Date.now() + campaign.retryDelayMinutes * 60000,
                );
              } else {
                lead.status = 'exhausted';
              }
            }
            await this.leadRepo.save(lead);
          }
        }

        // Trigger queue for next lead in campaign
        if (campaignId) {
          this.processCampaignQueue(campaignId).catch((err) =>
            this.logger.error(`Error processing queue after hangup: ${err.message}`),
          );
        }
        break;
      }

      case 'call.recording.saved': {
        const recordingUrl = event.data?.recording_urls?.mp3 || event.data?.public_recording_urls?.mp3;
        if (recordingUrl) {
          callLog.recordingUrl = recordingUrl;
          await this.callLogRepo.save(callLog);
          this.logger.log(`Recording saved for call ${callLog.callSid}: ${recordingUrl}`);
        }
        break;
      }
    }
  }

  // ──────────────────────────────────────────────
  // Internal Media Streaming & AMD Helpers
  // ──────────────────────────────────────────────

  private async startMediaStreamingAndPipeline(callLog: CallLog): Promise<void> {
    const wsUrl = this.getMediaStreamWsUrl();

    // 1. Tell Telnyx to stream call audio to our WebSocket gateway
    await this.callControl.startMediaStream(callLog.callSid, wsUrl);

    // 2. Prepare campaign & lead info
    const isQuick = callLog.metadata?.isQuickDial;
    const leadName = callLog.lead?.name || callLog.metadata?.leadName;
    const initialGreeting =
      callLog.metadata?.initialGreeting ||
      (leadName
        ? `Hello ${leadName}! How are you doing today?`
        : 'Hello! How are you doing today?');

    const campaignConfig = {
      systemPrompt:
        callLog.campaign?.systemPrompt ||
        callLog.metadata?.systemPrompt ||
        'You are an AI assistant.',
      llmModel:
        callLog.campaign?.llmModel ||
        callLog.metadata?.llmModel ||
        'gemini-3.5-flash',
      voiceId:
        callLog.campaign?.voiceId ||
        callLog.metadata?.voiceId ||
        'aura-asteria-en',
      voiceSettings: callLog.campaign?.voiceSettings,
      transferNumber: callLog.campaign?.transferNumber,
      initialGreeting,
    };

    const leadInfo = {
      name: callLog.lead?.name || callLog.metadata?.leadName,
      phoneNumber: callLog.lead?.phoneNumber,
      customData: callLog.lead?.customData || callLog.metadata?.customData,
    };

    // 3. Create Voice Pipeline Session
    await this.voicePipeline.createSession({
      callId: callLog.callSid,
      campaign: campaignConfig,
      lead: leadInfo,
      onAudioOutput: (mulawChunk) => {
        this.mediaGateway.sendAudioChunk(callLog.callSid, mulawChunk);
      },
      onClearAudio: () => {
        this.mediaGateway.clearAudioQueue(callLog.callSid);
      },
      onTransfer: (transferNumber) => {
        callLog.transferredTo = transferNumber;
        this.callLogRepo.save(callLog);
      },
      onError: (err) => {
        this.logger.error(
          `Voice pipeline error for call ${callLog.callSid}: ${err.message}`,
        );
      },
    });
  }

  private async handleAnsweringMachine(callLog: CallLog): Promise<void> {
    const campaign = callLog.campaign;
    const action = campaign?.amdAction || 'hangup';

    if (action === 'voicemail') {
      try {
        this.logger.log(`Synthesizing voicemail drop for call ${callLog.callSid}`);
        const prompt = `Leave a concise, friendly voicemail for ${callLog.lead?.name || 'the customer'}. State that we are calling from ${campaign?.name || 'our team'} and to call back at their earliest convenience. Keep it under 2 sentences.`;

        const voicemailText = await this.llmProvider.chat([
          { role: 'user', content: prompt },
        ]);

        const voiceId = campaign?.voiceId || 'aura-asteria-en';
        const ttsStream = await this.ttsProvider.synthesize(
          voicemailText,
          voiceId,
        );

        ttsStream.on('audio', (pcmChunk) => {
          this.mediaGateway.sendAudioChunk(callLog.callSid, pcmChunk);
        });

        ttsStream.on('done', () => {
          callLog.voicemailDelivered = true;
          this.callLogRepo.save(callLog);
          setTimeout(() => {
            this.callControl.hangup(callLog.callSid).catch(() => {});
          }, 2000);
        });
      } catch (err: any) {
        this.logger.error(`Error dropping voicemail: ${err.message}`);
        await this.callControl.hangup(callLog.callSid);
      }
    } else {
      this.logger.log(`AMD machine detected. Hanging up call ${callLog.callSid}`);
      await this.callControl.hangup(callLog.callSid);
    }
  }

  private async startInboundMediaStreamingAndPipeline(
    callLog: CallLog,
  ): Promise<void> {
    const wsUrl = this.getMediaStreamWsUrl();

    // 1. Tell Telnyx to stream call audio to our WebSocket gateway
    await this.callControl.startMediaStream(callLog.callSid, wsUrl);

    // 2. Fetch or fallback to InboundConfig
    const config =
      (await this.inboundConfigRepo.findOne({
        where: { userId: callLog.userId },
      })) || (await this.inboundConfigRepo.findOne({ order: { createdAt: 'ASC' } }));

    const systemPrompt =
      config?.systemPrompt ||
      'You are a professional, polite, and concise AI phone assistant for Numainda. Help callers with their questions. If the caller requests a human, say you are transferring them and emit [TRANSFER].';

    const greeting =
      config?.greeting ||
      'Hello! Thank you for calling Numainda. How can I assist you today?';

    const voiceId = config?.voiceId || 'aura-asteria-en';
    const llmModel = config?.llmModel || 'gemini-3.5-flash';
    const sipUsername = this.configService.get<string>('TELNYX_SIP_USERNAME');

    const transferDestination =
      config?.isAgentAvailable && sipUsername
        ? `sip:${sipUsername}@sip.telnyx.com`
        : config?.fallbackPhoneNumber || '+923255886433';

    // 3. Create Voice Pipeline Session with initial greeting
    await this.voicePipeline.createSession({
      callId: callLog.callSid,
      campaign: {
        systemPrompt,
        llmModel,
        voiceId,
        transferNumber: transferDestination,
        initialGreeting: greeting,
      },
      lead: {
        phoneNumber: callLog.metadata?.from,
        name: 'Caller',
      },
      onAudioOutput: (mulawChunk) => {
        this.mediaGateway.sendAudioChunk(callLog.callSid, mulawChunk);
      },
      onClearAudio: () => {
        this.mediaGateway.clearAudioQueue(callLog.callSid);
      },
      onTransfer: async (dest) => {
        callLog.transferredTo = dest;
        await this.callLogRepo.save(callLog);
        this.logger.log(`Call ${callLog.callSid} transferred to ${dest}`);
      },
      onError: (err) => {
        this.logger.error(
          `Inbound pipeline error for call ${callLog.callSid}: ${err.message}`,
        );
      },
    });
  }
}

