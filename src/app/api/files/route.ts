import { NextResponse } from 'next/server';
import { z } from 'zod';
import { FILE_PURPOSES } from '@/lib/files';
import { AppError, ForbiddenError, UnauthorizedError } from '@/server/auth/errors';
import { requireRole } from '@/server/auth/require-role';
import { getClientIp } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { saveUpload } from '@/server/services/file.service';
import { storage } from '@/server/storage/storage';

export const dynamic = 'force-dynamic';

const purposeSchema = z.enum(FILE_PURPOSES);

/** Upload one file (multipart: `file`, `purpose`). Returns the stored file's id. */
export async function POST(request: Request) {
  try {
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
  } catch (err) {
    if (err instanceof UnauthorizedError)
      return NextResponse.json({ error: err.message }, { status: 401 });
    if (err instanceof ForbiddenError)
      return NextResponse.json({ error: err.message }, { status: 403 });
    if (err instanceof AppError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error('[upload] failed', err);
    return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 500 });
  }
}
