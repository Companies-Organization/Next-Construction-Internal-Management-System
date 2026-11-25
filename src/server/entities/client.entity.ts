import { Column, Entity, Index, OneToMany, type Relation } from 'typeorm';
import {
  CLIENT_ORIGINS,
  CLIENT_STATUSES,
  CLIENT_TYPES,
  type ClientOrigin,
  type ClientStatus,
  type ClientType,
} from '@/lib/clients';
import { AuditedEntity } from './base.entity';
import { ClientPhone } from './client-phone.entity';

@Entity({ name: 'clients' })
@Index('IDX_clients_status', ['status'])
@Index('IDX_clients_location', ['countryCode', 'province', 'district', 'city'])
@Index('UQ_clients_passport', ['countryCode', 'passportNo'], {
  unique: true,
  where: '"passportNo" IS NOT NULL AND "deletedAt" IS NULL',
})
export class Client extends AuditedEntity {
  /** Business number, e.g. CLI-0001. From a DB sequence; never reused. */
  @Index('UQ_clients_client_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  clientNo: string;

  @Column({ type: 'enum', enum: CLIENT_TYPES, enumName: 'client_type' })
  clientType: ClientType;

  /** Required for COMPANY clients. */
  @Column({ type: 'varchar', length: 150, nullable: true })
  companyName: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  businessRegNo: string | null;

  /** The person (for a company: the contact person). */
  @Column({ type: 'varchar', length: 80 })
  firstName: string;

  @Column({ type: 'varchar', length: 80 })
  lastName: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  contactDesignation: string | null;

  @Column({ type: 'enum', enum: CLIENT_ORIGINS, enumName: 'client_origin' })
  origin: ClientOrigin;

  /** ISO 3166-1 alpha-2; 'LK' for local clients. */
  @Column({ type: 'char', length: 2 })
  countryCode: string;

  /** Sri Lankan NIC (local clients). */
  @Index('UQ_clients_nic', { unique: true, where: '"nic" IS NOT NULL AND "deletedAt" IS NULL' })
  @Column({ type: 'varchar', length: 12, nullable: true })
  nic: string | null;

  /** Passport number (foreign clients). Unique per country (see class index). */
  @Column({ type: 'varchar', length: 20, nullable: true })
  passportNo: string | null;

  @Column({ type: 'varchar', array: true, default: () => "'{}'" })
  emails: string[];

  @Column({ type: 'varchar', length: 255 })
  addressLine: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  city: string | null;

  /** Sri Lankan district/province; empty for foreign clients. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  district: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  province: string | null;

  @Column({ type: 'enum', enum: CLIENT_STATUSES, enumName: 'client_status', default: 'ACTIVE' })
  status: ClientStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @OneToMany(() => ClientPhone, (p) => p.client, { cascade: true })
  phones: Relation<ClientPhone>[];
}
