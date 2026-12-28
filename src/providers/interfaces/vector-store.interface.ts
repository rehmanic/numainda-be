export type VectorMetadataValue = string | number | boolean | string[];

export type VectorMetadata = Record<string, VectorMetadataValue>;

export interface VectorRecord {
  id: string;
  values: number[];
  metadata?: VectorMetadata;
}

export interface VectorSearchHit {
  id: string;
  score: number;
  metadata?: VectorMetadata;
}

export interface VectorStoreStats {
  ready: boolean;
  totalRecordCount: number;
  namespaces?: Record<string, number>;
}

export interface IVectorStore {
  readonly name: string;

  ensureReady(): Promise<void>;
  upsert(namespace: string, records: VectorRecord[]): Promise<void>;
  search(
    namespace: string,
    vector: number[],
    topK: number,
  ): Promise<VectorSearchHit[]>;
  delete(namespace: string, ids: string[]): Promise<void>;
  stats(namespace?: string): Promise<VectorStoreStats>;
}

export const VECTOR_STORE = 'VECTOR_STORE';
