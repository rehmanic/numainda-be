import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, IsObject } from 'class-validator';

export class QuickDialDto {
  @ApiProperty({ description: 'Destination phone number (E.164)', example: '+12025550143' })
  @IsString()
  @IsNotEmpty()
  phoneNumber: string;

  @ApiProperty({
    description: 'System prompt instructions for the agent',
    example: 'You are calling to verify customer satisfaction with recent purchase.',
  })
  @IsString()
  @IsNotEmpty()
  systemPrompt: string;

  @ApiPropertyOptional({ description: 'Caller ID (E.164)', example: '+18005550199' })
  @IsString()
  @IsOptional()
  callerId?: string;

  @ApiPropertyOptional({ description: 'TTS Voice ID', default: 'aura-asteria-en' })
  @IsString()
  @IsOptional()
  voiceId?: string;

  @ApiPropertyOptional({ description: 'LLM Model', default: 'gemini-2.5-flash' })
  @IsString()
  @IsOptional()
  llmModel?: string;

  @ApiPropertyOptional({ description: 'Lead contact name', example: 'Alex Smith' })
  @IsString()
  @IsOptional()
  leadName?: string;

  @ApiPropertyOptional({ description: 'Custom variables for prompt interpolation' })
  @IsObject()
  @IsOptional()
  customData?: Record<string, any>;
}

