import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { FILE_PURPOSES } from '@/lib/files';
import { ForbiddenError } from '@/server/auth/errors';
import { requireRole } from '@/server/auth/require-role';
import { getClientIp } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { saveUpload } from '@/server/services/file.service';
import { canUploadProgressPhoto } from '@/server/services/site-work.service';
import { api, preflight } from '@/server/http/api';
import { storage } from '@/server/storage/storage';

export const dynamic = 'force-dynamic';

const purposeSchema = z.enum(FILE_PURPOSES);

/**
 * Upload one file (multipart: `file`, `purpose`). Returns the stored file's id.
 * Admin: any purpose. A portal client: payment slips only. A site supervisor (with a linked
 * employee): progress photos only.
 */
export const POST = api(async (request: NextRequest) => {
  const user = await requireRole(['ADMIN', 'CLIENT', 'SITE_SUPERVISOR']);
  const form = await request.formData();
  const file = form.get('file');
  const purpose = purposeSchema.safeParse(form.get('purpose'));
  if (!(file instanceof File) || !purpose.success) {
    return NextResponse.json({ error: 'Choose a file to upload.' }, { status: 400 });
  }
  if (user.role === 'CLIENT' && purpose.data !== 'PAYMENT_SLIP') throw new ForbiddenError();
  const ds = await getDataSource();
  if (
    user.role === 'SITE_SUPERVISOR' &&
    (purpose.data !== 'PROGRESS_PHOTO' || !(await canUploadProgressPhoto(ds, user.id)))
  )
    throw new ForbiddenError();
  const bytes = Buffer.from(await file.arrayBuffer());
  const saved = await saveUpload(
    ds,
    storage(),
    { purpose: purpose.data, name: file.name, bytes },
    { id: user.id, fullName: user.fullName, role: user.role, ip: await getClientIp() },
  );
  return NextResponse.json(saved, { status: 201 });
});

export const OPTIONS = preflight;
