import { IsString, IsOptional, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateInboundConfigDto {
  @ApiPropertyOptional({
    description: 'Initial greeting spoken immediately when an inbound call connects',
    example: 'Hello! Thank you for calling Numainda. How can I assist you today?',
  })
  @IsString()
  @IsOptional()
  greeting?: string;

  @ApiPropertyOptional({
    description: 'System prompt instructions defining company knowledge and persona',
  })
  @IsString()
  @IsOptional()
  systemPrompt?: string;

  @ApiPropertyOptional({
    description: 'TTS Voice ID from Deepgram Aura',
    example: 'aura-asteria-en',
  })
  @IsString()
  @IsOptional()
  voiceId?: string;

  @ApiPropertyOptional({
    description: 'LLM model ID from Google Gemini',
    example: 'gemini-3.5-flash',
  })
  @IsString()
  @IsOptional()
  llmModel?: string;

  @ApiPropertyOptional({
    description: 'Backup mobile/phone number if human agent is unavailable or away',
    example: '+923255886433',
  })
  @IsString()
  @IsOptional()
  fallbackPhoneNumber?: string;

  @ApiPropertyOptional({
    description: 'Whether human agents are currently online/available to take over',
    example: true,
  })
  @IsBoolean()
  @IsOptional()
  isAgentAvailable?: boolean;
}

