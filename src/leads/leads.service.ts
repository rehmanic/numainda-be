import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Lead, Campaign } from '../database/entities/index.js';
import type { LeadStatus } from '../database/entities/index.js';
import { CreateLeadDto } from './dto/create-lead.dto.js';

@Injectable()
export class LeadsService {
  constructor(
    @InjectRepository(Lead)
    private readonly leadRepo: Repository<Lead>,
    @InjectRepository(Campaign)
    private readonly campaignRepo: Repository<Campaign>,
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

  async addLeads(
    userId: string,
    campaignId: string,
    leadDtos: CreateLeadDto[],
  ): Promise<Lead[]> {
    await this.verifyCampaignOwnership(userId, campaignId);

    const leads = leadDtos.map((dto) =>
      this.leadRepo.create({
        ...dto,
        campaignId,
        status: 'pending',
      }),
    );

    return this.leadRepo.save(leads);
  }

  async findAll(
    userId: string,
    campaignId: string,
    status?: LeadStatus,
  ): Promise<Lead[]> {
    await this.verifyCampaignOwnership(userId, campaignId);

    const where: any = { campaignId };
    if (status) {
      where.status = status;
    }

    return this.leadRepo.find({
      where,
      order: { createdAt: 'ASC' },
    });
  }

  async findOne(
    userId: string,
    campaignId: string,
    leadId: string,
  ): Promise<Lead> {
    await this.verifyCampaignOwnership(userId, campaignId);

    const lead = await this.leadRepo.findOne({
      where: { id: leadId, campaignId },
    });

    if (!lead) {
      throw new NotFoundException(`Lead ${leadId} not found`);
    }

    return lead;
  }

  async update(
    userId: string,
    campaignId: string,
    leadId: string,
    dto: Partial<CreateLeadDto>,
  ): Promise<Lead> {
    const lead = await this.findOne(userId, campaignId, leadId);
    Object.assign(lead, dto);
    return this.leadRepo.save(lead);
  }

  async retry(
    userId: string,
    campaignId: string,
    leadId: string,
  ): Promise<Lead> {
    const lead = await this.findOne(userId, campaignId, leadId);
    lead.status = 'pending';
    lead.attemptCount = 0;
    lead.nextRetryAt = undefined;
    return this.leadRepo.save(lead);
  }

  async remove(
    userId: string,
    campaignId: string,
    leadId: string,
  ): Promise<void> {
    const lead = await this.findOne(userId, campaignId, leadId);
    await this.leadRepo.remove(lead);
  }
}

