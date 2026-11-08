import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CallLog, Campaign, Lead } from '../database/entities/index.js';

export interface CampaignStats {
  totalLeads: number;
  dialedCount: number;
  connectedCount: number;
  completedCount: number;
  failedCount: number;
  voicemailCount: number;
  averageDurationSeconds: number;
}

@Injectable()
export class CallLogsService {
  constructor(
    @InjectRepository(CallLog)
    private readonly callLogRepo: Repository<CallLog>,
    @InjectRepository(Campaign)
    private readonly campaignRepo: Repository<Campaign>,
    @InjectRepository(Lead)
    private readonly leadRepo: Repository<Lead>,
  ) {}

  private async verifyCampaignOwnership(userId: string, campaignId: string): Promise<Campaign> {
    const campaign = await this.campaignRepo.findOne({
      where: { id: campaignId, userId },
    });
    if (!campaign) {
      throw new NotFoundException(`Campaign ${campaignId} not found`);
    }
    return campaign;
  }

  async findAll(userId: string, campaignId: string): Promise<CallLog[]> {
    await this.verifyCampaignOwnership(userId, campaignId);
    return this.callLogRepo.find({
      where: { campaignId },
      relations: { lead: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(userId: string, campaignId: string, callId: string): Promise<CallLog> {
    await this.verifyCampaignOwnership(userId, campaignId);
    const callLog = await this.callLogRepo.findOne({
      where: { id: callId, campaignId },
      relations: { lead: true },
    });

    if (!callLog) {
      throw new NotFoundException(`Call log ${callId} not found`);
    }

    return callLog;
  }

  async getCampaignStats(userId: string, campaignId: string): Promise<CampaignStats> {
    await this.verifyCampaignOwnership(userId, campaignId);

    const totalLeads = await this.leadRepo.count({ where: { campaignId } });
    const callLogs = await this.callLogRepo.find({ where: { campaignId } });

    const dialedCount = callLogs.length;
    let connectedCount = 0;
    let completedCount = 0;
    let failedCount = 0;
    let voicemailCount = 0;
    let totalDuration = 0;

    for (const log of callLogs) {
      if (log.status === 'answered' || log.status === 'completed') {
        connectedCount++;
      }
      if (log.status === 'completed') {
        completedCount++;
      }
      if (log.status === 'failed' || log.status === 'no_answer' || log.status === 'busy') {
        failedCount++;
      }
      if (log.status === 'voicemail' || log.amdResult === 'machine') {
        voicemailCount++;
      }
      totalDuration += log.durationSeconds || 0;
    }

    const averageDurationSeconds =
      connectedCount > 0 ? Math.round(totalDuration / connectedCount) : 0;

    return {
      totalLeads,
      dialedCount,
      connectedCount,
      completedCount,
      failedCount,
      voicemailCount,
      averageDurationSeconds,
    };
  }

  async findInbound(userId: string): Promise<CallLog[]> {
    return this.callLogRepo.find({
      where: { direction: 'inbound' },
      order: { createdAt: 'DESC' },
    });
  }

  async getInboundStats(userId: string): Promise<{
    callsToday: number;
    missedCalls: number;
    avgWaitTimeSeconds: number;
    avgDurationSeconds: number;
  }> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const logs = await this.callLogRepo.find({
      where: { direction: 'inbound' },
    });

    const callsToday = logs.filter((l) => new Date(l.createdAt) >= today).length;
    const missedCalls = logs.filter(
      (l) => l.status === 'failed' || l.status === 'no_answer' || l.status === 'busy',
    ).length;

    let totalDuration = 0;
    let answeredCount = 0;
    for (const log of logs) {
      if (log.status === 'answered' || log.status === 'completed') {
        answeredCount++;
        totalDuration += log.durationSeconds || 0;
      }
    }

    const avgDurationSeconds =
      answeredCount > 0 ? Math.round(totalDuration / answeredCount) : 0;

    return {
      callsToday,
      missedCalls,
      avgWaitTimeSeconds: 0,
      avgDurationSeconds,
    };
  }
}

