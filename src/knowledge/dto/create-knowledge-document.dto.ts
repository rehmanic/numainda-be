import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateKnowledgeDocumentDto {
  @ApiProperty({ example: 'Refund policy' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiProperty({
    example: 'Customers can request a refund within 14 days of purchase.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(8000)
  content: string;
}
