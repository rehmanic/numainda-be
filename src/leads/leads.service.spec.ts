import { Repository } from 'typeorm';
import { LeadsService } from './leads.service';
import { Lead, Campaign } from '../database/entities';

describe('LeadsService', () => {
  let service: LeadsService;
  let leadRepo: Partial<Record<keyof Repository<Lead>, jest.Mock>>;
  let campaignRepo: Partial<Record<keyof Repository<Campaign>, jest.Mock>>;

  beforeEach(() => {
    leadRepo = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((leads) => Promise.resolve(leads)),
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    campaignRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 'cmp-123', userId: 'user_123' }),
    };

    service = new LeadsService(
      leadRepo as unknown as Repository<Lead>,
      campaignRepo as unknown as Repository<Campaign>,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should add leads to a verified campaign', async () => {
    const leads = await service.addLeads('user_123', 'cmp-123', [
      { phoneNumber: '+1234567890', name: 'John Doe' },
    ]);

    expect(leads.length).toBe(1);
    expect(leads[0].phoneNumber).toBe('+1234567890');
    expect(leads[0].status).toBe('pending');
  });
});
