import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type {
  IVectorStore,
  VectorMetadata,
  VectorRecord,
  VectorSearchHit,
  VectorStoreStats,
} from '../../interfaces/index.js';

@Injectable()
export class PgVectorStore implements IVectorStore {
  readonly name = 'pgvector';
  private readonly logger = new Logger(PgVectorStore.name);
  private readonly dimensions: number;
  private readyPromise: Promise<void> | null = null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
  ) {
    this.dimensions = Number(
      this.configService.get<string>('EMBEDDING_DIMENSIONS', '768'),
    );
  }

  async ensureReady(): Promise<void> {
    if (!this.readyPromise) {
      this.readyPromise = this.initialize();
    }
    await this.readyPromise;
  }

  async upsert(namespace: string, records: VectorRecord[]): Promise<void> {
    await this.ensureReady();
    if (records.length === 0) {
      return;
    }

    for (const record of records) {
      await this.dataSource.query(
        `
          INSERT INTO vector_records (id, namespace, embedding, metadata)
          VALUES ($1, $2, $3::vector, $4::jsonb)
          ON CONFLICT (namespace, id)
          DO UPDATE SET embedding = EXCLUDED.embedding, metadata = EXCLUDED.metadata
        `,
        [
          record.id,
          namespace,
          this.toVectorLiteral(record.values),
          JSON.stringify(record.metadata ?? {}),
        ],
      );
    }
  }

  async search(
    namespace: string,
    vector: number[],
    topK: number,
  ): Promise<VectorSearchHit[]> {
    await this.ensureReady();
    const rows: Array<{
      id: string;
      score: string | number;
      metadata: VectorMetadata | null;
    }> = await this.dataSource.query(
      `
        SELECT id, metadata, 1 - (embedding <=> $1::vector) AS score
        FROM vector_records
        WHERE namespace = $2
        ORDER BY embedding <=> $1::vector
        LIMIT $3
      `,
      [this.toVectorLiteral(vector), namespace, topK],
    );

    return rows.map((row) => ({
      id: row.id,
      score: Number(row.score),
      metadata: row.metadata ?? undefined,
    }));
  }

  async delete(namespace: string, ids: string[]): Promise<void> {
    await this.ensureReady();
    if (ids.length === 0) {
      return;
    }

    await this.dataSource.query(
      `DELETE FROM vector_records WHERE namespace = $1 AND id = ANY($2::text[])`,
      [namespace, ids],
    );
  }

  async stats(namespace?: string): Promise<VectorStoreStats> {
    await this.ensureReady();
    const rows: Array<{ namespace: string; count: string }> =
      await this.dataSource.query(
        `
          SELECT namespace, COUNT(*)::text AS count
          FROM vector_records
          GROUP BY namespace
        `,
      );

    const namespaces = Object.fromEntries(
      rows.map((row) => [row.namespace, Number(row.count)]),
    );

    return {
      ready: true,
      totalRecordCount: namespace
        ? (namespaces[namespace] ?? 0)
        : rows.reduce((sum, row) => sum + Number(row.count), 0),
      namespaces,
    };
  }

  private async initialize(): Promise<void> {
    try {
      await this.dataSource.query(`CREATE EXTENSION IF NOT EXISTS vector`);
    } catch (error) {
      throw new Error(
        `pgvector extension is not available: ${(error as Error).message}`,
      );
    }

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS vector_records (
        id TEXT NOT NULL,
        namespace TEXT NOT NULL,
        embedding vector(${this.dimensions}) NOT NULL,
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        PRIMARY KEY (namespace, id)
      )
    `);

    await this.dataSource.query(`
      CREATE INDEX IF NOT EXISTS vector_records_embedding_idx
      ON vector_records
      USING hnsw (embedding vector_cosine_ops)
    `);

    this.logger.log(`pgvector store ready (${this.dimensions}d)`);
  }

  private toVectorLiteral(values: number[]): string {
    if (values.length !== this.dimensions) {
      throw new Error(
        `Vector has ${values.length} dimensions, expected ${this.dimensions}`,
      );
    }
    return `[${values.join(',')}]`;
  }
}
