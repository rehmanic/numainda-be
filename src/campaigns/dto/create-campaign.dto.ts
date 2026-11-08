import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsInt,
  Min,
  Max,
  IsBoolean,
  IsArray,
  IsDateString,
  IsObject,
} from 'class-validator';
import type {
  CampaignStatus,
  PipelineMode,
  AmdAction,
} from '../../database/entities/index.js';

export class CreateCampaignDto {
  @ApiProperty({ description: 'Campaign name', example: 'Q3 Outbound Outreach' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ description: 'Campaign description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    description: 'System prompt instructions for the voice agent',
    example: 'You are an assistant calling to confirm meeting availability.',
  })
  @IsString()
  @IsNotEmpty()
  systemPrompt: string;

  @ApiPropertyOptional({
    description: 'List of variable placeholders used in prompt',
    example: ['name', 'company'],
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  variablesSchema?: string[];

  @ApiPropertyOptional({ description: 'Call control provider', default: 'telnyx' })
  @IsString()
  @IsOptional()
  callControlProvider?: string;

  @ApiPropertyOptional({ description: 'STT provider', default: 'deepgram' })
  @IsString()
  @IsOptional()
  sttProvider?: string;

  @ApiPropertyOptional({ description: 'LLM provider', default: 'gemini' })
  @IsString()
  @IsOptional()
  llmProvider?: string;

  @ApiPropertyOptional({ description: 'LLM model', default: 'gemini-2.5-flash' })
  @IsString()
  @IsOptional()
  llmModel?: string;

  @ApiPropertyOptional({ description: 'TTS provider', default: 'deepgram' })
  @IsString()
  @IsOptional()
  ttsProvider?: string;

  @ApiPropertyOptional({ description: 'Voice ID', default: 'aura-asteria-en' })
  @IsString()
  @IsOptional()
  voiceId?: string;

  @ApiPropertyOptional({ description: 'Voice settings (speed, pitch, etc.)' })
  @IsObject()
  @IsOptional()
  voiceSettings?: Record<string, any>;

  @ApiPropertyOptional({
    description: 'Pipeline mode',
    enum: ['separated', 'multimodal'],
    default: 'separated',
  })
  @IsEnum(['separated', 'multimodal'])
  @IsOptional()
  pipelineMode?: PipelineMode;

  @ApiPropertyOptional({ description: 'Maximum concurrent calls', default: 1 })
  @IsInt()
  @Min(1)
  @Max(20)
  @IsOptional()
  concurrency?: number;

  @ApiProperty({ description: 'Outbound caller ID (E.164)', example: '+18005550199' })
  @IsString()
  @IsNotEmpty()
  callerId: string;

  @ApiPropertyOptional({ description: 'Human transfer phone number' })
  @IsString()
  @IsOptional()
  transferNumber?: string;

  @ApiPropertyOptional({ description: 'Enable Answering Machine Detection', default: true })
  @IsBoolean()
  @IsOptional()
  amdEnabled?: boolean;

  @ApiPropertyOptional({
    description: 'Action on AMD machine detection',
    enum: ['hangup', 'voicemail'],
    default: 'hangup',
  })
  @IsEnum(['hangup', 'voicemail'])
  @IsOptional()
  amdAction?: AmdAction;

  @ApiPropertyOptional({ description: 'Maximum attempts per lead', default: 3 })
  @IsInt()
  @Min(1)
  @Max(10)
  @IsOptional()
  maxAttempts?: number;

  @ApiPropertyOptional({ description: 'Delay between retries in minutes', default: 30 })
  @IsInt()
  @Min(1)
  @IsOptional()
  retryDelayMinutes?: number;

  @ApiPropertyOptional({ description: 'Scheduled start time (ISO timestamp)' })
  @IsDateString()
  @IsOptional()
  scheduledAt?: string;
}

