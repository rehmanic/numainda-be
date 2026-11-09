import { Repository } from 'typeorm';
import { CampaignsService } from './campaigns.service';
import { Campaign, Lead } from '../database/entities';

describe('CampaignsService', () => {
  let service: CampaignsService;
  let repo: Partial<Record<keyof Repository<Campaign>, jest.Mock>>;
  let leadRepo: Partial<Record<keyof Repository<Lead>, jest.Mock>>;

  beforeEach(() => {
    repo = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((campaign) =>
        Promise.resolve({ id: 'cmp-123', ...campaign }),
      ),
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    leadRepo = {
      count: jest.fn().mockResolvedValue(1),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    service = new CampaignsService(
      repo as unknown as Repository<Campaign>,
      leadRepo as unknown as Repository<Lead>,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should create a campaign scoped to userId', async () => {
    const result = await service.create('user_123', {
      name: 'Test Campaign',
      systemPrompt: 'You are an agent.',
      callerId: '+1234567890',
    });

    expect(result).toHaveProperty('id', 'cmp-123');
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Test Campaign',
        userId: 'user_123',
      }),
    );
  });

  it('should launch a campaign by setting status to active', async () => {
    repo.findOne!.mockResolvedValue({
      id: 'cmp-123',
      userId: 'user_123',
      status: 'draft',
    });

    const result = await service.launch('user_123', 'cmp-123');
    expect(result.status).toBe('active');
  });
});
