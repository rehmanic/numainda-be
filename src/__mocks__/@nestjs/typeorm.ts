import { Inject } from '@nestjs/common';

export const getRepositoryToken = (entity: any) =>
  typeof entity === 'string' ? entity : `${entity.name || 'Entity'}Repository`;

export const InjectRepository = (entity: any) => Inject(getRepositoryToken(entity));

export class TypeOrmModule {
  static forRootAsync() {
    return { module: TypeOrmModule };
  }
  static forFeature() {
    return { module: TypeOrmModule };
  }
}

