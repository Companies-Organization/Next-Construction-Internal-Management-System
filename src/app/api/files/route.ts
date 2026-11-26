import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { FILE_PURPOSES } from '@/lib/files';
import { requireRole } from '@/server/auth/require-role';
import { getClientIp } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { saveUpload } from '@/server/services/file.service';
import { api, preflight } from '@/server/http/api';
import { storage } from '@/server/storage/storage';

export const dynamic = 'force-dynamic';

const purposeSchema = z.enum(FILE_PURPOSES);

/** Upload one file (multipart: `file`, `purpose`). Returns the stored file's id. */
export const POST = api(async (request: NextRequest) => {
  const user = await requireRole(['ADMIN']);
  const form = await request.formData();
  const file = form.get('file');
  const purpose = purposeSchema.safeParse(form.get('purpose'));
  if (!(file instanceof File) || !purpose.success) {
    return NextResponse.json({ error: 'Choose a file to upload.' }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const ds = await getDataSource();
  const saved = await saveUpload(
    ds,
    storage(),
    { purpose: purpose.data, name: file.name, bytes },
    { id: user.id, fullName: user.fullName, role: user.role, ip: await getClientIp() },
  );
  return NextResponse.json(saved, { status: 201 });
});

export const OPTIONS = preflight;
