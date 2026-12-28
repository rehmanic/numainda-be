import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import type {
  EmbeddingTask,
  IEmbeddingProvider,
} from '../../interfaces/index.js';

@Injectable()
export class GeminiEmbeddingService implements IEmbeddingProvider {
  readonly name = 'gemini';
  readonly dimensions: number;
  private readonly model: string;
  private readonly logger = new Logger(GeminiEmbeddingService.name);
  private readonly client: GoogleGenAI;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.getOrThrow<string>('GEMINI_API_KEY');
    this.client = new GoogleGenAI({ apiKey });
    this.model = this.configService.get<string>(
      'EMBEDDING_MODEL',
      'gemini-embedding-2',
    );
    this.dimensions = Number(
      this.configService.get<string>('EMBEDDING_DIMENSIONS', '768'),
    );
    this.logger.log(
      `Gemini embedding provider initialised (${this.model}, ${this.dimensions}d)`,
    );
  }

  async embed(text: string, task: EmbeddingTask = 'document'): Promise<number[]> {
    const [vector] = await this.embedMany([text], task);
    return vector;
  }

  async embedMany(
    texts: string[],
    _task: EmbeddingTask = 'document',
  ): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const response = await this.client.models.embedContent({
      model: this.model,
      contents: texts,
      config: {
        outputDimensionality: this.dimensions,
      },
    });

    const embeddings = response.embeddings ?? [];
    if (embeddings.length !== texts.length) {
      throw new Error(
        `Embedding provider returned ${embeddings.length} vectors for ${texts.length} inputs`,
      );
    }

    return embeddings.map((embedding, index) => {
      const values = embedding.values ?? [];
      if (values.length !== this.dimensions) {
        throw new Error(
          `Embedding ${index} has ${values.length} dimensions, expected ${this.dimensions}`,
        );
      }
      return values;
    });
  }
}
