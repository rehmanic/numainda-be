export type EmbeddingTask = 'document' | 'query';

export interface IEmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;

  embed(text: string, task?: EmbeddingTask): Promise<number[]>;
  embedMany(texts: string[], task?: EmbeddingTask): Promise<number[][]>;
}

export const EMBEDDING_PROVIDER = 'EMBEDDING_PROVIDER';
