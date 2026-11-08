import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Campaign } from './campaign.entity.js';
import { Lead } from './lead.entity.js';

export type CallLogStatus =
  | 'initiated'
  | 'ringing'
  | 'answered'
  | 'completed'
  | 'no_answer'
  | 'busy'
  | 'voicemail'
  | 'failed';

export type AmdResult = 'human' | 'machine' | 'unknown';

@Entity('call_logs')
@Index(['campaignId'])
@Index(['leadId'])
@Index(['userId'])
export class CallLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'campaign_id', nullable: true })
  campaignId?: string;

  @ManyToOne(() => Campaign, (campaign) => campaign.callLogs, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'campaign_id' })
  campaign?: Campaign;

  @Column({ name: 'lead_id', nullable: true })
  leadId?: string;

  @ManyToOne(() => Lead, (lead) => lead.callLogs, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'lead_id' })
  lead?: Lead;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'call_sid' })
  @Index({ unique: true })
  callSid: string;

  @Column({
    type: 'varchar',
    default: 'outbound',
  })
  direction: 'inbound' | 'outbound';

  @Column({
    type: 'varchar',
    default: 'initiated',
  })
  status: CallLogStatus;

  @Column({ name: 'started_at', type: 'timestamp' })
  startedAt: Date;

  @Column({ name: 'answered_at', type: 'timestamp', nullable: true })
  answeredAt?: Date;

  @Column({ name: 'ended_at', type: 'timestamp', nullable: true })
  endedAt?: Date;

  @Column({ name: 'duration_seconds', type: 'int', default: 0 })
  durationSeconds: number;

  @Column({ name: 'recording_url', type: 'text', nullable: true })
  recordingUrl?: string;

  @Column({ type: 'text', nullable: true })
  transcript?: string;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  cost?: number;

  @Column({
    name: 'amd_result',
    type: 'varchar',
    nullable: true,
  })
  amdResult?: AmdResult;

  @Column({ name: 'voicemail_delivered', default: false })
  voicemailDelivered: boolean;

  @Column({ name: 'transferred_to', nullable: true })
  transferredTo?: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

