import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KnowledgeDocument } from '../database/entities/index.js';
import {
  EMBEDDING_PROVIDER,
  VECTOR_STORE,
} from '../providers/interfaces/index.js';
import type {
  IEmbeddingProvider,
  IVectorStore,
} from '../providers/interfaces/index.js';
import { CreateKnowledgeDocumentDto } from './dto/create-knowledge-document.dto.js';

@Injectable()
export class KnowledgeService {
  constructor(
    @InjectRepository(KnowledgeDocument)
    private readonly documents: Repository<KnowledgeDocument>,
    @Inject(EMBEDDING_PROVIDER)
    private readonly embeddings: IEmbeddingProvider,
    @Inject(VECTOR_STORE)
    private readonly vectorStore: IVectorStore,
  ) {}

  async getStatus(userId: string) {
    await this.vectorStore.ensureReady();
    const [documentCount, stats] = await Promise.all([
      this.documents.count({ where: { userId } }),
      this.vectorStore.stats(userId),
    ]);

    return {
      vectorStore: this.vectorStore.name,
      embeddingProvider: this.embeddings.name,
      embeddingDimensions: this.embeddings.dimensions,
      documentCount,
      vectorCount: stats.totalRecordCount,
      ready: stats.ready,
    };
  }

  async listDocuments(userId: string): Promise<KnowledgeDocument[]> {
    return this.documents.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async addDocument(
    userId: string,
    dto: CreateKnowledgeDocumentDto,
  ): Promise<KnowledgeDocument> {
    await this.vectorStore.ensureReady();

    const document = this.documents.create({
      userId,
      title: dto.title.trim(),
      content: dto.content.trim(),
    });
    const saved = await this.documents.save(document);

    try {
      const values = await this.embeddings.embed(
        `${saved.title}\n\n${saved.content}`,
        'document',
      );
      await this.vectorStore.upsert(userId, [
        {
          id: saved.id,
          values,
          metadata: {
            title: saved.title,
            preview: saved.content.slice(0, 280),
          },
        },
      ]);
    } catch (error) {
      await this.documents.remove(saved);
      throw error;
    }

    return saved;
  }

  async search(userId: string, query: string, topK = 5) {
    await this.vectorStore.ensureReady();
    const vector = await this.embeddings.embed(query.trim(), 'query');
    const hits = await this.vectorStore.search(userId, vector, topK);
    const ids = hits.map((hit) => hit.id);

    const documents = ids.length
      ? await this.documents
          .createQueryBuilder('document')
          .where('document.user_id = :userId', { userId })
          .andWhere('document.id IN (:...ids)', { ids })
          .getMany()
      : [];

    const byId = new Map(documents.map((document) => [document.id, document]));

    return hits
      .map((hit) => {
        const document = byId.get(hit.id);
        if (!document) {
          return null;
        }
        return {
          id: document.id,
          title: document.title,
          content: document.content,
          score: hit.score,
        };
      })
      .filter((result): result is NonNullable<typeof result> => result !== null);
  }

  async deleteDocument(userId: string, id: string): Promise<void> {
    const document = await this.documents.findOne({ where: { id, userId } });
    if (!document) {
      throw new NotFoundException('Knowledge document not found');
    }

    await this.vectorStore.ensureReady();
    await this.vectorStore.delete(userId, [id]);
    await this.documents.remove(document);
  }
}
