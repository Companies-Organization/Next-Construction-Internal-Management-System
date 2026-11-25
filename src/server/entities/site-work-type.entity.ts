import { Entity, Index } from 'typeorm';
import { LookupEntity } from './lookup.base';

/** What we build on a site: new construction, extension, renovation… Editable list. */
@Entity({ name: 'site_work_types' })
@Index('UQ_site_work_types_name', ['name'], { unique: true, where: '"deletedAt" IS NULL' })
export class SiteWorkType extends LookupEntity {}
