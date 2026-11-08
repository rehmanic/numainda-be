import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('inbound_configs')
export class InboundConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', unique: true })
  @Index()
  userId: string;

  @Column({
    type: 'text',
    default: 'Hello! Thank you for calling Numainda. How can I assist you today?',
  })
  greeting: string;

  @Column({
    type: 'text',
    name: 'system_prompt',
    default:
      'You are a professional, helpful, and concise AI phone assistant for Numainda. Your goal is to assist callers with their inquiries, answer questions politely, and connect them to a human representative when requested. If the caller asks to speak to a person or human, politely let them know you are transferring them and emit [TRANSFER].',
  })
  systemPrompt: string;

  @Column({ name: 'voice_id', default: 'aura-asteria-en' })
  voiceId: string;

  @Column({ name: 'llm_model', default: 'gemini-2.5-flash' })
  llmModel: string;

  @Column({
    name: 'fallback_phone_number',
    default: '+923255886433',
  })
  fallbackPhoneNumber: string;

  @Column({ name: 'is_agent_available', default: true })
  isAgentAvailable: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

