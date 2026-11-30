import 'server-only';
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { fileTypeKind, PURPOSE_RULES, type FilePurpose } from '@/lib/files';
import { t } from '@/lib/strings/en';
import { AppError } from '@/server/auth/errors';
import { StoredFile } from '@/server/entities';
import { MissingFileError, type StorageDriver } from '@/server/storage/storage';
import { sniffMime } from '@/server/storage/sniff';
import type { Actor } from './types';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/** Keeps a display-only name: no paths, no control chars, limited length. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base.replace(/[^\w.\- ()]+/g, '_').trim();
  return (cleaned || 'file').slice(0, 200);
}

export interface UploadedFileInfo {
  id: string;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
}

export async function saveUpload(
  ds: DataSource,
  store: StorageDriver,
  input: { purpose: FilePurpose; name: string; bytes: Buffer },
  actor: Actor,
): Promise<UploadedFileInfo> {
  const rules = PURPOSE_RULES[input.purpose];
  if (input.bytes.length === 0) throw new AppError('The file is empty.');
  if (input.bytes.length > rules.maxBytes) {
    throw new AppError(
      `The file is too large (max ${Math.round(rules.maxBytes / 1024 / 1024)} MB).`,
    );
  }
  const mime = sniffMime(input.bytes);
  if (!mime || !rules.mimes.includes(mime)) {
    const kind = fileTypeKind(rules.mimes);
    throw new AppError(
      kind === 'pdf' ? t.files.typePdf : kind === 'jpgPng' ? t.files.typeJpgPng : t.files.typeImage,
    );
  }

  const now = new Date();
  const key = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${EXT[mime]}`;
  await store.put(key, input.bytes);

  const repo = ds.getRepository(StoredFile);
  const row = repo.create({
    storageKey: key,
    originalName: sanitizeFileName(input.name),
    mimeType: mime,
    sizeBytes: input.bytes.length,
    purpose: input.purpose,
    createdBy: actor.id,
  });
  try {
    await repo.save(row);
  } catch (err) {
    await store.remove(key);
    throw err;
  }
  return { id: row.id, mimeType: mime, sizeBytes: row.sizeBytes, originalName: row.originalName };
}

export async function loadFile(
  ds: DataSource,
  store: StorageDriver,
  id: string,
): Promise<{ file: StoredFile; bytes: Buffer } | null> {
  const file = await ds.getRepository(StoredFile).findOne({ where: { id } });
  if (!file) return null;
  try {
    return { file, bytes: await store.get(file.storageKey) };
  } catch (err) {
    if (err instanceof MissingFileError) return null;
    throw err;
  }
}

/** Throws unless every id is an existing file uploaded for the given purpose. */
export async function assertFilesExist(
  ds: DataSource,
  refs: { id: string | null; purpose: FilePurpose; field: string }[],
): Promise<void> {
  const fieldErrors: Record<string, string[]> = {};
  for (const r of refs) {
    if (!r.id) continue;
    const f = await ds.getRepository(StoredFile).findOne({ where: { id: r.id } });
    if (!f || f.purpose !== r.purpose) fieldErrors[r.field] = ['Upload the file again.'];
  }
  if (Object.keys(fieldErrors).length)
    throw new AppError('Please fix the highlighted fields.', fieldErrors);
}
