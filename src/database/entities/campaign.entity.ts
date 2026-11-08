import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Lead } from './lead.entity.js';
import { CallLog } from './call-log.entity.js';

export type CampaignStatus =
  | 'draft'
  | 'scheduled'
  | 'active'
  | 'paused'
  | 'completed';

export type PipelineMode = 'separated' | 'multimodal';
export type AmdAction = 'hangup' | 'voicemail';

@Entity('campaigns')
export class Campaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'org_id', nullable: true })
  orgId?: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({
    type: 'varchar',
    default: 'draft',
  })
  status: CampaignStatus;

  @Column({ name: 'system_prompt', type: 'text' })
  systemPrompt: string;

  @Column({ name: 'variables_schema', type: 'jsonb', nullable: true })
  variablesSchema?: string[];

  @Column({ name: 'call_control_provider', default: 'telnyx' })
  callControlProvider: string;

  @Column({ name: 'stt_provider', default: 'deepgram' })
  sttProvider: string;

  @Column({ name: 'llm_provider', default: 'gemini' })
  llmProvider: string;

  @Column({ name: 'llm_model', default: 'gemini-2.5-flash' })
  llmModel: string;

  @Column({ name: 'tts_provider', default: 'deepgram' })
  ttsProvider: string;

  @Column({ name: 'voice_id', default: 'aura-asteria-en' })
  voiceId: string;

  @Column({ name: 'voice_settings', type: 'jsonb', nullable: true })
  voiceSettings?: Record<string, any>;

  @Column({
    name: 'pipeline_mode',
    type: 'varchar',
    default: 'separated',
  })
  pipelineMode: PipelineMode;

  @Column({ type: 'int', default: 1 })
  concurrency: number;

  @Column({ name: 'caller_id' })
  callerId: string;

  @Column({ name: 'transfer_number', nullable: true })
  transferNumber?: string;

  @Column({ name: 'amd_enabled', default: true })
  amdEnabled: boolean;

  @Column({
    name: 'amd_action',
    type: 'varchar',
    default: 'hangup',
  })
  amdAction: AmdAction;

  @Column({ name: 'max_attempts', type: 'int', default: 3 })
  maxAttempts: number;

  @Column({ name: 'retry_delay_minutes', type: 'int', default: 30 })
  retryDelayMinutes: number;

  @Column({ name: 'scheduled_at', type: 'timestamp', nullable: true })
  scheduledAt?: Date;

  @OneToMany(() => Lead, (lead) => lead.campaign, { cascade: true })
  leads: Lead[];

  @OneToMany(() => CallLog, (callLog) => callLog.campaign)
  callLogs: CallLog[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

