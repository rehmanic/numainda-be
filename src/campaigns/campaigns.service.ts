import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Campaign, Lead } from '../database/entities/index.js';
import { CreateCampaignDto } from './dto/create-campaign.dto.js';
import { UpdateCampaignDto } from './dto/update-campaign.dto.js';
import { DialerService } from '../dialer/dialer.service.js';

@Injectable()
export class CampaignsService {
  constructor(
    @InjectRepository(Campaign)
    private readonly campaignRepo: Repository<Campaign>,
    @InjectRepository(Lead)
    private readonly leadRepo: Repository<Lead>,
    @Optional()
    @Inject(forwardRef(() => DialerService))
    private readonly dialerService?: DialerService,
  ) {}

  async create(userId: string, dto: CreateCampaignDto): Promise<Campaign> {
    const campaign = this.campaignRepo.create({
      ...dto,
      userId,
      scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : undefined,
    });
    return this.campaignRepo.save(campaign);
  }

  async findAll(userId: string): Promise<Campaign[]> {
    return this.campaignRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(userId: string, id: string): Promise<Campaign> {
    const campaign = await this.campaignRepo.findOne({
      where: { id, userId },
      relations: { leads: true },
    });

    if (!campaign) {
      throw new NotFoundException(`Campaign ${id} not found`);
    }

    return campaign;
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateCampaignDto,
  ): Promise<Campaign> {
    const campaign = await this.findOne(userId, id);

    if (campaign.status === 'active') {
      throw new BadRequestException('Cannot edit an active campaign. Pause it first.');
    }

    Object.assign(campaign, {
      ...dto,
      scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : campaign.scheduledAt,
    });

    return this.campaignRepo.save(campaign);
  }

  async remove(userId: string, id: string): Promise<void> {
    const campaign = await this.findOne(userId, id);
    if (campaign.status === 'active') {
      throw new BadRequestException('Cannot delete an active campaign');
    }
    await this.campaignRepo.remove(campaign);
  }

  async launch(userId: string, id: string): Promise<Campaign> {
    const campaign = await this.findOne(userId, id);

    // If all leads were already completed or failed, reset them to pending so the campaign can run
    const activeLeadCount = await this.leadRepo.count({
      where: {
        campaignId: id,
        status: In(['pending', 'queued', 'calling']),
      },
    });

    if (activeLeadCount === 0) {
      await this.leadRepo.update(
        { campaignId: id },
        {
          status: 'pending',
          attemptCount: 0,
          nextRetryAt: null as any,
          lastAttemptAt: null as any,
        },
      );
    }

    campaign.status = 'active';
    const saved = await this.campaignRepo.save(campaign);
    this.dialerService?.processCampaignQueue(id).catch(() => {});
    return saved;
  }

  async pause(userId: string, id: string): Promise<Campaign> {
    const campaign = await this.findOne(userId, id);
    if (campaign.status !== 'active') {
      throw new BadRequestException('Can only pause active campaigns');
    }
    campaign.status = 'paused';
    return this.campaignRepo.save(campaign);
  }

  async stop(userId: string, id: string): Promise<Campaign> {
    const campaign = await this.findOne(userId, id);
    campaign.status = 'completed';
    return this.campaignRepo.save(campaign);
  }

  async rerun(userId: string, id: string): Promise<Campaign> {
    const campaign = await this.findOne(userId, id);

    // Reset all leads back to 'pending' with 0 attempts
    await this.leadRepo.update(
      { campaignId: id },
      {
        status: 'pending',
        attemptCount: 0,
        nextRetryAt: null as any,
        lastAttemptAt: null as any,
      },
    );

    campaign.status = 'active';
    const saved = await this.campaignRepo.save(campaign);
    this.dialerService?.processCampaignQueue(id).catch(() => {});
    return saved;
  }
}
