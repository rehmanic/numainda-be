import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, IsEmail, IsObject } from 'class-validator';

export class CreateLeadDto {
  @ApiProperty({ description: 'Phone number in E.164 format', example: '+12025550143' })
  @IsString()
  @IsNotEmpty()
  phoneNumber: string;

  @ApiPropertyOptional({ description: 'Contact full name', example: 'Alex Smith' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ description: 'Contact email address' })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({
    description: 'Custom key-value variables used in prompt replacement',
    example: { company: 'Acme Corp', role: 'CTO' },
  })
  @IsObject()
  @IsOptional()
  customData?: Record<string, any>;
}

