import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ClerkAuthGuard, CurrentUser } from '../auth/index.js';
import { KnowledgeDocument } from '../database/entities/index.js';
import { CreateKnowledgeDocumentDto } from './dto/create-knowledge-document.dto.js';
import { SearchKnowledgeDto } from './dto/search-knowledge.dto.js';
import { KnowledgeService } from './knowledge.service.js';

@ApiTags('knowledge')
@ApiBearerAuth()
@UseGuards(ClerkAuthGuard)
@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @Get('status')
  @ApiOperation({ summary: 'Get vector store and embedding status' })
  getStatus(@CurrentUser('userId') userId: string) {
    return this.knowledgeService.getStatus(userId);
  }

  @Get('documents')
  @ApiOperation({ summary: 'List knowledge documents for the current user' })
  @ApiResponse({ status: 200, type: [KnowledgeDocument] })
  listDocuments(
    @CurrentUser('userId') userId: string,
  ): Promise<KnowledgeDocument[]> {
    return this.knowledgeService.listDocuments(userId);
  }

  @Post('documents')
  @ApiOperation({ summary: 'Embed and store a knowledge document' })
  @ApiResponse({ status: 201, type: KnowledgeDocument })
  addDocument(
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateKnowledgeDocumentDto,
  ): Promise<KnowledgeDocument> {
    return this.knowledgeService.addDocument(userId, dto);
  }

  @Post('search')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Search knowledge documents by meaning' })
  search(
    @CurrentUser('userId') userId: string,
    @Body() dto: SearchKnowledgeDto,
  ) {
    return this.knowledgeService.search(userId, dto.query, dto.topK ?? 5);
  }

  @Delete('documents/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a knowledge document and its vector' })
  async deleteDocument(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ): Promise<void> {
    await this.knowledgeService.deleteDocument(userId, id);
  }
}
