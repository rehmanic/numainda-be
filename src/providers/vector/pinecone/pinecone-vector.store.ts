import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pinecone } from '@pinecone-database/pinecone';
import type {
  IVectorStore,
  VectorRecord,
  VectorSearchHit,
  VectorStoreStats,
} from '../../interfaces/index.js';

@Injectable()
export class PineconeVectorStore implements IVectorStore {
  readonly name = 'pinecone';
  private readonly logger = new Logger(PineconeVectorStore.name);
  private readonly client: Pinecone | null;
  private readonly indexName: string;
  private readonly dimensions: number;
  private readonly cloud: 'aws' | 'gcp' | 'azure';
  private readonly region: string;
  private indexHost: string | null = null;
  private readyPromise: Promise<void> | null = null;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('PINECONE_API_KEY');
    this.client = apiKey ? new Pinecone({ apiKey }) : null;
    this.indexName = this.configService.get<string>(
      'PINECONE_INDEX',
      'numainda-kb',
    );
    this.dimensions = Number(
      this.configService.get<string>('EMBEDDING_DIMENSIONS', '768'),
    );
    this.cloud = this.configService.get<'aws' | 'gcp' | 'azure'>(
      'PINECONE_CLOUD',
      'aws',
    );
    this.region = this.configService.get<string>(
      'PINECONE_REGION',
      'us-east-1',
    );
  }

  async ensureReady(): Promise<void> {
    if (!this.readyPromise) {
      this.readyPromise = this.initialize();
    }
    await this.readyPromise;
  }

  async upsert(namespace: string, records: VectorRecord[]): Promise<void> {
    if (records.length === 0) {
      return;
    }

    const index = await this.getIndex();
    await index.upsert({
      namespace,
      records: records.map((record) => ({
        id: record.id,
        values: record.values,
        metadata: record.metadata,
      })),
    });
  }

  async search(
    namespace: string,
    vector: number[],
    topK: number,
  ): Promise<VectorSearchHit[]> {
    const index = await this.getIndex();
    const response = await index.query({
      namespace,
      vector,
      topK,
      includeMetadata: true,
    });

    return (response.matches ?? []).map((match) => ({
      id: match.id,
      score: match.score ?? 0,
      metadata: match.metadata as VectorSearchHit['metadata'],
    }));
  }

  async delete(namespace: string, ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    const index = await this.getIndex();
    await index.deleteMany({ namespace, ids });
  }

  async stats(namespace?: string): Promise<VectorStoreStats> {
    const index = await this.getIndex();
    const description = await index.describeIndexStats();
    const namespaces = Object.fromEntries(
      Object.entries(description.namespaces ?? {}).map(([name, summary]) => [
        name,
        summary.recordCount ?? 0,
      ]),
    );

    return {
      ready: true,
      totalRecordCount: namespace
        ? (namespaces[namespace] ?? 0)
        : (description.totalRecordCount ?? 0),
      namespaces,
    };
  }

  private async initialize(): Promise<void> {
    const client = this.requireClient();
    const listed = await client.indexes.list();
    const existing = listed.indexes?.find((index) => index.name === this.indexName);

    if (!existing) {
      this.logger.log(
        `Creating Pinecone index ${this.indexName} (${this.dimensions}d, ${this.cloud}/${this.region})`,
      );
      const created = await client.indexes.create({
        name: this.indexName,
        schema: {
          fields: {
            _values: {
              type: 'dense_vector',
              dimension: this.dimensions,
              metric: 'cosine',
            },
          },
        },
        deployment: {
          deploymentType: 'managed',
          cloud: this.cloud,
          region: this.region,
        },
        waitUntilReady: true,
        suppressConflicts: true,
      });

      this.indexHost = created?.host ?? null;
    }

    const described = await client.indexes.describe(this.indexName);
    const field = described.schema?.fields?._values;
    const dimension =
      field && 'dimension' in field ? Number(field.dimension) : described.dimension;

    if (dimension && dimension !== this.dimensions) {
      throw new Error(
        `Pinecone index ${this.indexName} has dimension ${dimension}, expected ${this.dimensions}`,
      );
    }

    if (!described.status?.ready) {
      throw new Error(`Pinecone index ${this.indexName} is not ready`);
    }

    this.indexHost = described.host ?? this.indexHost;
    this.logger.log(`Pinecone vector store ready (${this.indexName})`);
  }

  private async getIndex() {
    await this.ensureReady();
    const client = this.requireClient();
    if (this.indexHost) {
      return client.index({ host: this.indexHost });
    }
    return client.index({ name: this.indexName });
  }

  private requireClient(): Pinecone {
    if (!this.client) {
      throw new Error('PINECONE_API_KEY is not set');
    }
    return this.client;
  }
}
