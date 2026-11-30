import { renderToBuffer } from '@react-pdf/renderer';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { api, json, preflight } from '@/server/http/api';
import { DocumentPdf } from '@/server/pdf/DocumentPdf';
import { documentForPdf } from '@/server/services/document.service';

export const dynamic = 'force-dynamic';

/** The document as a PDF download. Admin only; a draft prints with a DRAFT mark. */
export const GET = api(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    await requireRole(['ADMIN']);
    const { id } = await params;
    const notFound = () => json({ error: 'Not found' }, { status: 404 });
    if (!z.uuid().safeParse(id).success) return notFound();
    const data = await documentForPdf(await getDataSource(), id);
    if (!data) return notFound();
    const pdf = await renderToBuffer(
      DocumentPdf({ view: data.view, letterhead: data.letterhead, logo: data.logo }),
    );
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(pdf.length),
        'Content-Disposition': `attachment; filename="${data.fileName}"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
);

export const OPTIONS = preflight;
