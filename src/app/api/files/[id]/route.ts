import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ForbiddenError, UnauthorizedError } from '@/server/auth/errors';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { loadFile } from '@/server/services/file.service';
import { clientCanReadFile } from '@/server/services/portal.service';
import { supervisorCanReadFile } from '@/server/services/site-work.service';
import { storage } from '@/server/storage/storage';

export const dynamic = 'force-dynamic';

/**
 * Streams a stored file to an authorised user. Admin reads any file. A portal client reads only
 * files tied to their own client (site and progress photos, payment slips). A site supervisor
 * reads only progress photos of their sites (and their own fresh uploads). Any other id is
 * "not found".
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(['ADMIN', 'CLIENT', 'SITE_SUPERVISOR']);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) return new NextResponse('Not found', { status: 404 });
    const ds = await getDataSource();
    if (user.role === 'CLIENT') {
      const allowed =
        !!user.clientId &&
        (await clientCanReadFile(ds, { clientId: user.clientId, userId: user.id }, id));
      if (!allowed) return new NextResponse('Not found', { status: 404 });
    }
    if (user.role === 'SITE_SUPERVISOR' && !(await supervisorCanReadFile(ds, user.id, id)))
      return new NextResponse('Not found', { status: 404 });
    const found = await loadFile(ds, storage(), id);
    if (!found) return new NextResponse('Not found', { status: 404 });
    return new NextResponse(new Uint8Array(found.bytes), {
      headers: {
        'Content-Type': found.file.mimeType,
        'Content-Length': String(found.bytes.length),
        'Content-Disposition': `inline; filename="${found.file.originalName.replace(/"/g, '')}"`,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) return new NextResponse('Unauthorized', { status: 401 });
    if (err instanceof ForbiddenError) return new NextResponse('Forbidden', { status: 403 });
    console.error('[file] read failed', err);
    return new NextResponse('Not found', { status: 404 });
  }
}
