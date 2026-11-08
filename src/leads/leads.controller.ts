import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ClerkAuthGuard, CurrentUser } from '../auth/index.js';
import { LeadsService } from './leads.service.js';
import { CreateLeadDto } from './dto/create-lead.dto.js';
import { ImportLeadsDto } from './dto/import-leads.dto.js';
import { Lead } from '../database/entities/index.js';
import type { LeadStatus } from '../database/entities/index.js';

@ApiTags('leads')
@ApiBearerAuth()
@UseGuards(ClerkAuthGuard)
@Controller('campaigns/:campaignId/leads')
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Post()
  @ApiOperation({ summary: 'Add a single lead to a campaign' })
  @ApiResponse({ status: 201, type: Lead })
  async create(
    @CurrentUser('userId') userId: string,
    @Param('campaignId') campaignId: string,
    @Body() dto: CreateLeadDto,
  ): Promise<Lead> {
    const [lead] = await this.leadsService.addLeads(userId, campaignId, [dto]);
    return lead;
  }

  @Post('import')
  @ApiOperation({ summary: 'Bulk import leads into a campaign' })
  @ApiResponse({ status: 201, type: [Lead] })
  async importLeads(
    @CurrentUser('userId') userId: string,
    @Param('campaignId') campaignId: string,
    @Body() dto: ImportLeadsDto,
  ): Promise<Lead[]> {
    return this.leadsService.addLeads(userId, campaignId, dto.leads);
  }

  @Get()
  @ApiOperation({ summary: 'List all leads for a campaign' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'queued', 'calling', 'completed', 'failed', 'voicemail', 'exhausted'] })
  @ApiResponse({ status: 200, type: [Lead] })
  async findAll(
    @CurrentUser('userId') userId: string,
    @Param('campaignId') campaignId: string,
    @Query('status') status?: LeadStatus,
  ): Promise<Lead[]> {
    return this.leadsService.findAll(userId, campaignId, status);
  }

  @Get(':leadId')
  @ApiOperation({ summary: 'Get lead details' })
  @ApiResponse({ status: 200, type: Lead })
  async findOne(
    @CurrentUser('userId') userId: string,
    @Param('campaignId') campaignId: string,
    @Param('leadId') leadId: string,
  ): Promise<Lead> {
    return this.leadsService.findOne(userId, campaignId, leadId);
  }

  @Patch(':leadId')
  @ApiOperation({ summary: 'Update lead details' })
  @ApiResponse({ status: 200, type: Lead })
  async update(
    @CurrentUser('userId') userId: string,
    @Param('campaignId') campaignId: string,
    @Param('leadId') leadId: string,
    @Body() dto: Partial<CreateLeadDto>,
  ): Promise<Lead> {
    return this.leadsService.update(userId, campaignId, leadId, dto);
  }

  @Post(':leadId/retry')
  @ApiOperation({ summary: 'Reset a lead to pending so it is dialed again' })
  @ApiResponse({ status: 200, type: Lead })
  async retry(
    @CurrentUser('userId') userId: string,
    @Param('campaignId') campaignId: string,
    @Param('leadId') leadId: string,
  ): Promise<Lead> {
    return this.leadsService.retry(userId, campaignId, leadId);
  }

  @Delete(':leadId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete lead' })
  async remove(
    @CurrentUser('userId') userId: string,
    @Param('campaignId') campaignId: string,
    @Param('leadId') leadId: string,
  ): Promise<void> {
    return this.leadsService.remove(userId, campaignId, leadId);
  }
}

