import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ForbiddenError, UnauthorizedError } from '@/server/auth/errors';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { loadFile } from '@/server/services/file.service';
import { storage } from '@/server/storage/storage';

export const dynamic = 'force-dynamic';

/** Streams a stored file to an authorised user. Employee documents are Admin-only for now. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(['ADMIN']);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) return new NextResponse('Not found', { status: 404 });
    const found = await loadFile(await getDataSource(), storage(), id);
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
