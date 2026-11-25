import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { SITE_STATUSES, type SiteStatus } from '@/lib/sites';
import { AuditedEntity } from './base.entity';
import { Client } from './client.entity';
import { ContractType } from './contract-type.entity';
import { Employee } from './employee.entity';
import { SitePaymentStage } from './site-payment-stage.entity';
import { SiteWorkType } from './site-work-type.entity';

/** A project location where we work. Workers, machines, materials and money all link here. */
@Check('CHK_sites_money', `"contractValue" >= 0 AND ("budget" IS NULL OR "budget" >= 0)`)
@Entity({ name: 'sites' })
@Index('IDX_sites_status', ['status'])
@Index('IDX_sites_location', ['province', 'district', 'city'])
export class Site extends AuditedEntity {
  /** Business number, e.g. SITE-0001. From a DB sequence; never reused. */
  @Index('UQ_sites_site_no', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  siteNo: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Index('IDX_sites_client')
  @Column({ type: 'uuid' })
  clientId: string;

  @ManyToOne(() => Client, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'clientId' })
  client: Relation<Client>;

  @Column({ type: 'uuid' })
  workTypeId: string;

  @ManyToOne(() => SiteWorkType, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'workTypeId' })
  workType: Relation<SiteWorkType>;

  @Column({ type: 'uuid' })
  contractTypeId: string;

  @ManyToOne(() => ContractType, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'contractTypeId' })
  contractType: Relation<ContractType>;

  @Column({ type: 'enum', enum: SITE_STATUSES, enumName: 'site_status', default: 'NOT_STARTED' })
  status: SiteStatus;

  @Index('IDX_sites_supervisor')
  @Column({ type: 'uuid', nullable: true })
  supervisorId: string | null;

  @ManyToOne(() => Employee, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'supervisorId' })
  supervisor: Relation<Employee> | null;

  @Column({ type: 'varchar', length: 255 })
  addressLine: string;

  @Column({ type: 'varchar', length: 80 })
  city: string;

  @Column({ type: 'varchar', length: 40 })
  district: string;

  @Column({ type: 'varchar', length: 40 })
  province: string;

  /** Google Maps link for the site. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  mapUrl: string | null;

  @Column({ type: 'date', nullable: true })
  startDate: string | null;

  @Column({ type: 'date', nullable: true })
  expectedEndDate: string | null;

  @Column({ type: 'date', nullable: true })
  actualEndDate: string | null;

  /** What the client pays us under the contract (LKR). Extra work is added as variations. */
  @Column({ type: 'numeric', precision: 14, scale: 2 })
  contractValue: string;

  /** Our planned cost (LKR). */
  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  budget: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'uuid', array: true, default: () => "'{}'" })
  photoFileIds: string[];

  @OneToMany(() => SitePaymentStage, (s) => s.site, { cascade: true })
  stages: Relation<SitePaymentStage>[];
}
