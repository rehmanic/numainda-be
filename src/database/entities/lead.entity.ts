import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { Campaign } from './campaign.entity.js';
import { CallLog } from './call-log.entity.js';

export type LeadStatus =
  | 'pending'
  | 'queued'
  | 'calling'
  | 'completed'
  | 'failed'
  | 'voicemail'
  | 'exhausted';

@Entity('leads')
@Index(['campaignId', 'status'])
export class Lead {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'campaign_id' })
  campaignId: string;

  @ManyToOne(() => Campaign, (campaign) => campaign.leads, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'campaign_id' })
  campaign: Campaign;

  @Column({ name: 'phone_number' })
  phoneNumber: string;

  @Column({ nullable: true })
  name?: string;

  @Column({ nullable: true })
  email?: string;

  @Column({ name: 'custom_data', type: 'jsonb', nullable: true })
  customData?: Record<string, any>;

  @Column({
    type: 'varchar',
    default: 'pending',
  })
  status: LeadStatus;

  @Column({ name: 'attempt_count', type: 'int', default: 0 })
  attemptCount: number;

  @Column({ name: 'last_attempt_at', type: 'timestamp', nullable: true })
  lastAttemptAt?: Date;

  @Column({ name: 'next_retry_at', type: 'timestamp', nullable: true })
  nextRetryAt?: Date;

  @OneToMany(() => CallLog, (callLog) => callLog.lead)
  callLogs: CallLog[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

