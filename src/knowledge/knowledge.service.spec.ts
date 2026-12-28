import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { KnowledgeService } from './knowledge.service';
import { KnowledgeDocument } from '../database/entities';
import type {
  IEmbeddingProvider,
  IVectorStore,
} from '../providers/interfaces';

describe('KnowledgeService', () => {
  let service: KnowledgeService;
  let documents: Partial<Record<keyof Repository<KnowledgeDocument>, jest.Mock>>;
  let embeddings: jest.Mocked<IEmbeddingProvider>;
  let vectorStore: jest.Mocked<IVectorStore>;

  beforeEach(() => {
    documents = {
      count: jest.fn().mockResolvedValue(1),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation(async (doc) => ({
        id: 'doc-1',
        createdAt: new Date(),
        updatedAt: new Date(),
        ...doc,
      })),
      findOne: jest.fn(),
      remove: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(),
    };

    embeddings = {
      name: 'gemini',
      dimensions: 768,
      embed: jest.fn().mockResolvedValue(Array(768).fill(0.1)),
      embedMany: jest.fn(),
    };

    vectorStore = {
      name: 'pinecone',
      ensureReady: jest.fn().mockResolvedValue(undefined),
      upsert: jest.fn().mockResolvedValue(undefined),
      search: jest.fn().mockResolvedValue([]),
      delete: jest.fn().mockResolvedValue(undefined),
      stats: jest.fn().mockResolvedValue({
        ready: true,
        totalRecordCount: 1,
      }),
    };

    service = new KnowledgeService(
      documents as unknown as Repository<KnowledgeDocument>,
      embeddings,
      vectorStore,
    );
  });

  it('returns provider status for the current user', async () => {
    await expect(service.getStatus('user_1')).resolves.toEqual({
      vectorStore: 'pinecone',
      embeddingProvider: 'gemini',
      embeddingDimensions: 768,
      documentCount: 1,
      vectorCount: 1,
      ready: true,
    });
  });

  it('embeds and upserts a new document', async () => {
    const saved = await service.addDocument('user_1', {
      title: 'Refunds',
      content: 'Refunds are available for 14 days.',
    });

    expect(saved.id).toBe('doc-1');
    expect(embeddings.embed).toHaveBeenCalled();
    expect(vectorStore.upsert).toHaveBeenCalledWith(
      'user_1',
      expect.arrayContaining([
        expect.objectContaining({ id: 'doc-1' }),
      ]),
    );
  });

  it('throws when deleting a missing document', async () => {
    documents.findOne!.mockResolvedValue(null);
    await expect(service.deleteDocument('user_1', 'missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
