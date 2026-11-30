import 'server-only';
import type { DataSource, EntityManager } from 'typeorm';
import type { Letterhead } from '@/lib/documents';
import { t } from '@/lib/strings/en';
import type { CompanyProfileData } from '@/lib/validation/document';
import { AppError } from '@/server/auth/errors';
import { CompanyProfile } from '@/server/entities';
import { diff, recordAudit, sanitize } from './audit.service';
import { isUniqueViolation } from './db-errors';
import { assertFilesExist } from './file.service';
import type { Actor } from './types';

/** The letterhead as the form and the PDF see it (no entity row leaves the service). */
export interface CompanyProfileDto extends Letterhead {
  defaultTerms: string | null;
  logoFileId: string | null;
}

const toDto = (p: CompanyProfile): CompanyProfileDto => ({
  name: p.name,
  addressLine: p.addressLine,
  phones: p.phones,
  email: p.email,
  website: p.website,
  vatNo: p.vatNo,
  bankDetails: p.bankDetails,
  defaultTerms: p.defaultTerms,
  footer: p.footer,
  logoFileId: p.logoFileId,
});

export async function getCompanyProfile(
  db: DataSource | EntityManager,
): Promise<CompanyProfileDto | null> {
  const p = await db.getRepository(CompanyProfile).findOne({ where: {} });
  return p ? toDto(p) : null;
}

/** What a draft or a new document prints before the company fills the letterhead in. */
export const FALLBACK_LETTERHEAD: CompanyProfileDto = {
  name: t.app.name,
  addressLine: null,
  phones: [],
  email: null,
  website: null,
  vatNo: null,
  bankDetails: null,
  defaultTerms: null,
  footer: null,
  logoFileId: null,
};

/** The part of the profile copied into a document when it is issued. */
export const toLetterhead = (p: CompanyProfileDto): Letterhead => ({
  name: p.name,
  addressLine: p.addressLine,
  phones: p.phones,
  email: p.email,
  website: p.website,
  vatNo: p.vatNo,
  bankDetails: p.bankDetails,
  footer: p.footer,
});

export async function saveCompanyProfile(
  ds: DataSource,
  input: CompanyProfileData,
  actor: Actor,
): Promise<void> {
  await assertFilesExist(ds, [
    { id: input.logoFileId, purpose: 'LETTERHEAD_LOGO', field: 'logoFileId' },
  ]);
  const values = {
    name: input.name,
    addressLine: input.addressLine,
    phones: input.phones.map((p) => p.number),
    email: input.email,
    website: input.website,
    vatNo: input.vatNo,
    bankDetails: input.bankDetails,
    defaultTerms: input.defaultTerms,
    footer: input.footer,
    logoFileId: input.logoFileId,
  };
  try {
    await ds.transaction(async (em) => {
      const repo = em.getRepository(CompanyProfile);
      await em.query(`SELECT id FROM company_profile FOR UPDATE`);
      const current = await repo.findOne({ where: {} });
      if (!current) {
        const created = await repo.save(
          repo.create({ ...values, singleton: true, createdBy: actor.id, updatedBy: actor.id }),
        );
        await recordAudit(em, actor, {
          entityType: 'CompanyProfile',
          entityId: created.id,
          action: 'CREATE',
          newValue: sanitize(values),
        });
        return;
      }
      const changes = diff(current, values);
      await repo.update(current.id, { ...values, updatedBy: actor.id });
      if (changes)
        await recordAudit(em, actor, {
          entityType: 'CompanyProfile',
          entityId: current.id,
          action: 'UPDATE',
          ...changes,
        });
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError(t.common.genericError);
    throw err;
  }
}
