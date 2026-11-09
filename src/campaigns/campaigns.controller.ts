import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ClerkAuthGuard, CurrentUser } from '../auth/index.js';
import { CampaignsService } from './campaigns.service.js';
import { CreateCampaignDto } from './dto/create-campaign.dto.js';
import { UpdateCampaignDto } from './dto/update-campaign.dto.js';
import { Campaign } from '../database/entities/index.js';

@ApiTags('campaigns')
@ApiBearerAuth()
@UseGuards(ClerkAuthGuard)
@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new campaign' })
  @ApiResponse({ status: 201, type: Campaign })
  async create(
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateCampaignDto,
  ): Promise<Campaign> {
    return this.campaignsService.create(userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all campaigns for current user' })
  @ApiResponse({ status: 200, type: [Campaign] })
  async findAll(@CurrentUser('userId') userId: string): Promise<Campaign[]> {
    return this.campaignsService.findAll(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get campaign details' })
  @ApiResponse({ status: 200, type: Campaign })
  async findOne(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ): Promise<Campaign> {
    return this.campaignsService.findOne(userId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update campaign configuration' })
  @ApiResponse({ status: 200, type: Campaign })
  async update(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCampaignDto,
  ): Promise<Campaign> {
    return this.campaignsService.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete campaign' })
  async remove(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.campaignsService.remove(userId, id);
  }

  @Post(':id/launch')
  @ApiOperation({ summary: 'Launch or resume campaign' })
  @ApiResponse({ status: 200, type: Campaign })
  async launch(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ): Promise<Campaign> {
    return this.campaignsService.launch(userId, id);
  }

  @Post(':id/pause')
  @ApiOperation({ summary: 'Pause an active campaign' })
  @ApiResponse({ status: 200, type: Campaign })
  async pause(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ): Promise<Campaign> {
    return this.campaignsService.pause(userId, id);
  }

  @Post(':id/stop')
  @ApiOperation({ summary: 'Stop and complete a campaign' })
  @ApiResponse({ status: 200, type: Campaign })
  async stop(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ): Promise<Campaign> {
    return this.campaignsService.stop(userId, id);
  }

  @Post(':id/rerun')
  @ApiOperation({ summary: 'Rerun a completed or stopped campaign by resetting leads to pending' })
  @ApiResponse({ status: 200, type: Campaign })
  async rerun(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ): Promise<Campaign> {
    return this.campaignsService.rerun(userId, id);
  }
}

