import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { PHONE_LABELS, type PhoneLabel } from '@/lib/phone';
import { Client } from './client.entity';

@Entity({ name: 'client_phones' })
export class ClientPhone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_client_phones_client')
  @Column({ type: 'uuid' })
  clientId: string;

  @ManyToOne(() => Client, (c) => c.phones, { onDelete: 'CASCADE', orphanedRowAction: 'delete' })
  @JoinColumn({ name: 'clientId' })
  client: Relation<Client>;

  /** E.164, e.g. +94771234567 or +442079460958 */
  @Index('IDX_client_phones_number')
  @Column({ type: 'varchar', length: 20 })
  number: string;

  @Column({ type: 'enum', enum: PHONE_LABELS, enumName: 'phone_label' })
  label: PhoneLabel;

  @Column({ type: 'boolean', default: false })
  isPrimary: boolean;

  @Column({ type: 'integer', default: 0 })
  sortOrder: number;
}
